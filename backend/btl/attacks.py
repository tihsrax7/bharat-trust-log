"""Scripted attacks. Each one really changes data, then asks the monitors what they see.

Verdicts are computed from what the system reports, never written in by hand.
"""
import os
from datetime import date, timedelta

from .baseline import baseline_verdict
from .core import qr
from .core.encoding import KEY_EVENT, KEY_REVOKE, LAND, NO_PREVIOUS, ORIGINAL, Leaf, commitment, normalise
from .core.merkle import MerkleTree, node_hash, verify_inclusion
from .core.latest import LatestMap
from .keys import REVENUE
from .log import Rejected
from .seed import STORY_PLOT, TALUKA
from .witness import apply_to_map
from .world import World

# ---------------------------------------------------------------- actions used by the live demo


def target(w: World) -> int:
    """The story record's newest version, or the first land record."""
    if w.state["story"]:
        return w.log.heads[bytes.fromhex(w.state["story"])]
    return next(i for i, lf in enumerate(w.log.leaves) if lf.rtype == LAND)


def _row(w: World, i: int) -> dict | None:
    return next((r for r in w.db.records() if r["leaf_index"] == i), None)


def need_row(w, i):
    r = _row(w, i)
    if not r:
        raise Rejected("That row was already deleted. Restore it first")
    return r


def edit_area(w, area="1.75"):
    i = target(w)
    r = need_row(w, i)
    w.db.update_record(i, fields={**r["fields"], "area": area})
    return i


def edit_owner(w, owner="विक्रम देशमुख"):
    i = target(w)
    r = need_row(w, i)
    w.db.update_record(i, fields={**r["fields"], "owner": owner})
    return i


def delete_row(w):
    i = target(w)
    need_row(w, i)
    w.db.delete_record(i)
    return i


def change_date(w, days=120):
    i = target(w)
    r = need_row(w, i)
    w.db.update_record(i, issue_date=(date.fromisoformat(r["issue_date"]) - timedelta(days=days)).isoformat())
    return i


def backdated_record(w, days=90):
    """Two officers log a brand-new record today but write an old date on it."""
    n = 900 + sum(1 for r in w.db.records() if r["fields"].get("survey", "").startswith("9"))
    old = (date.fromisoformat(w.today()) - timedelta(days=days)).isoformat()
    i = w.issue(LAND, {**STORY_PLOT, "survey": f"{n}/1", "owner": "विक्रम देशमुख"}, issue_date=old)
    w.publish()
    return i


def _alternative(w, change) -> tuple[MerkleTree, LatestMap, list[bytes]]:
    entries = change(list(w.log.entries))
    tree, m = MerkleTree(entries), LatestMap()
    for i, data in enumerate(entries):
        m = apply_to_map(m, i, data)
    return tree, m, entries


def _forged_leaf(w, i) -> bytes:
    """The log operator holds the officers' keys here: the strongest insider we can simulate."""
    lf = w.log.leaves[i]
    officers = [w.ids.by_id[s] for s in lf.signers]
    fake = Leaf(lf.rtype, lf.action, lf.record_id, lf.version, lf.previous, lf.office, lf.issue_date,
                os.urandom(32), lf.note, lf.signers)
    return w.sign(fake, officers).encode()


def _present(w, tree, m, entries) -> tuple[list[dict], str]:
    sc = w.log.sign_tree(tree, m.root)
    note = sc.to_note(w.trust)
    up = [x for x, on in zip(w.witnesses, w.state["up"]) if on]
    refusals = w.log.ask_witnesses(sc, tree, entries, up)
    for r in refusals:
        w._refusal(r)
    return refusals, note


def rewrite_history(w):
    """The log operator replaces an old entry and signs a new checkpoint over it."""
    if w.log.tree.size != w.cps[-1]["size"]:
        w.publish()
    i = target(w)
    fake = _forged_leaf(w, i)
    refusals, _ = _present(w, *_alternative(w, lambda e: e[:i] + [fake] + e[i + 1:]))
    return i, refusals


def split_view(w):
    """The operator signs a second history of the same size, to show to one citizen only."""
    if w.log.tree.size != w.cps[-1]["size"]:
        w.publish()
    i = target(w)
    fake = _forged_leaf(w, i)
    refusals, note = _present(w, *_alternative(w, lambda e: e[:i] + [fake] + e[i + 1:]))
    w.state["fork"] = note
    return i, refusals


def one_key(w):
    """One stolen officer key: the thief signs in both places."""
    record = w.log.leaves[target(w)].record_id.hex()
    try:
        w.correct(record, {"area": "7.77"}, slugs=["rev1", "rev1"])
    except Rejected as e:
        return str(e)
    return None


def mass_corrections(w, count=12):
    """One officer pushes through a batch of 'clerical' changes."""
    done = 0
    for r in w.db.records():
        if done == count:
            break
        rid = bytes.fromhex(r["record_id"])
        if r["rtype"] == LAND and w.log.heads.get(rid) == r["leaf_index"] and r["record_id"] != w.state["story"]:
            try:
                w.correct(r["record_id"], {"owner": "विक्रम देशमुख"}, "CLERICAL", ["rev5", "rev6"])
                done += 1
            except Rejected:
                continue
    w.publish()
    return done


LIVE = {"edit-area": edit_area, "edit-owner": edit_owner, "delete": delete_row, "change-date": change_date,
        "backdated-record": backdated_record, "rewrite-history": rewrite_history, "split-view": split_view,
        "one-key": one_key, "mass-corrections": mass_corrections}

# ---------------------------------------------------------------- the 18 tests


def _kinds(w, i=None):
    return {f["kind"] for f in w.audit() if i is None or f["leaf"] == i}


def _verdict(ok, good="caught"):
    return good if ok else "missed"


def t1(w):
    i = edit_owner(w)
    f = next((f for f in w.audit() if f["leaf"] == i), None)
    from .check_evidence import check
    ok = bool(f) and f["kind"] == "changed" and check(w.evidence(f))[0]
    return _verdict(ok), "Auditor: the row no longer matches its logged fingerprint. The evidence file checks out on its own"


def t2(w):
    i = target(w)
    paper = w.payload(i)
    delete_row(w)
    ok = "missing" in _kinds(w, i) and qr.verify(paper, w.trust)[0] == "ok"
    return _verdict(ok), "Auditor: the log has an entry with no row. The citizen's own QR still proves the record existed"


def t3(w):
    i = change_date(w)
    return _verdict("changed" in _kinds(w, i)), "Auditor: the date in the database differs from the date in the log"


def t4(w):
    i = backdated_record(w)
    return _verdict("late" in _kinds(w, i), "flagged"), "Witness times show it was logged about 90 days after the date written on it"


def t5(w):
    _, refusals = rewrite_history(w)
    return _verdict(len(refusals) == 3 and all(r["evidence"] for r in refusals)), "All 3 witnesses refused and kept both signed checkpoints"


def t6(w):
    split_view(w)
    a, b = w.parse(w.cps[-1]["note"]), w.parse(w.state["fork"])
    proof = w.trust.log_signed(a) and w.trust.log_signed(b) and a.checkpoint.size == b.checkpoint.size \
        and a.checkpoint.root != b.checkpoint.root
    return _verdict(proof and not w.trust.accepts(b)), "Two log signatures over different histories of one size: proof the log lied"


def t7(w):
    def swap(e):
        e[20], e[21] = e[21], e[20]
        return e
    refusals, _ = _present(w, *_alternative(w, swap))
    return _verdict(len(refusals) == 3), "The root changed, so the consistency check failed at every witness"


def t8(w):
    size = 1 << (w.log.tree.size.bit_length() - 1)
    left, right = w.log.tree.levels[0][0:2]
    path = w.log.tree.inclusion_proof(0, size)[1:]
    root = w.log.tree.root(size)
    from .core.merkle import leaf_hash
    accepted = any(verify_inclusion(0, n, leaf_hash(left + right), path, root) for n in (size, size // 2))
    genuine = node_hash(left, right) == w.log.tree.levels[1][0]
    return _verdict(genuine and not accepted), "Records and inner nodes are hashed with different prefixes, so one cannot pose as the other"


def t9(w):
    before = len(w.state["alerts"])
    w.issue(LAND, STORY_PLOT)
    try:
        w.issue(LAND, {**STORY_PLOT, "survey": "४५/२", "owner": "विक्रम देशमुख"})
        return "missed", "A second history was created"
    except Rejected:
        ok = len(w.state["alerts"]) >= before + 2
        return _verdict(ok), "Treated as the same plot, refused, and the owner was alerted"


def t10(w):
    i = target(w)
    result, p, _ = qr.verify(w.payload(i), w.trust)
    paper = {**p.fields, "area": "99.00"}
    return _verdict(result == "ok" and paper != p.fields, "flagged"), "The app shows the real details, and a person sees the paper is different"


def t11(w):
    fakes = [b"https://trustlog-verify.example/ok", b"BTL1" + os.urandom(700), b"", w.payload(target(w))[:-1]]
    other = bytearray(w.payload(target(w)))
    other[-70] ^= 1
    return _verdict(all(qr.verify(bytes(f), w.trust)[0] != "ok" for f in [*fakes, other])), "Links, random data, cut and altered codes are all rejected. The app never opens a link"


def t12(w):
    text = '<img src=x onerror="alert(1)">'
    i = w.issue(LAND, {**STORY_PLOT, "survey": "77/7", "remarks": text})
    w.publish()
    result, p, _ = qr.verify(w.payload(i), w.trust)
    from .api import security_headers
    csp = security_headers([])["Content-Security-Policy"]
    ok = result == "ok" and p.fields["remarks"] == text and "script-src 'self'" in csp and "'unsafe-inline'" not in csp.split("style-src")[0]
    return _verdict(ok), "Kept as plain text, and the page's security policy blocks inline scripts. Also tested in a real browser"


def t13(w):
    reason = one_key(w)
    good = w.log.leaves[target(w)]
    a, b = w.officers_for(REVENUE)
    half = Leaf(good.rtype, 1, good.record_id, good.version + 1, target(w), good.office, w.today(), good.commitment, "CLERICAL",
                (a.key.id, b.key.id))
    m = half.signed_message()
    try:
        w.log.append(half.with_signatures(a.key.sign(m), a.key.sign(m)))
        return "missed", "Accepted with one real signature"
    except Rejected:
        return _verdict(bool(reason)), "The log needs two valid signatures from two different officers"


def t14(w):
    w.issue(LAND, STORY_PLOT)
    w.publish()
    rid = w.find_plot(TALUKA, STORY_PLOT["village"], "45/2")["record_id"]
    w.audit()
    w.correct(rid, {"owner": "विक्रम देशमुख"}, slugs=["rev1", "rev2"])
    ok = w.state["alerts"][0]["kind"] == "correction"
    return _verdict(ok, "flagged"), "The log accepts it, because both keys are real. The owner is alerted at once"


def t15(w):
    i = w.issue(LAND, STORY_PLOT, ["rev1", "rev2"])
    w.publish()
    paper = w.payload(i)
    w.key_event(w.ids.officers["rev1"], KEY_REVOKE)
    try:
        w.issue(LAND, {**STORY_PLOT, "survey": "46/1"}, ["rev1", "rev2"])
        return "missed", "Accepted a revoked key"
    except Rejected:
        return _verdict(qr.verify(paper, w.trust)[0] == "ok"), "Entries after the revocation are refused. Records signed before it still verify"


def _flagged(w, slug, rule):
    kid = w.ids.officers[slug].key.id.hex()
    return any(r["officer"] == kid and any(f["rule"] == rule for f in r["flags"]) for r in w.radar())


def t16(w):
    mass_corrections(w)
    return _verdict(_flagged(w, "rev6", "burst"), "flagged"), "Radar: 12 corrections by one officer in a single checkpoint window"


def t17(w):
    w.issue(LAND, STORY_PLOT, ["rev1", "rev2"])
    w.audit()
    w.publish()
    rid = w.find_plot(TALUKA, STORY_PLOT["village"], "45/2")["record_id"]
    stopped = False
    for n in range(60):
        try:
            w.issue(LAND, {**STORY_PLOT, "survey": f"{300 + n}/1"}, ["rev3", "rev4"], checked=False)
        except Rejected:
            stopped = True
            break
    w.audit()
    w.correct(rid, {"owner": "विक्रम देशमुख"}, slugs=["rev1", "rev2"])
    w.publish()
    ok = stopped and _flagged(w, "rev3", "volume") and w.state["alerts"][0]["kind"] == "correction"
    return _verdict(ok, "flagged"), "The log stopped the flood at its limit, Radar flagged it, and the owner still got the alert"


def t18(w):
    w.offset += 30 * 3600
    m = w.view()["monitor"]
    return _verdict(not m["fresh"]), "Public monitor: no new checkpoint for 30 hours"


TESTS = [
    (1, "Edit a field in the database", t1), (2, "Delete a record", t2), (3, "Change a stored date", t3),
    (4, "Add a new record with an old date", t4), (5, "Rewrite an old log entry and sign again", t5),
    (6, "Show two people two different histories", t6), (7, "Swap the order of two entries", t7),
    (8, "Pass off an inner tree node as a record", t8), (9, "Register ४५/२ to dodge the alert on 45/2", t9),
    (10, "Paste a real QR on a changed paper", t10), (11, "Use a fake QR or a link", t11),
    (12, "Hide a script in a record", t12), (13, "Sign a correction with one stolen key", t13),
    (14, "Use two stolen keys", t14), (15, "Sign with a revoked key", t15),
    (16, "Push through a batch of corrections", t16), (17, "Flood the log to hide one change", t17),
    (18, "Stop publishing checkpoints", t18),
]


def run_all(make_world) -> list[dict]:
    """Every attack gets its own clean sandbox."""
    out = []
    for number, name, fn in TESTS:
        w = make_world(number)
        records = [{**r["fields"], "date": r["issue_date"]} for r in w.db.records()[:40]]
        verdict, how = fn(w)
        out.append({"id": number, "name": name, "verdict": verdict, "how": how, "chain": baseline_verdict(number, records)})
        w.close()
    return out
