"""Radar: unusual correction patterns, from public metadata only.

Each flag shows its rule, its threshold and the numbers behind it. A flag asks a person
to look. It is not proof of wrongdoing.
"""
from collections import Counter, defaultdict
from datetime import datetime
from statistics import median

from .core.encoding import CORRECTION, KEY_EVENT
from .monitor import IST, is_late, window_of

MIN_CORRECTIONS = 6
SHARE_FACTOR = 3.0
SHARE_FLOOR = 0.10
BURST = 8
VOLUME = 25
NIGHT_MIN = 4


def radar(leaves, cps: list[dict]) -> list[dict]:
    total, corr, night, late = Counter(), Counter(), Counter(), Counter()
    bursts: dict[bytes, Counter] = defaultdict(Counter)
    volume: dict[bytes, Counter] = defaultdict(Counter)
    office = {}
    for i, lf in enumerate(leaves):
        if lf.rtype == KEY_EVENT:
            continue
        before, after = window_of(i, cps)
        for kid in lf.signers:
            total[kid] += 1
            office[kid] = lf.office
            volume[kid][after] += 1
            if is_late(lf, before):
                late[kid] += 1
            if lf.action == CORRECTION:
                corr[kid] += 1
                bursts[kid][after] += 1
                if after:
                    hour = datetime.fromtimestamp(after, IST).hour
                    if hour >= 22 or hour < 6:
                        night[kid] += 1
    out = []
    for kid, n in total.items():
        peers = [corr[k] / total[k] for k in total if k != kid and office[k] == office[kid]]
        usual = median(peers) if peers else 0.0
        limit = max(SHARE_FACTOR * usual, SHARE_FLOOR)
        share, burst = corr[kid] / n, max(bursts[kid].values(), default=0)
        flags = []
        if corr[kid] >= MIN_CORRECTIONS and share > limit and peers:
            flags.append({"rule": "share", "value": round(share, 3), "limit": round(limit, 3), "usual": round(usual, 3)})
        if burst >= BURST:
            flags.append({"rule": "burst", "value": burst, "limit": BURST})
        most = max(volume[kid].values(), default=0)
        if most >= VOLUME:
            flags.append({"rule": "volume", "value": most, "limit": VOLUME})
        if night[kid] >= NIGHT_MIN:
            flags.append({"rule": "night", "value": night[kid], "limit": NIGHT_MIN})
        out.append({"officer": kid.hex(), "office": office[kid], "entries": n, "corrections": corr[kid],
                    "late": late[kid], "flags": flags})
    return sorted(out, key=lambda r: (-len(r["flags"]), -r["corrections"]))
