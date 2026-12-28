"""Benchmark at 1 lakh (100,000) records.

    python -m btl.bench            prints results and writes ../results/benchmark.json
"""
import json
import os
import platform
import random
import statistics
import time
from pathlib import Path

from .baseline import HashChain
from .core import latest, qr
from .core.encoding import FIELDS, LAND, NO_PREVIOUS, ORIGINAL, Leaf, commitment
from .core.merkle import MerkleTree, verify_inclusion
from .core.notes import Checkpoint, SignedCheckpoint, cosign_message
from .keys import Identities, REVENUE
from .seed import STORY_PLOT


def ms(fn, repeat):
    times = []
    for _ in range(repeat):
        t = time.perf_counter()
        fn()
        times.append((time.perf_counter() - t) * 1000)
    return round(statistics.median(times), 4)


def tree_bench(n=100_000):
    """Quick version, also run live from the demo."""
    data = [os.urandom(64) for _ in range(n)]
    t = time.perf_counter()
    tree = MerkleTree(data)
    root = tree.root()
    build = time.perf_counter() - t
    i = random.randrange(n)
    path = tree.inclusion_proof(i)
    leaf = tree.levels[0][i]
    assert verify_inclusion(i, n, leaf, path, root)
    return {"records": n, "build_s": round(build, 3), "make_proof_ms": ms(lambda: tree.inclusion_proof(i), 200),
            "check_proof_ms": ms(lambda: verify_inclusion(i, n, leaf, path, root), 500), "hashes": len(path),
            "proof_bytes": 32 * len(path), "sample": {"index": i, "leaf": leaf.hex(), "root": root.hex(), "path": [p.hex() for p in path]}}


def full_bench(n=100_000):
    ids = Identities(os.urandom(32))
    trust = ids.trust()
    a, b = ids.officers["rev1"], ids.officers["rev2"]
    fields = {f: STORY_PLOT[f] for f in FIELDS[LAND]}
    entries, salts = [], []
    t = time.perf_counter()
    for k in range(n):
        salt = os.urandom(32)
        lf = Leaf(LAND, ORIGINAL, os.urandom(16), 1, NO_PREVIOUS, REVENUE, "2026-12-10",
                  commitment(salt, LAND, {**fields, "survey": f"{k}/1"}), "", (a.key.id, b.key.id))
        m = lf.signed_message()
        lf = lf.with_signatures(a.key.sign(m), b.key.sign(m))
        entries.append(lf)
        salts.append(salt)
    issue = time.perf_counter() - t
    t = time.perf_counter()
    tree = MerkleTree(lf.encode() for lf in entries)
    root = tree.root()
    build = time.perf_counter() - t
    t = time.perf_counter()
    m = latest.LatestMap()
    for k, lf in enumerate(entries):
        m = m.put(latest.map_key(lf.record_id), latest.encode_value(k, tree.levels[0][k]))
    map_build = time.perf_counter() - t
    i = 45_002
    cp = Checkpoint("trustlog.example/w/benchmark", n, root, m.root)
    sc = SignedCheckpoint(cp, ids.log.sign(cp.text().encode()))
    for w in ids.witness_keys[:2]:
        now = int(time.time())
        sc.cosignatures.append((w.id, now, w.sign(cosign_message(cp.text(), now))))
    payload = qr.encode(qr.Payload(cp.origin, entries[i], salts[i], {**fields, "survey": f"{i}/1"}, i, n,
                                   tree.inclusion_proof(i), m.root, sc.log_signature, sc.cosignatures))
    assert qr.verify(payload, trust)[0] == "ok"
    key = latest.map_key(entries[i].record_id)
    proof = m.prove(key)
    assert latest.verify_latest(m.root, key, proof)[0]
    chain = HashChain([{"survey": str(k), "area": "1.25"} for k in range(n)])
    chain.rows[0]["record"]["area"] = "9.99"
    t = time.perf_counter()
    chain.rehash()
    rehash = time.perf_counter() - t
    assert chain.verifies()
    return {"records": n, "issue_and_sign_s": round(issue, 2), "build_tree_s": round(build, 3), "build_latest_map_s": round(map_build, 2),
            "inclusion_hashes": len(tree.inclusion_proof(i)), "inclusion_bytes": 32 * len(tree.inclusion_proof(i)),
            "check_inclusion_ms": ms(lambda: verify_inclusion(i, n, entries[i].hash(), tree.inclusion_proof(i), root), 300),
            "full_offline_check_ms": ms(lambda: qr.verify(payload, trust), 300), "qr_bytes": len(payload),
            "latest_proof_bytes": 32 * len(proof["siblings"]) + 72, "check_latest_ms": ms(lambda: latest.verify_latest(m.root, key, proof), 300),
            "hash_chain_insider_rewrite_s": round(rehash, 3)}


def main():
    out = {"measured_on": time.strftime("%Y-%m-%d"), "python": platform.python_version(), "machine": f"{platform.machine()}, {os.cpu_count()} CPU cores",
           **full_bench()}
    path = Path(__file__).resolve().parents[2] / "results" / "benchmark.json"
    path.parent.mkdir(exist_ok=True)
    path.write_text(json.dumps(out, indent=2) + "\n")
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
