"""Checks an evidence file without the server, the database or the department.

    python -m btl.check_evidence evidence.json

It proves what was originally logged and that independent witnesses signed for it.
The "observed" side is the auditor's own statement of what the database held.
"""
import json
import sys

from .core.encoding import EncodingError, Leaf, commitment
from .core.merkle import verify_inclusion
from .core.notes import SignedCheckpoint, Trust


def trust_from(j: dict) -> Trust:
    return Trust(j["log_name"], bytes.fromhex(j["log_public"]),
                 {bytes.fromhex(w["id"]): (w["name"], bytes.fromhex(w["public"])) for w in j["witnesses"]}, j["quorum"])


def check(pack: dict) -> tuple[bool, list[tuple[str, bool]]]:
    steps = []
    try:
        trust = trust_from(pack["trust"])
        leaf = Leaf.decode(bytes.fromhex(pack["leaf"]))
        sc = SignedCheckpoint.from_note(pack["checkpoint"], trust)
        cp = sc.checkpoint
        steps.append(("The log signed this checkpoint", trust.log_signed(sc)))
        steps.append((f"At least {trust.quorum} witnesses co-signed it", len(trust.valid_cosigners(sc)) >= trust.quorum))
        steps.append(("The original entry is in that checkpoint", pack["tree_size"] == cp.size and verify_inclusion(
            pack["leaf_index"], cp.size, leaf.hash(), [bytes.fromhex(h) for h in pack["inclusion_path"]], cp.root)))
        if "original" in pack:
            o = pack["original"]
            steps.append(("The original values match the logged fingerprint",
                          commitment(bytes.fromhex(o["salt"]), leaf.rtype, o["fields"]) == leaf.commitment))
        f = pack["finding"]
        if f["kind"] == "changed" and f["observed_fingerprint"] != "unreadable":
            date_changed = any(c["field"] == "issue_date" for c in f["changed"])
            steps.append(("The value found in the database is different",
                          f["observed_fingerprint"] != leaf.commitment.hex() or date_changed))
    except (KeyError, ValueError, TypeError, EncodingError) as e:
        steps.append((f"The file is readable ({type(e).__name__})", False))
    return bool(steps) and all(ok for _, ok in steps), steps


def main():
    with open(sys.argv[1], encoding="utf-8") as f:
        pack = json.load(f)
    ok, steps = check(pack)
    for name, passed in steps:
        print("PASS " if passed else "FAIL ", name)
    print("Evidence holds" if ok else "Evidence does not hold")
    print("Keys used are the ones inside the file. Compare them with the published keys before relying on this.")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
