import { sha256 } from "@noble/hashes/sha2.js";
import { FIELDS, Reader, concat, equal, hex, leafHash, logSigned, parseNote, rootFromInclusion, u16, unhex, validCosigners, type Trust } from "./btl.ts";
import type { Finding } from "./api.ts";

export type Evidence = {
  format: string; finding: Finding; made_at: number; leaf: string; leaf_index: number;
  tree_size: number; inclusion_path: string[]; checkpoint: string;
  original?: { fields: Record<string, string>; salt: string };
};

/** Read public fields only from the leaf covered by the proof. */
export function readEntry(data: Uint8Array) {
  const r = new Reader(data);
  if (r.u8() !== 1) throw new Error("Unknown entry format");
  const type = r.u8();
  if (!FIELDS[type] || r.u8() > 5) throw new Error("Unknown record type or action");
  r.take(16);
  const version = r.u16();
  r.u32();
  const office = r.text(r.u8()), date = r.date(), fingerprint = r.take(32);
  r.text(r.u8());
  r.take(8 + 128);
  r.end();
  return { type, version, office, date, fingerprint };
}

function matchesOriginal(type: number, fingerprint: Uint8Array, original: NonNullable<Evidence["original"]>) {
  const enc = new TextEncoder();
  const salt = unhex(original.salt);
  if (salt.length !== 32) return false;
  const parts = FIELDS[type].flatMap(name => {
    if (typeof original.fields[name] !== "string") throw new Error("Incomplete original record");
    const bytes = enc.encode(original.fields[name]);
    if (bytes.length > 600) throw new Error("Invalid field length");
    return [u16(bytes.length), bytes];
  });
  return equal(fingerprint, sha256(concat(enc.encode("btl-record-v1"), salt, [type], ...parts)));
}

/** The evidence bundle's own keys and the auditor's description are never used as verification anchors. */
export function inspectEvidence(pack: Evidence, trust: Trust, world: string, index: number) {
  if (pack.format !== "btl-evidence/v1" || pack.leaf_index !== index || pack.finding.leaf !== index)
    throw new Error("The evidence does not identify this entry.");
  const cp = parseNote(pack.checkpoint, trust);
  if (cp.origin !== trust.origin_prefix + world || cp.size !== pack.tree_size)
    throw new Error("The checkpoint does not identify this log and tree size.");
  const bytes = unhex(pack.leaf);
  const entry = readEntry(bytes);
  const root = rootFromInclusion(index, cp.size, leafHash(bytes), pack.inclusion_path.map(unhex));
  const inclusion = !!root && equal(root, cp.root);
  const signature = logSigned(cp, trust);
  const witnesses = validCosigners(cp, trust);
  const quorum = witnesses.size >= trust.quorum;
  const verified = signature && quorum && inclusion;
  const matches = pack.original ? matchesOriginal(entry.type, entry.fingerprint, pack.original) : null;
  return {
    ...entry, fingerprint: hex(entry.fingerprint), inclusion, signature, quorum, verified, matches,
    witnessCount: witnesses.size, needed: trust.quorum, witnessedAt: witnesses.size ? Math.min(...witnesses.values()) : null,
    root: hex(cp.root), fields: verified && matches ? pack.original!.fields : undefined,
  };
}
