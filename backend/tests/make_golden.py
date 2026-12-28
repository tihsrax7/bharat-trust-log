"""Writes golden vectors that the TypeScript verifier must agree with.

    python -m tests.make_golden     (from the backend folder)

The keys here are fixed test keys. They are used nowhere else.
"""
import json
import random
from pathlib import Path

from btl import attacks as A
from btl.core import qr
from btl.core.encoding import CERTIFICATE, LAND, RTI_REPLY
from btl.core.merkle import MerkleTree, root_from_inclusion
from btl.core.notes import Key, verify_sig
from btl.keys import Identities
from btl.seed import STORY_PLOT, seed
from btl.store import make_engine
from btl.world import World, trust_json

L = 2**252 + 27742317777372353535851937790883648493


def main():
    rng = random.Random(7)
    ids = Identities(b"golden test keys, not secret")
    w = seed(World("golden", make_engine("sqlite://"), ids), days=5)
    out = {"trust": trust_json(ids.trust()), "records": [], "forged": [], "latest": [], "proofs": [], "signatures": []}
    leaves = [w.issue(LAND, {**STORY_PLOT, "survey": "४५/२", "area": "१.२५", "owner": "क़ासिम ज़ेंडे", "remarks": "क्ष\u200dत्र"}),
              w.issue(RTI_REPLY, {"reference": "RPL/२०२६/००१", "application": "RTI/2026/0001", "applicant": "O'Neil <b>", "reply": "ठीक आहे 🙂"}),
              w.issue(CERTIFICATE, {"reference": "C1", "kind": "उत्पन्न", "holder": "मीना", "details": ""})]
    w.publish()
    w.audit()
    stale = w.latest_proof(w.log.leaves[leaves[0]].record_id.hex())
    papers = [w.payload(i) for i in leaves]
    for i, data in zip(leaves, papers):
        p = qr.decode(data)
        out["records"].append({"payload": data.hex(), "fields": p.fields, "leaf_hash": p.leaf.hash().hex(), "index": i, "size": p.size})
    for _ in range(300):
        bad = bytearray(rng.choice(papers))
        k = rng.randrange(len(bad))
        bad[k] ^= 1 << rng.randrange(8)
        out["forged"].append({"payload": bytes(bad).hex(), "status": qr.verify(bytes(bad), w.trust)[0]})
    rid = w.log.leaves[leaves[0]].record_id.hex()

    def answer(p):
        return {**p, "leaf": w.log.entries[int(p["value"][:16], 16)].hex()}
    out["latest"].append({"record": rid, "index": leaves[0], "answer": answer(stale), "status": "current"})
    w.correct(rid, {"area": "1.30"})
    w.publish()
    now = answer(w.latest_proof(rid))
    out["latest"].append({"record": rid, "index": leaves[0], "answer": now, "status": "superseded"})
    out["latest"].append({"record": rid, "index": leaves[0], "answer": {**now, "value": stale["value"], "leaf": answer(stale)["leaf"]}, "status": "error"})
    w.revoke(rid)
    w.publish()
    out["latest"].append({"record": rid, "index": leaves[0], "answer": answer(w.latest_proof(rid)), "status": "revoked"})
    A.split_view(w)
    out["fork"] = {"true": qr.encode_checkpoint(w.parse(w.cps[-1]["note"])).hex(), "false": qr.encode_checkpoint(w.parse(w.state["fork"])).hex(),
                   "note": w.cps[-1]["note"]}
    for n in [1, 2, 3, 7, 8, 9, 100, 257]:
        t = MerkleTree(rng.randbytes(9) for _ in range(n))
        for i in {0, n - 1, n // 2}:
            path = t.inclusion_proof(i)
            assert root_from_inclusion(i, n, t.levels[0][i], path) == t.root()
            out["proofs"].append({"index": i, "size": n, "leaf": t.levels[0][i].hex(), "path": [p.hex() for p in path], "root": t.root().hex()})
    key, msg = Key("t", bytes(range(32))), b"same verdict everywhere"
    good = key.sign(msg)
    s = int.from_bytes(good[32:], "little")
    small = bytes([1]) + bytes(31)            # a small-order point
    cases = [good, good[:32] + (s + L).to_bytes(32, "little"), good[:63], good + b"\0", bytes(64), small + good[32:], good[:31] + bytes([good[31] ^ 128]) + good[32:]]
    out["signatures"] = [{"public": key.public.hex(), "message": msg.hex(), "signature": c.hex(), "valid": verify_sig(key.public, c, msg)} for c in cases]
    for pub in (small, bytes(32), b"\xff" * 32, bytes([0xEC]) + b"\xff" * 30 + b"\x7f"):
        c = small + bytes(32)
        out["signatures"].append({"public": pub.hex(), "message": msg.hex(), "signature": c.hex(), "valid": verify_sig(pub, c, msg)})
    path = Path(__file__).resolve().parents[2] / "frontend" / "tests" / "golden.json"
    path.write_text(json.dumps(out, ensure_ascii=False))
    print(path, path.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
