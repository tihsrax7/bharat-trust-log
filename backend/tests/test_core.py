import os
import random

import pytest

from btl.core import latest
from btl.core.encoding import EncodingError, area_value, clean_text, normalise, survey_key, LAND
from btl.core.merkle import (EMPTY_ROOT, MerkleTree, leaf_hash, verify_consistency, verify_inclusion)

# Official vectors from Google's transparency-dev project.
LEAVES = ["", "00", "10", "2021", "3031", "40414243", "5051525354555657", "606162636465666768696a6b6c6d6e6f"]
ROOTS = """6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d
fac54203e7cc696cf0dfcb42c92a1d9dbaf70ad9e621f4bd8d98662f00e3c125
aeb6bcfe274b70a14fb067a5e5578264db0fa9b51af5e0ba159158f329e06e77
d37ee418976dd95753c1c73862b9398fa2a2cf9b4ff0fdfe8b30cd95209614b7
4e3bbb1f7b478dcfe71fb631631519a3bca12c9aefca1612bfce4c13a86264d4
76e67dadbcdf1e10e1b74ddc608abd2f98dfb16fbce75277b5232a127f2087ef
ddb89be403809e325750d3d263cd78929c2942b7942a34b77e122c9594a74c8c
5dc9da79a70659a9ad559cb701ded9a2ab9d823aad2f4960cfe370eff4604328""".split()


def naive_root(hashes):
    from btl.core.merkle import node_hash
    if not hashes:
        return EMPTY_ROOT
    if len(hashes) == 1:
        return hashes[0]
    k = 1
    while k * 2 < len(hashes):
        k *= 2
    return node_hash(naive_root(hashes[:k]), naive_root(hashes[k:]))


@pytest.mark.parametrize("n", range(1, 9))
def test_official_rfc6962_roots(n):
    assert MerkleTree(bytes.fromhex(x) for x in LEAVES[:n]).root().hex() == ROOTS[n - 1]


def test_empty_root():
    assert MerkleTree().root().hex() == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"


def test_every_proof_up_to_65_leaves():
    data = [os.urandom(8) for _ in range(65)]
    t = MerkleTree(data)
    hashes = [leaf_hash(d) for d in data]
    for n in range(1, 66):
        assert t.root(n) == naive_root(hashes[:n])
        for i in range(n):
            assert verify_inclusion(i, n, hashes[i], t.inclusion_proof(i, n), t.root(n))
        for m in range(1, n + 1):
            assert verify_consistency(m, n, t.root(m), t.root(n), t.consistency_proof(m, n))


def test_random_trees_reject_every_forgery():
    rng = random.Random(6962)
    for _ in range(150):
        n = rng.randint(2, 5000)
        t = MerkleTree(rng.randbytes(8) for _ in range(n))
        i, m = rng.randrange(n), rng.randint(1, n - 1)
        root, h, p = t.root(), t.levels[0][i], t.inclusion_proof(i)
        assert verify_inclusion(i, n, h, p, root)
        assert not verify_inclusion(i, n, leaf_hash(b"fake"), p, root)
        assert not verify_inclusion((i + 1) % n, n, h, p, root)
        assert not verify_inclusion(n, n, h, p, root)
        assert not verify_inclusion(i, n, h, p + [os.urandom(32)], root)
        assert not verify_inclusion(i, n, h, p[:-1], root)
        c = t.consistency_proof(m)
        assert verify_consistency(m, n, t.root(m), root, c)
        assert not verify_consistency(m, n, os.urandom(32), root, c)
        assert not verify_consistency(m, n, t.root(m), root, c[:-1])


def test_latest_map():
    m, model = latest.LatestMap(), {}
    for i in range(300):
        k = latest.map_key(os.urandom(16)) if i % 3 or not model else random.choice(list(model))
        v = latest.encode_value(i, os.urandom(32))
        m, model[k] = m.put(k, v), v
    for k, v in model.items():
        proof = m.prove(k)
        assert latest.verify_latest(m.root, k, proof) == (True, v)
        stale = {**proof, "value": latest.encode_value(0, b"\0" * 32)}
        assert not latest.verify_latest(m.root, k, stale)[0]
    for _ in range(300):
        k = latest.map_key(os.urandom(16))
        assert latest.verify_latest(m.root, k, m.prove(k)) == (True, None)
    # "It does not exist" cannot be claimed for a record that does.
    k, other = list(model)[:2]
    assert latest.verify_latest(m.root, k, m.prove(other)) in [(False, None)]
    # Insertion order does not change the root, so witnesses always agree.
    items = list(model.items())
    random.shuffle(items)
    again = latest.LatestMap()
    for k, v in items:
        again = again.put(k, v)
    assert again.root == m.root


@pytest.mark.parametrize("text", ["45/2", "४५/२", "45-2", " 45 / 2 ", "०४५–२", "45\\2"])
def test_same_plot_same_key(text):
    assert survey_key(text) == "45/2"


def test_text_rules():
    assert clean_text("\u0915\u093c") == clean_text("\u0958")      # two spellings of the same letter
    assert area_value("१.२५") == area_value("1.25") == "1.25"
    assert area_value("1.3") == "1.30"
    for bad in ["45\u200b/2", "a\u202eb", "x\x00"]:
        with pytest.raises(EncodingError):
            clean_text(bad)
    with pytest.raises(EncodingError):
        normalise(LAND, {"survey": "http://x", "area": "1"})
