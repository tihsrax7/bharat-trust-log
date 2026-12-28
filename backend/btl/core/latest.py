"""Latest-version map: a compact sparse Merkle tree.

Key   = SHA-256("btl-map-key" | record ID), where the record ID is random.
Value = (index of the newest log entry for that record, its leaf hash).

Its root is signed inside every checkpoint. Witnesses rebuild it from the public log
before co-signing, so the operator cannot answer "this is current" for an old version.

Keying by random record ID, not by survey number, matters: survey numbers are easy to
guess, so hashing them would let anyone enumerate which plots have entries.

Nodes are immutable, so keeping one map per checkpoint costs only the changed path.
"""
from hashlib import sha256

EMPTY = b"\x00" * 32


def map_key(record_id: bytes) -> bytes:
    return sha256(b"btl-map-key" + record_id).digest()


def _leaf(key: bytes, value: bytes) -> bytes:
    return sha256(b"\x02" + key + value).digest()


def _node(left: bytes, right: bytes) -> bytes:
    return sha256(b"\x03" + left + right).digest()


def encode_value(index: int, leaf: bytes) -> bytes:
    return index.to_bytes(8, "big") + leaf


def _bit(key: bytes, depth: int) -> int:
    return key[depth >> 3] >> (7 - (depth & 7)) & 1


class _N:
    __slots__ = ("hash", "key", "value", "kids")

    def __init__(self, hash, key=None, value=None, kids=None):
        self.hash, self.key, self.value, self.kids = hash, key, value, kids


def _h(node):
    return node.hash if node else EMPTY


def _put(node, key, value, depth):
    if node is None or (node.kids is None and node.key == key):
        return _N(_leaf(key, value), key, value)
    if node.kids is None:
        # Push the existing leaf one level down and try again.
        kids = [None, None]
        kids[_bit(node.key, depth)] = node
    else:
        kids = list(node.kids)
    b = _bit(key, depth)
    kids[b] = _put(kids[b], key, value, depth + 1)
    return _N(_node(_h(kids[0]), _h(kids[1])), kids=tuple(kids))


class LatestMap:
    def __init__(self, node=None):
        self._node = node

    @property
    def root(self) -> bytes:
        return _h(self._node)

    def put(self, key: bytes, value: bytes) -> "LatestMap":
        return LatestMap(_put(self._node, key, value, 0))

    def prove(self, key: bytes) -> dict:
        """Siblings from the bottom up, plus what sits at the end of the key's path."""
        siblings, node, depth = [], self._node, 0
        while node and node.kids:
            b = _bit(key, depth)
            siblings.append(_h(node.kids[1 - b]))
            node, depth = node.kids[b], depth + 1
        return {"siblings": siblings[::-1], "key": node.key if node else None, "value": node.value if node else None}


def verify_latest(root: bytes, key: bytes, proof: dict) -> tuple[bool, bytes | None]:
    """Returns (proof is valid, value). A valid proof with value None proves absence."""
    sib, k, v = proof["siblings"], proof["key"], proof["value"]
    depth = len(sib)
    if depth > 256 or any(len(s) != 32 for s in sib):
        return False, None
    if k is None:
        h, found = EMPTY, None
    else:
        if len(k) != 32 or len(v) != 40 or any(_bit(k, d) != _bit(key, d) for d in range(depth)):
            return False, None
        h, found = _leaf(k, v), (v if k == key else None)
    for i, s in enumerate(sib):
        h = _node(s, h) if _bit(key, depth - 1 - i) else _node(h, s)
    return h == root, (found if h == root else None)
