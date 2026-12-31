import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { difference, squareMetres, hectares } from "../lib/area.ts";
import { inspectEvidence } from "../lib/evidence.ts";
import * as btl from "../lib/btl.ts";

const g = JSON.parse(readFileSync(new URL("./golden.json", import.meta.url), "utf8"));

test("reads Python's records to the same fields and leaf hash, and accepts them", () => {
  for (const r of g.records) {
    const out = btl.verifyRecord(btl.unhex(r.payload), g.trust);
    assert.equal(out.status, "ok");
    assert.deepEqual(out.payload!.fields, r.fields);
    assert.equal(btl.hex(out.payload!.leafHash), r.leaf_hash);
    assert.equal(out.payload!.index, r.index);
  }
});

test("rejects every forged code, for the same reason as Python", () => {
  let same = 0;
  for (const f of g.forged) {
    const { status } = btl.verifyRecord(btl.unhex(f.payload), g.trust);
    assert.notEqual(status, "ok");
    if (status === f.status || status === "origin") same++;
  }
  assert.equal(same, g.forged.length);
});

test("rejects links, noise and empty codes", () => {
  for (const s of ["https://trustlog-verify.example/ok", "", "BTL1", "BTC1"])
    assert.equal(btl.verifyRecord(new TextEncoder().encode(s), g.trust).status, "format");
});

test("agrees with Python on inclusion proofs", () => {
  for (const p of g.proofs) {
    const path = p.path.map(btl.unhex);
    assert.equal(btl.hex(btl.rootFromInclusion(p.index, p.size, btl.unhex(p.leaf), path)!), p.root);
    assert.equal(btl.rootFromInclusion(p.index, p.size, btl.unhex(p.leaf), [...path, new Uint8Array(32)]), null);
    assert.equal(btl.rootFromInclusion(p.size, p.size, btl.unhex(p.leaf), path), null);
  }
});

test("gives the same verdict as Python on awkward signatures", () => {
  for (const [i, s] of g.signatures.entries())
    assert.equal(btl.verifySig(btl.unhex(s.public), btl.unhex(s.signature), btl.unhex(s.message)), s.valid, `case ${i}`);
});

test("checks the latest version, and catches a server that hides a newer one", () => {
  for (const c of g.latest) {
    if (c.status === "error") assert.throws(() => btl.checkLatest(c.answer, c.record, c.index, g.trust));
    else assert.equal(btl.checkLatest(c.answer, c.record, c.index, g.trust).status, c.status);
  }
});

test("two phones catch a log that signed two histories", () => {
  const a = btl.decodeCheckpoint(btl.unhex(g.fork.true)), b = btl.decodeCheckpoint(btl.unhex(g.fork.false));
  assert.equal(btl.compare(a, a, g.trust), "same");
  assert.equal(btl.compare(a, b, g.trust), "conflict");
  assert.equal(btl.compare(a, { ...b, logSignature: a.logSignature }, g.trust), "not_signed");
  assert.equal(btl.hex(btl.encodeCheckpoint(a)), g.fork.true);
  assert.deepEqual(btl.parseNote(g.fork.note, g.trust), a);
});

test("area arithmetic is exact to the last square metre in both scripts", () => {
  assert.deepEqual(difference("1.25", "1.75"), {metres: 5000, ha: "+0.50", equivalent: "+5,000 m²"});
  assert.deepEqual(difference("१.२५०१", "1.25"), {metres: -1, ha: "−0.0001", equivalent: "−1 m²"});
  assert.equal(difference("00001.2", "1.2000")?.metres, 0);
  assert.equal(difference("99999.9998", "99999.9999")?.metres, 1);
  for (const n of [0,1,10,100,101,12500,999999999]) assert.equal(squareMetres(hectares(n)), n);
  for (const s of ["", "1e4", "100000", "0.12345", ".0", "-1", "Infinity", "1,200"])
    assert.equal(difference("0", s), null);
});

test("offline checks record exactly where verification stopped", () => {
  for (const [status, expected] of Object.entries({
    format: ["failed","skipped","skipped","skipped"],
    proof: ["passed","failed","skipped","skipped"],
    log_signature: ["passed","unavailable","failed","skipped"],
    witnesses: ["passed","passed","passed","failed"],
    ok: ["passed","passed","passed","passed"],
  })) {
    const item = status === "ok" ? g.records[0] : g.forged.find((f: {status: string}) => f.status === status);
    const result = btl.verifyRecord(btl.unhex(item.payload), g.trust);
    assert.equal(result.status, status);
    assert.deepEqual(Object.values(result.checks), expected);
  }
  const wrong = btl.verifyRecord(btl.unhex(g.records[0].payload), {...g.trust, origin_prefix: "elsewhere/"});
  assert.equal(wrong.status, "origin");
  assert.equal(wrong.checks.signature, "skipped");
});

test("missing, repeated or damaged key material cannot qualify the device as ready", () => {
  assert.equal(btl.usableTrust(g.trust), true);
  const [a,b] = g.trust.witnesses;
  for (const trust of [null, {}, {...g.trust, quorum: 0}, {...g.trust, log_public: "bad"},
    {...g.trust, witnesses: [a]}, {...g.trust, witnesses: [a,a]},
    {...g.trust, witnesses: [a,{...b, id:"bad"}]}]) assert.equal(btl.usableTrust(trust), false);
});

// Existing synthetic walkthrough, captured before restoring the office row. Only public keys are included.
const pack = JSON.parse(readFileSync(new URL("./synthetic-evidence.json", import.meta.url), "utf8"));
const world = pack.checkpoint.split("\n")[0].slice(pack.trust.origin_prefix.length);
const inspect = (value: typeof pack) => inspectEvidence(value, pack.trust, world, pack.leaf_index);

test("report derives original fields from the proven entry independently of reported values", () => {
  const record = structuredClone(pack);
  record.finding.changed[0].logged = record.finding.changed[0].now;
  record.trust = null;
  const result = inspect(record);
  assert.equal(result.verified, true);
  assert.equal(result.fields?.area, "1.25");
  assert.equal(result.fingerprint, pack.finding.logged_fingerprint);
  assert.equal(result.matches, true);
  record.original.fields.area = record.finding.changed[0].now;
  assert.equal(inspect(record).fields, undefined);
  assert.equal(inspect(record).matches, false);
  delete record.original;
  assert.equal(inspect(record).matches, null);
});

test("wrong world, leaf, inclusion path or trust cannot produce verified report fields", () => {
  assert.throws(() => inspectEvidence(pack, pack.trust, world + "x", pack.leaf_index));
  assert.throws(() => inspectEvidence(pack, pack.trust, world, pack.leaf_index + 1));
  const record = structuredClone(pack);
  record.inclusion_path.pop();
  assert.equal(inspect(record).inclusion, false);
  assert.equal(inspect(record).fields, undefined);
  const other = inspectEvidence(pack, g.trust, world, pack.leaf_index);
  assert.equal(other.verified, false);
  assert.equal(other.fields, undefined);
});
