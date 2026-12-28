import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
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
