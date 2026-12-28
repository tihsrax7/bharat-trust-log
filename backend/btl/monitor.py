"""The two monitors.

Auditor: reads the department's database (read-only) and compares every row with its log
entry. It keeps its own copy of each record the first time the record matches the log.
That is how it can show the original value later: the public log holds only a salted
fingerprint, and the auditor's copy is proven right by matching that fingerprint.

Public monitor: needs no private data. It checks that the log is still publishing and
that recent history extends older history.
"""
from bisect import bisect_right
from datetime import datetime, timedelta, timezone

from .core.encoding import (CORRECTION, ERASED, KEY_EVENT, LAND, ORIGINAL, REVOKED, TYPE_NAMES, EncodingError, commitment)
from .core.merkle import verify_consistency

IST = timezone(timedelta(hours=5, minutes=30))
GRACE_HOURS = 72
SILENT_AFTER_HOURS = 26


def fingerprint(row: dict) -> str:
    try:
        return commitment(bytes.fromhex(row["salt"]), row["rtype"], row["fields"]).hex()
    except (EncodingError, KeyError, ValueError, AttributeError):
        return "unreadable"


def window_of(index: int, cps: list[dict]) -> tuple[int | None, int | None]:
    """Witness times before and after an entry first appeared: when it was really logged."""
    k = bisect_right([c["size"] for c in cps], index)
    before = cps[k - 1]["time"] if k else None
    after = cps[k]["time"] if k < len(cps) else None
    return before, after


def is_late(leaf, before: int | None) -> bool:
    if before is None or leaf.rtype == KEY_EVENT:
        return False
    end_of_day = datetime.fromisoformat(leaf.issue_date).replace(tzinfo=IST) + timedelta(days=1)
    return before - end_of_day.timestamp() > GRACE_HOURS * 3600


def audit(log, rows: list[dict], copies: dict[int, dict], cps: list[dict]) -> tuple[list[dict], list[dict]]:
    """Returns (findings, new verified copies). Every row and every entry is checked."""
    size = cps[-1]["size"] if cps else 0
    by_leaf, findings, fresh = {}, [], []

    def find(kind, index, **extra):
        findings.append({"kind": kind, "leaf": index, **extra})

    for r in rows:
        i = r["leaf_index"]
        if i is None or i >= log.tree.size or i in by_leaf:
            find("unlogged", None, row=r["row"], record_type=TYPE_NAMES.get(r["rtype"], "unknown"), claimed_date=r["issue_date"])
        else:
            by_leaf[i] = r

    erased = {lf.record_id for lf in log.leaves if lf.action == ERASED}
    plots: dict[tuple, set] = {}
    for i, lf in enumerate(log.leaves[:size]):
        if lf.rtype == KEY_EVENT or lf.action == ERASED or lf.record_id in erased:
            continue
        r, copy = by_leaf.get(i), copies.get(i)
        if r is None:
            find("missing", i, copy=copy and copy["fields"])
            continue
        observed = fingerprint(r)
        date_ok = r["issue_date"] == lf.issue_date
        if observed != lf.commitment.hex() or not date_ok or r["rtype"] != lf.rtype or r["version"] != lf.version:
            changed = []
            if copy:
                changed = [{"field": f, "logged": v, "now": r["fields"].get(f, "")}
                           for f, v in copy["fields"].items() if r["fields"].get(f) != v]
            if not date_ok:
                changed.append({"field": "issue_date", "logged": lf.issue_date, "now": r["issue_date"]})
            find("changed", i, logged_fingerprint=lf.commitment.hex(), observed_fingerprint=observed, changed=changed)
            continue
        if not copy:
            fresh.append({"leaf_index": i, "issue_date": r["issue_date"], "fields": r["fields"], "salt": r["salt"]})
        if lf.rtype == LAND and lf.action != REVOKED:
            f = r["fields"]
            plots.setdefault((f["taluka"], f["village"], f["survey"]), set()).add(lf.record_id)
        if lf.action in (ORIGINAL, CORRECTION):
            before, after = window_of(i, cps)
            if is_late(lf, before):
                find("late", i, claimed_date=lf.issue_date, logged_after=before, logged_before=after)
    for (_, _, survey), ids in plots.items():
        if len(ids) > 1:
            newest = max(log.heads[x] for x in ids)
            find("duplicate", newest, survey=survey, histories=len(ids))
    return findings, fresh


def public_monitor(log, cps: list[dict], parse, now: int) -> dict:
    """Runs on public data only. `parse` turns a stored note into a SignedCheckpoint."""
    if not cps:
        return {"fresh": False, "consistent": True, "last": None, "size": 0}
    tail = [parse(c["note"]).checkpoint for c in cps[-6:]]
    ok = tail[-1].root == log.tree.root(tail[-1].size)
    for a, b in zip(tail, tail[1:]):
        ok = ok and a.size <= b.size and verify_consistency(
            a.size, b.size, a.root, b.root, log.tree.consistency_proof(a.size, b.size))
    last = cps[-1]["time"]
    return {"fresh": now - last < SILENT_AFTER_HOURS * 3600, "consistent": ok, "last": last, "size": cps[-1]["size"]}
