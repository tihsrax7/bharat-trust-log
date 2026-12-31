/**
 * The verifier that runs on the citizen's phone.
 *
 * A second, separate implementation of backend/btl/core. Both are tested against the same
 * golden records, so they must agree on every byte. Nothing in this file uses the network.
 */
import { ed25519 } from "@noble/curves/ed25519.js";
import { sha256 } from "@noble/hashes/sha2.js";

export type Bytes = Uint8Array;
export const LAND = 1, RTI_APPLICATION = 2, RTI_REPLY = 3, CERTIFICATE = 4, KEY_EVENT = 5;
export const ORIGINAL = 0, CORRECTION = 1, REVOKED = 2, ERASED = 3;
export const FIELDS: Record<number, string[]> = {
  [LAND]: ["district", "taluka", "village", "survey", "area", "owner", "crop", "remarks"],
  [RTI_APPLICATION]: ["reference", "applicant", "subject"],
  [RTI_REPLY]: ["reference", "application", "applicant", "reply"],
  [CERTIFICATE]: ["reference", "kind", "holder", "details"],
};

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

export function concat(...parts: (Bytes | number[])[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
export const hex = (b: Bytes) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
export function unhex(s: string): Bytes {
  if (!/^([0-9a-f]{2})*$/.test(s)) throw new Error("bad hex");
  return Uint8Array.from(s.match(/../g) ?? [], (x) => parseInt(x, 16));
}
export const b64 = (b: Bytes) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(""));
export function unb64(s: string): Bytes {
  const out = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  if (b64(out) !== s) throw new Error("bad base64");
  return out;
}
export const equal = (a: Bytes, b: Bytes) => a.length === b.length && a.every((x, i) => x === b[i]);
export const u16 = (n: number) => [n >>> 8, n & 255];
const u32 = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

// ------------------------------------------------------------------ Merkle tree (RFC 9162)
export const leafHash = (data: Bytes) => sha256(concat([0], data));
export const nodeHash = (l: Bytes, r: Bytes) => sha256(concat([1], l, r));

export function rootFromInclusion(index: number, size: number, leaf: Bytes, path: Bytes[]): Bytes | null {
  if (index < 0 || index >= size || leaf.length !== 32) return null;
  let fn = index, sn = size - 1, r = leaf;
  for (const p of path) {
    if (sn === 0 || p.length !== 32) return null;
    if (fn % 2 === 1 || fn === sn) {
      r = nodeHash(p, r);
      while (fn % 2 === 0 && fn !== 0) { fn = Math.floor(fn / 2); sn = Math.floor(sn / 2); }
    } else {
      r = nodeHash(r, p);
    }
    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }
  return sn === 0 ? r : null;
}

// ------------------------------------------------------------------ signatures and checkpoints
export type Trust = {
  log_name: string; log_public: string; quorum: number; origin_prefix: string;
  witnesses: { id: string; name: string; public: string; label?: string }[];
};
export type Cosignature = { id: string; time: number; signature: Bytes };
export type Checkpoint = {
  origin: string; size: number; root: Bytes; mapRoot: Bytes; logSignature: Bytes; cosignatures: Cosignature[];
};

export const checkpointText = (c: Checkpoint) =>
  `${c.origin}\n${c.size}\n${b64(c.root)}\nlatest-map ${b64(c.mapRoot)}\n`;

/** RFC 8032 rules, not the looser ZIP-215 ones, so phone and server agree on odd signatures. */
export function verifySig(publicKey: Bytes, signature: Bytes, message: Bytes): boolean {
  try { return ed25519.verify(signature, message, publicKey, { zip215: false }); } catch { return false; }
}
export const logSigned = (c: Checkpoint, t: Trust) =>
  verifySig(unhex(t.log_public), c.logSignature, enc.encode(checkpointText(c)));

export function validCosigners(c: Checkpoint, t: Trust): Map<string, number> {
  const good = new Map<string, number>();
  for (const s of c.cosignatures) {
    const w = t.witnesses.find((x) => x.id === s.id);
    if (w && verifySig(unhex(w.public), s.signature, enc.encode(`cosignature/v1\ntime ${s.time}\n${checkpointText(c)}`)))
      good.set(s.id, s.time);
  }
  return good;
}

function keyId(name: string, kind: number, pub: string): string {
  return hex(sha256(concat(enc.encode(name + "\n"), [kind], unhex(pub)))).slice(0, 8);
}

export function parseNote(note: string, t: Trust): Checkpoint {
  const cut = note.indexOf("\n\n");
  const lines = note.slice(0, cut + 1).split("\n");
  if (cut < 0 || lines.length !== 5 || lines[4] !== "" || !lines[3].startsWith("latest-map ") || !/^(0|[1-9]\d{0,9})$/.test(lines[1]))
    throw new Error("malformed checkpoint");
  const c: Checkpoint = {
    origin: lines[0], size: Number(lines[1]), root: unb64(lines[2]), mapRoot: unb64(lines[3].slice(11)),
    logSignature: new Uint8Array(0), cosignatures: [],
  };
  if (c.root.length !== 32 || c.mapRoot.length !== 32) throw new Error("malformed root");
  const logId = keyId(t.log_name, 1, t.log_public);
  for (const line of note.slice(cut + 2).split("\n").filter(Boolean)) {
    const [dash, name, sig, extra] = line.split(" ");
    if (dash !== "—" || !sig || extra !== undefined) throw new Error("malformed signature line");
    const raw = unb64(sig), id = hex(raw.slice(0, 4));
    if (name === t.log_name && id === logId) c.logSignature = raw.slice(4);
    else if (raw.length === 76 && t.witnesses.some((w) => w.id === id && w.name === name))
      c.cosignatures.push({ id, time: readTime(raw.slice(4, 12)), signature: raw.slice(12) });
  }
  return c;
}
function readTime(b: Bytes): number {
  const n = new DataView(b.buffer, b.byteOffset, 8).getBigUint64(0);
  if (n > 8_640_000_000_000n) throw new Error("bad time");
  return Number(n);
}

// ------------------------------------------------------------------ the QR payload
export type Leaf = {
  rtype: number; action: number; recordId: string; version: number; previous: number; office: string; date: string; note: string;
};
export type Payload = { leaf: Leaf; fields: Record<string, string>; index: number; leafHash: Bytes; fingerprint: Bytes; checkpoint: Checkpoint | null };

export class Reader {
  at = 0;
  data: Bytes;
  constructor(data: Bytes) { this.data = data; }
  take(n: number): Bytes {
    if (this.at + n > this.data.length) throw new Error("too short");
    return this.data.slice(this.at, (this.at += n));
  }
  u8() { return this.take(1)[0]; }
  u16() { const b = this.take(2); return b[0] * 256 + b[1]; }
  u32() { const b = this.take(4); return new DataView(b.buffer).getUint32(0); }
  text(n: number) { return dec.decode(this.take(n)); }
  date() {
    const s = String(this.u32());
    const iso = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`;
    if (s.length !== 8 || new Date(iso + "T00:00:00Z").toISOString().slice(0, 10) !== iso) throw new Error("bad date");
    return iso;
  }
  end() { if (this.at !== this.data.length) throw new Error("extra data"); }
  cosignatures(): Cosignature[] {
    const n = this.u8();
    if (n > 8) throw new Error("too many");
    return Array.from({ length: n }, () => ({ id: hex(this.take(4)), time: readTime(this.take(8)), signature: this.take(64) }));
  }
}

const startsWith = (data: Bytes, s: string) => dec.decode(Uint8Array.from(data.slice(0, 4), (x) => x & 127)) === s && data.slice(0, 4).every((x) => x < 128);
export const isRecordCode = (d: Bytes) => startsWith(d, "BTL1");
export const isCheckpointCode = (d: Bytes) => startsWith(d, "BTC1");

export function decodePayload(data: Bytes): Payload {
  if (data.length > 2900 || !isRecordCode(data)) throw new Error("not our code");
  const r = new Reader(data);
  r.take(4);
  const origin = r.text(r.u8());
  const rtype = r.u8(), action = r.u8();
  if (!FIELDS[rtype] || action > 5) throw new Error("unknown type");
  const rid = r.take(16), version = r.u16(), previous = r.u32();
  const office = r.text(r.u8()), date = r.date(), note = r.text(r.u8());
  const signers = r.take(8), signatures = r.take(128), salt = r.take(32);
  if (enc.encode(office).length > 32 || enc.encode(note).length > 80) throw new Error("malformed");
  const fields: Record<string, string> = {};
  const parts: (Bytes | number[])[] = [[rtype]];
  for (const name of FIELDS[rtype]) {
    const raw = r.take(r.u16());
    fields[name] = dec.decode(raw);
    parts.push(u16(raw.length), raw);
  }
  const commitment = sha256(concat(enc.encode("btl-record-v1"), salt, ...parts));
  const index = r.u32(), size = r.u32(), n = r.u8();
  if (n > 40) throw new Error("too long");
  const path = Array.from({ length: n }, () => r.take(32));
  const mapRoot = r.take(32), logSignature = r.take(64), cosignatures = r.cosignatures();
  r.end();

  const o = enc.encode(office), m = enc.encode(note);
  const leaf = concat([1, rtype, action], rid, u16(version), u32(previous), [o.length], o, u32(Number(date.replaceAll("-", ""))),
    commitment, [m.length], m, signers, signatures);
  const h = leafHash(leaf);
  const root = rootFromInclusion(index, size, h, path);
  return {
    leaf: { rtype, action, recordId: hex(rid), version, previous, office, date, note }, fields, index, leafHash: h, fingerprint: commitment,
    checkpoint: root && { origin, size, root, mapRoot, logSignature, cosignatures },
  };
}

export type Check = "passed" | "failed" | "unavailable" | "skipped";
export type Result = {
  status: "ok" | "format" | "proof" | "log_signature" | "witnesses" | "origin";
  checks: Record<"decode" | "inclusion" | "signature" | "witnesses", Check>;
  payload?: Payload; time?: number; signers?: string[];
};

/** The QR carries the path but no separate root. Authenticate the reconstructed root with the log signature. */
export function verifyRecord(data: Bytes, t: Trust): Result {
  const checks: Result["checks"] = { decode: "failed", inclusion: "skipped", signature: "skipped", witnesses: "skipped" };
  let payload: Payload;
  try { payload = decodePayload(data); } catch { return { status: "format", checks }; }
  checks.decode = "passed";
  const c = payload.checkpoint;
  if (!c) {
    checks.inclusion = "failed";
    return { status: "proof", checks, payload };
  }
  checks.inclusion = "unavailable";
  if (!c.origin.startsWith(t.origin_prefix)) return { status: "origin", checks, payload };
  const signed = logSigned(c, t);
  checks.signature = signed ? "passed" : "failed";
  if (!signed) return { status: "log_signature", checks, payload };
  checks.inclusion = "passed";
  const good = validCosigners(c, t);
  checks.witnesses = good.size >= t.quorum ? "passed" : "failed";
  if (good.size < t.quorum) return { status: "witnesses", checks, payload };
  return { status: "ok", checks, payload, time: Math.min(...good.values()), signers: [...good.keys()] };
}

/** Reject damaged saved keys before they can make a device appear ready. */
export function usableTrust(t: Trust | null): t is Trust {
  const key = (v: string) => typeof v === "string" && /^[0-9a-f]{64}$/.test(v) && !/^0+$/.test(v);
  const name = (v: string) => typeof v === "string" && !!v.trim();
  if (!t || !name(t.origin_prefix) || !name(t.log_name) || !key(t.log_public) ||
      !Array.isArray(t.witnesses) || !Number.isInteger(t.quorum) || t.quorum < 2 || t.witnesses.length < t.quorum) return false;
  const ids = new Set<string>(), keys = new Set([t.log_public]);
  for (const w of t.witnesses) {
    if (!w || !name(w.name) || !key(w.public) || w.id !== keyId(w.name, 4, w.public) || ids.has(w.id) || keys.has(w.public)) return false;
    ids.add(w.id);
    keys.add(w.public);
  }
  return true;
}

// ------------------------------------------------------------------ latest version (sparse Merkle map)
const EMPTY = new Uint8Array(32);
export type LatestAnswer = { note: string; siblings: string[]; key: string | null; value: string | null; leaf?: string };
export type Latest = { status: "current" | "superseded" | "revoked" | "erased" | "absent"; version?: number; date?: string; index?: number; time: number; checkpoint: Checkpoint };

export function mapValue(root: Bytes, recordId: Bytes, a: LatestAnswer): { valid: boolean; value: Bytes | null } {
  const key = sha256(concat(enc.encode("btl-map-key"), recordId));
  const sib = a.siblings.map(unhex), depth = sib.length;
  const bit = (k: Bytes, d: number) => (k[d >> 3] >> (7 - (d & 7))) & 1;
  if (depth > 256 || sib.some((s) => s.length !== 32)) return { valid: false, value: null };
  let h = EMPTY as Bytes, value: Bytes | null = null;
  if (a.key !== null) {
    const k = unhex(a.key), v = unhex(a.value ?? "");
    if (k.length !== 32 || v.length !== 40) return { valid: false, value: null };
    for (let d = 0; d < depth; d++) if (bit(k, d) !== bit(key, d)) return { valid: false, value: null };
    h = sha256(concat([2], k, v));
    if (equal(k, key)) value = v;
  }
  sib.forEach((s, i) => { h = bit(key, depth - 1 - i) ? sha256(concat([3], s, h)) : sha256(concat([3], h, s)); });
  return equal(h, root) ? { valid: true, value } : { valid: false, value: null };
}

/** Checks the server's answer to "is this the newest version?". Throws if the proof does not hold. */
export function checkLatest(a: LatestAnswer, recordId: string, index: number, t: Trust): Latest {
  const c = parseNote(a.note, t);
  const good = validCosigners(c, t);
  if (!c.origin.startsWith(t.origin_prefix) || !logSigned(c, t) || good.size < t.quorum) throw new Error("checkpoint not trusted");
  const { valid, value } = mapValue(c.mapRoot, unhex(recordId), a);
  if (!valid) throw new Error("latest-version proof does not hold");
  const time = Math.max(...good.values());
  if (!value) return { status: "absent", time, checkpoint: c };
  const newest = Number(new DataView(value.buffer, value.byteOffset, 8).getBigUint64(0));
  const leaf = unhex(a.leaf ?? "");
  if (!equal(leafHash(leaf), value.slice(8))) throw new Error("newest entry does not match its proof");
  const action = leaf[2], version = leaf[19] * 256 + leaf[20], office = leaf[25];
  const day = String(new DataView(leaf.buffer, 26 + office, 4).getUint32(0));
  const date = `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}`;
  const status = action === REVOKED ? "revoked" : action === ERASED ? "erased" : newest === index ? "current" : "superseded";
  return { status, version, date, index: newest, time, checkpoint: c };
}

// ------------------------------------------------------------------ comparing two phones
export function encodeCheckpoint(c: Checkpoint): Bytes {
  const o = enc.encode(c.origin);
  const time = (n: number) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n)); return b; };
  return concat(enc.encode("BTC1"), [o.length], o, u32(c.size), c.root, c.mapRoot, c.logSignature, [c.cosignatures.length],
    ...c.cosignatures.flatMap((s) => [unhex(s.id), time(s.time), s.signature]));
}
export function decodeCheckpoint(data: Bytes): Checkpoint {
  if (data.length > 2900 || !isCheckpointCode(data)) throw new Error("not a checkpoint code");
  const r = new Reader(data);
  r.take(4);
  const c = { origin: r.text(r.u8()), size: r.u32(), root: r.take(32), mapRoot: r.take(32), logSignature: r.take(64), cosignatures: r.cosignatures() };
  r.end();
  return c;
}
export type Comparison = "same" | "conflict" | "different_size" | "different_log" | "not_signed";

/** Same log, same size, both signed by the log, different content: proof the log lied to someone. */
export function compare(mine: Checkpoint, theirs: Checkpoint, t: Trust): Comparison {
  if (!logSigned(mine, t) || !logSigned(theirs, t)) return "not_signed";
  if (mine.origin !== theirs.origin) return "different_log";
  if (mine.size !== theirs.size) return "different_size";
  return equal(mine.root, theirs.root) && equal(mine.mapRoot, theirs.mapRoot) ? "same" : "conflict";
}

export const shortCode = (h: Bytes) => `BTL-${hex(h).slice(0, 4)}-${hex(h).slice(4, 8)}`.toUpperCase();
