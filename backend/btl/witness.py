"""An independent witness.

It remembers the last checkpoint it co-signed for each log. It co-signs a new one only if
the log's signature is valid, the new tree extends the old one, and replaying the new
entries gives the same tree root and the same latest-version map. Otherwise it refuses
and keeps both signed checkpoints as evidence.

Run it inside the demo server, or as its own process: see btl/witness_server.py.
"""
import time

from .core import latest
from .core.encoding import KEY_EVENT, Leaf
from .core.merkle import MerkleTree, verify_consistency
from .core.notes import Key, SignedCheckpoint, Trust, cosign_message


class Refusal(Exception):
    def __init__(self, reason: str, evidence: dict | None = None):
        super().__init__(reason)
        self.reason, self.evidence = reason, evidence


def apply_to_map(m: latest.LatestMap, index: int, data: bytes) -> latest.LatestMap:
    """The one public rule that turns log entries into the latest-version map."""
    leaf = Leaf.decode(data)
    if leaf.rtype == KEY_EVENT:
        return m
    return m.put(latest.map_key(leaf.record_id), latest.encode_value(index, leaf.hash()))


class _State:
    def __init__(self):
        self.tree, self.map, self.note = MerkleTree(), latest.LatestMap(), None


class Witness:
    def __init__(self, key: Key, trust: Trust, clock=time.time):
        self.key, self.trust, self.clock = key, trust, clock
        self.states: dict[str, _State] = {}

    def size(self, origin: str) -> int:
        s = self.states.get(origin)
        return s.tree.size if s else 0

    def restore(self, origin: str, entries: list[bytes], note: str | None):
        s = _State()
        for i, data in enumerate(entries):
            s.map = apply_to_map(s.map, s.tree.append(data), data)
        s.note = note
        self.states[origin] = s

    def forget(self, origin: str):
        self.states.pop(origin, None)

    def add_checkpoint(self, note: str, old_size: int, proof: list[bytes], entries: list[bytes]):
        """Returns (key id, time, signature) or raises Refusal."""
        try:
            sc = SignedCheckpoint.from_note(note, self.trust)
        except ValueError as e:
            raise Refusal(f"Malformed checkpoint: {e}") from None
        cp = sc.checkpoint
        if not self.trust.log_signed(sc):
            raise Refusal("The log's signature is not valid")
        s = self.states.get(cp.origin) or _State()

        def evidence():
            return {"earlier": s.note, "conflicting": note}

        if old_size != s.tree.size:
            raise Refusal(f"This witness last saw size {s.tree.size}")
        if cp.size < s.tree.size:
            raise Refusal("The new checkpoint is smaller than one already co-signed", evidence())
        if s.tree.size and not verify_consistency(s.tree.size, cp.size, s.tree.root(), cp.root, proof):
            reason = ("Two different histories were signed for the same size" if cp.size == s.tree.size
                      else "The new history does not extend the old one")
            raise Refusal(reason, evidence())
        if len(entries) != cp.size - s.tree.size:
            raise Refusal("The new entries were not supplied")

        # Work on the side, so a refused checkpoint changes nothing.
        old = s.tree.size
        tree, new_map = MerkleTree(), s.map
        tree.levels = [row[:] for row in s.tree.levels]
        try:
            for i, data in enumerate(entries):
                tree.append(data)
                new_map = apply_to_map(new_map, old + i, data)
        except ValueError as e:
            raise Refusal(f"An entry is malformed: {e}") from None
        if tree.root() != cp.root:
            raise Refusal("The published entries do not match the signed root", evidence())
        if new_map.root != cp.map_root:
            raise Refusal("The latest-version map does not match the log", evidence())

        s.tree, s.map, s.note = tree, new_map, note
        self.states[cp.origin] = s
        t = int(self.clock())
        return self.key.id, t, self.key.sign(cosign_message(cp.text(), t))
