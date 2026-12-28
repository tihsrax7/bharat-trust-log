"""The usual answer to this problem, for a fair comparison.

A hash chain kept in the same database as the records. We wrote it ourselves as a
stand-in for the common design. It detects a careless edit. It does not detect an insider
who edits the record and then recomputes the chain, because nobody outside holds a copy.
"""
import json
from hashlib import sha256


class HashChain:
    def __init__(self, records: list[dict]):
        self.rows = [{"record": dict(r), "hash": ""} for r in records]
        self.rehash()

    @staticmethod
    def _link(prev: str, record: dict) -> str:
        return sha256((prev + json.dumps(record, sort_keys=True)).encode()).hexdigest()

    def rehash(self):
        prev = ""
        for row in self.rows:
            prev = row["hash"] = self._link(prev, row["record"])

    def verifies(self) -> bool:
        prev = ""
        for row in self.rows:
            if row["hash"] != self._link(prev, row["record"]):
                return False
            prev = row["hash"]
        return True


def naive_root(leaves: list[bytes]) -> bytes:
    """A Merkle tree with three common mistakes: no prefixes, sorted pairs, copied last leaf."""
    row = [sha256(x).digest() for x in leaves]
    while len(row) > 1:
        if len(row) % 2:
            row.append(row[-1])
        row = [sha256(b"".join(sorted(row[i:i + 2]))).digest() for i in range(0, len(row), 2)]
    return row[0]


def baseline_verdict(attack: int, records: list[dict]) -> str:
    """Runs the same insider action against the hash chain. 'n/a' where it has no such part."""
    chain = HashChain(records)
    if attack == 1:
        chain.rows[3]["record"]["area"] = "9.99"
    elif attack == 2:
        del chain.rows[3]
    elif attack == 3:
        chain.rows[3]["record"]["date"] = "2020-01-01"
    elif attack == 4:
        chain.rows.append({"record": {**records[0], "date": "2020-01-01"}, "hash": ""})
    elif attack == 5:
        chain.rows[0]["record"]["area"] = "9.99"
    elif attack == 7:
        chain.rows[2], chain.rows[3] = chain.rows[3], chain.rows[2]
    elif attack == 6:
        other = HashChain(records)
        other.rows[0]["record"]["area"] = "9.99"
        other.rehash()
        return "missed" if other.verifies() and chain.verifies() else "caught"
    elif attack == 8:
        a, b, c, d = b"a", b"b", b"c", b"d"
        inner = [b"".join(sorted([sha256(x).digest(), sha256(y).digest()])) for x, y in ((a, b), (c, d))]
        return "missed" if naive_root(inner) == naive_root([a, b, c, d]) else "caught"
    else:
        return "n/a"
    chain.rehash()          # the insider controls the database, so they can do this too
    return "missed" if chain.verifies() else "caught"
