"""The public log: checks who may write, appends, signs, publishes, serves proofs."""
from .core import latest
from .core.encoding import (CORRECTION, ERASED, KEY_ADD, KEY_EVENT, KEY_REVOKE, NO_PREVIOUS, ORIGINAL, REVOKED,
                            Leaf)
from .core.merkle import MerkleTree
from .core.notes import Checkpoint, SignedCheckpoint, verify_sig
from .witness import Refusal, apply_to_map

MAX_PER_OFFICER = 40   # entries one officer may sign between two checkpoints


class Rejected(Exception):
    """The log refused an entry. The attempt is kept for the auditor."""


class PublicLog:
    def __init__(self, ids, origin: str):
        self.ids, self.origin = ids, origin
        self.entries: list[bytes] = []
        self.leaves: list[Leaf] = []
        self.tree = MerkleTree()
        self.map = latest.LatestMap()
        self.maps: dict[int, latest.LatestMap] = {}       # tree size -> map at that size
        self.active: dict[bytes, tuple[bytes, str]] = {}  # officer key id -> (public key, office)
        self.heads: dict[bytes, int] = {}                 # record id -> newest entry
        self.window: dict[bytes, int] = {}                # entries per officer since last checkpoint

    # -- writing
    def check(self, leaf: Leaf):
        """Every rule an entry must satisfy. Validity depends on its position in the log."""
        a, b = leaf.signers
        if a == b:
            raise Rejected("Two different officers must sign")
        if leaf.rtype == KEY_EVENT:
            if leaf.action not in (KEY_ADD, KEY_REVOKE):
                raise Rejected("Not a valid key event")
            signers = {o.key.id: (o.key.public, "ADMIN") for o in self.ids.admins}
        else:
            if leaf.action not in (ORIGINAL, CORRECTION, REVOKED, ERASED):
                raise Rejected("Not a valid action")
            signers = self.active
        for kid, sig in zip(leaf.signers, leaf.signatures):
            if kid not in signers:
                raise Rejected("A signing key is not active: it was revoked or never registered")
            public, office = signers[kid]
            if leaf.rtype != KEY_EVENT and office != leaf.office:
                raise Rejected("The officer does not belong to this office")
            if not verify_sig(public, sig, leaf.signed_message()):
                raise Rejected("An officer's signature is missing or not valid")
            if self.window.get(kid, 0) >= MAX_PER_OFFICER:
                raise Rejected("This officer has reached the limit until the next checkpoint")
        if leaf.rtype == KEY_EVENT:
            return
        head = self.heads.get(leaf.record_id)
        if leaf.action == ORIGINAL:
            if head is not None or leaf.version != 1 or leaf.previous != NO_PREVIOUS:
                raise Rejected("This record already exists: a change must be a linked correction")
            return
        if head is None or leaf.previous != head:
            raise Rejected("A correction must link to the newest version")
        old = self.leaves[head]
        if old.action in (REVOKED, ERASED) or leaf.version != old.version + 1 or leaf.rtype != old.rtype:
            raise Rejected("This change does not follow from the newest version")

    def append(self, leaf: Leaf) -> int:
        data = leaf.encode()
        if Leaf.decode(data) != leaf:
            raise Rejected("The entry is not in canonical form")
        self.check(leaf)
        return self._add(data, leaf)

    def _add(self, data: bytes, leaf: Leaf | None = None) -> int:
        leaf = leaf or Leaf.decode(data)
        i = self.tree.append(data)
        self.entries.append(data)
        self.leaves.append(leaf)
        self.map = apply_to_map(self.map, i, data)
        for kid in leaf.signers:
            self.window[kid] = self.window.get(kid, 0) + 1
        if leaf.rtype == KEY_EVENT:
            office, _, public = leaf.note.partition(":")
            if leaf.action == KEY_ADD:
                self.active[leaf.record_id[:4]] = (bytes.fromhex(public), office)
            else:
                self.active.pop(leaf.record_id[:4], None)
        else:
            self.heads[leaf.record_id] = i
        return i

    def restore(self, entries: list[bytes]):
        for data in entries:
            self._add(data)
        self.window.clear()     # past entries do not count towards the current limit

    def receipt(self, index: int, now: int) -> dict:
        """A signed promise that this entry will be in the next checkpoint."""
        text = f"btl-receipt/v1\n{self.origin}\n{index}\n{self.tree.levels[0][index].hex()}\n{now}\n"
        return {"text": text, "signature": self.ids.log.sign(text.encode()).hex()}

    # -- publishing
    def sign_tree(self, tree: MerkleTree, map_root: bytes) -> SignedCheckpoint:
        cp = Checkpoint(self.origin, tree.size, tree.root(), map_root)
        return SignedCheckpoint(cp, self.ids.log.sign(cp.text().encode()))

    def ask_witnesses(self, sc: SignedCheckpoint, tree: MerkleTree, entries: list[bytes], witnesses) -> list[dict]:
        """Collects co-signatures into `sc` and returns every refusal."""
        trust = self.ids.trust()
        note, refusals = sc.to_note(trust), []
        for w in witnesses:
            try:
                old = w.size(self.origin)
                proof = tree.consistency_proof(old) if 0 < old <= tree.size else []
                sc.cosignatures.append(w.add_checkpoint(note, old, proof, entries[old:]))
            except Refusal as e:
                refusals.append({"witness": w.key.name, "reason": e.reason, "evidence": e.evidence})
        return refusals

    def publish(self, witnesses) -> tuple[SignedCheckpoint, list[dict]]:
        sc = self.sign_tree(self.tree, self.map.root)
        self.maps[self.tree.size] = self.map
        refusals = self.ask_witnesses(sc, self.tree, self.entries, witnesses)
        self.window.clear()
        return sc, refusals

    def map_at(self, size: int) -> latest.LatestMap:
        if size not in self.maps:
            m = latest.LatestMap()
            for i, data in enumerate(self.entries[:size]):
                m = apply_to_map(m, i, data)
            self.maps[size] = m
        return self.maps[size]
