"""RFC 6962 Merkle tree, with RFC 9162 proof verification.

Leaves are hashed with a 0x00 prefix and inner nodes with 0x01, the last leaf is
never copied to fill a row, and pairs are never sorted. Those three rules are what
common home-made Merkle trees get wrong.
"""
from hashlib import sha256

EMPTY_ROOT = sha256(b"").digest()


def leaf_hash(data: bytes) -> bytes:
    return sha256(b"\x00" + data).digest()


def node_hash(left: bytes, right: bytes) -> bytes:
    return sha256(b"\x01" + left + right).digest()


def _split(n: int) -> int:
    """Largest power of two strictly smaller than n (n > 1)."""
    return 1 << ((n - 1).bit_length() - 1)


class MerkleTree:
    """Append-only tree. Complete subtrees are cached, so proofs take O(log^2 n)."""

    def __init__(self, leaves=()):
        self.levels: list[list[bytes]] = [[]]
        for leaf in leaves:
            self.append(leaf)

    @property
    def size(self) -> int:
        return len(self.levels[0])

    def append(self, data: bytes) -> int:
        return self.append_hash(leaf_hash(data))

    def append_hash(self, h: bytes) -> int:
        index = self.size
        self.levels[0].append(h)
        depth = 0
        while len(self.levels[depth]) % 2 == 0:
            row = self.levels[depth]
            if depth + 1 == len(self.levels):
                self.levels.append([])
            self.levels[depth + 1].append(node_hash(row[-2], row[-1]))
            depth += 1
        return index

    def _range(self, lo: int, hi: int) -> bytes:
        n = hi - lo
        if n & (n - 1) == 0 and lo % n == 0:
            depth = n.bit_length() - 1
            return self.levels[depth][lo // n]
        k = _split(n)
        return node_hash(self._range(lo, lo + k), self._range(lo + k, hi))

    def root(self, size: int | None = None) -> bytes:
        size = self.size if size is None else size
        if not 0 <= size <= self.size:
            raise ValueError("size outside the tree")
        return EMPTY_ROOT if size == 0 else self._range(0, size)

    def inclusion_proof(self, index: int, size: int | None = None) -> list[bytes]:
        size = self.size if size is None else size
        if not 0 <= index < size <= self.size:
            raise ValueError("index or size outside the tree")

        def path(m, lo, hi):
            if hi - lo == 1:
                return []
            k = _split(hi - lo)
            if m < lo + k:
                return path(m, lo, lo + k) + [self._range(lo + k, hi)]
            return path(m, lo + k, hi) + [self._range(lo, lo + k)]

        return path(index, 0, size)

    def consistency_proof(self, old: int, new: int | None = None) -> list[bytes]:
        new = self.size if new is None else new
        if not 0 < old <= new <= self.size:
            raise ValueError("sizes outside the tree")

        def sub(m, lo, hi, whole):
            n = hi - lo
            if m == n:
                return [] if whole else [self._range(lo, hi)]
            k = _split(n)
            if m <= k:
                return sub(m, lo, lo + k, whole) + [self._range(lo + k, hi)]
            return sub(m - k, lo + k, hi, False) + [self._range(lo, lo + k)]

        return sub(old, 0, new, True)


def root_from_inclusion(index: int, size: int, leaf: bytes, path: list[bytes]) -> bytes | None:
    """RFC 9162 section 2.1.3.2. Returns the implied root, or None if malformed."""
    if index < 0 or index >= size or len(leaf) != 32:
        return None
    fn, sn, r = index, size - 1, leaf
    for p in path:
        if sn == 0 or len(p) != 32:
            return None
        if fn & 1 or fn == sn:
            r = node_hash(p, r)
            if not fn & 1:
                while not fn & 1 and fn:
                    fn >>= 1
                    sn >>= 1
        else:
            r = node_hash(r, p)
        fn >>= 1
        sn >>= 1
    return r if sn == 0 else None


def verify_inclusion(index, size, leaf, path, root) -> bool:
    return root_from_inclusion(index, size, leaf, path) == root


def verify_consistency(old: int, new: int, old_root: bytes, new_root: bytes, path: list[bytes]) -> bool:
    """RFC 9162 section 2.1.4.2."""
    if old == new:
        return not path and old_root == new_root
    if old <= 0 or old > new or not path or any(len(p) != 32 for p in path):
        return False
    if old & (old - 1) == 0:
        path = [old_root] + list(path)
    fn, sn = old - 1, new - 1
    while fn & 1:
        fn >>= 1
        sn >>= 1
    fr = sr = path[0]
    for c in path[1:]:
        if sn == 0:
            return False
        if fn & 1 or fn == sn:
            fr, sr = node_hash(c, fr), node_hash(c, sr)
            if not fn & 1:
                while not fn & 1 and fn:
                    fn >>= 1
                    sn >>= 1
        else:
            sr = node_hash(sr, c)
        fn >>= 1
        sn >>= 1
    return fr == old_root and sr == new_root and sn == 0
