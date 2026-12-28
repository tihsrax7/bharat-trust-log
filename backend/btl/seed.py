"""Synthetic data. The taluka, villages, people and records are all invented."""
import random
from datetime import datetime, timedelta

from .core.encoding import CERTIFICATE, KEY_ADD, LAND, RTI_APPLICATION, RTI_REPLY
from .keys import CERTS, REVENUE, RTI
from .monitor import IST

DISTRICT, TALUKA = "नमुना", "शिवपूर"
VILLAGES = ["वडगाव", "पिंपळे", "आंबेगाव", "निमगाव"]
FIRST = ["सुनीता", "रमेश", "अनिता", "गणेश", "मीना", "विजय", "लता", "संतोष", "कविता", "दत्ता", "उषा", "प्रकाश"]
LAST = ["पाटील", "जाधव", "शिंदे", "मोरे", "काळे", "भोसले", "गायकवाड", "साळुंखे"]
CROPS = ["ऊस", "ज्वारी", "कांदा", "गहू", "सोयाबीन", "भात"]
SUBJECTS = ["रस्ता दुरुस्ती खर्च", "पाणी पुरवठा योजना", "शाळा इमारत निधी", "ग्रामसभा ठराव"]
KINDS = [("उत्पन्न दाखला", "वार्षिक उत्पन्न नोंद"), ("रहिवासी दाखला", "रहिवास कालावधी 15 वर्षे")]
STORY_PLOT = {"district": DISTRICT, "taluka": TALUKA, "village": "वडगाव", "survey": "45/2", "area": "1.25",
              "owner": "सुनीता पाटील", "crop": "ऊस", "remarks": ""}


def person(rng):
    return f"{rng.choice(FIRST)} {rng.choice(LAST)}"


def seed(world, days: int = 30, per_day: int = 8, number: int = 0):
    """Fills a sandbox with `days` of history. With in-process witnesses the clock is simulated;
    with separate witness processes everything is logged now, because they use their own clocks."""
    rng = random.Random(number)
    simulate = not world.remote
    world.batch = {"leaves": [], "records": [], "checkpoints": []}
    end = datetime.now(IST)
    pairs = {o: [s.slug for s in world.ids.officers.values() if s.office == o] for o in (REVENUE, RTI, CERTS)}

    def at(day, hour):
        t = (end - timedelta(days=days - day)).replace(hour=hour, minute=rng.randint(3, 55), second=0, microsecond=0)
        if simulate:
            world._fixed = int(t.timestamp())

    at(0, 9)
    for o in world.ids.officers.values():
        if o.office != "ADMIN":
            world.key_event(o, KEY_ADD)
    world.publish()

    used, live, refs = {("वडगाव", "45/2")}, [], 0
    waiting = []
    for day in range(days):
        at(day, 11)
        for n in range(per_day):
            roll = rng.random()
            if roll < 0.60 or not live:
                while True:
                    v, s = rng.choice(VILLAGES), f"{rng.randint(1, 180)}/{rng.randint(1, 4)}"
                    if (v, s) not in used:
                        break
                used.add((v, s))
                i = world.issue(LAND, {"district": DISTRICT, "taluka": TALUKA, "village": v, "survey": s,
                                       "area": f"{rng.uniform(0.2, 4):.2f}", "owner": person(rng), "crop": rng.choice(CROPS),
                                       "remarks": ""}, rng.sample(pairs[REVENUE], 2), checked=False)
                live.append(i)
            elif roll < 0.665 and live:
                i = live.pop(rng.randrange(len(live)))
                rec = next(r for r in world.batch["records"] if r["leaf_index"] == i)
                from .core.encoding import CORRECTION
                world._follow(rec["record_id"], CORRECTION, {**rec["fields"], "crop": rng.choice(CROPS), "remarks": "दुरुस्ती"},
                              "CLERICAL", rng.sample(pairs[REVENUE], 2))
            elif roll < 0.86:
                if waiting and rng.random() < 0.5:
                    ref, who = waiting.pop(0)
                    refs += 1
                    world.issue(RTI_REPLY, {"reference": f"RPL/2026/{refs:04d}", "application": ref, "applicant": who,
                                            "reply": "माहिती सोबत जोडली आहे"}, pairs[RTI])
                else:
                    refs += 1
                    who, ref = person(rng), f"RTI/2026/{refs:04d}"
                    waiting.append((ref, who))
                    world.issue(RTI_APPLICATION, {"reference": ref, "applicant": who, "subject": rng.choice(SUBJECTS)}, pairs[RTI])
            else:
                refs += 1
                kind, details = rng.choice(KINDS)
                world.issue(CERTIFICATE, {"reference": f"CRT/2026/{refs:04d}", "kind": kind, "holder": person(rng),
                                          "details": details}, pairs[CERTS])
        at(day, 18)
        world.publish()
    world._fixed = None
    world.publish()          # a fresh checkpoint, so the log is not "silent" when the demo opens
    b, world.batch = world.batch, None
    world.db.add_leaves(0, b["leaves"])
    world.db.add_records(b["records"])
    world.db.add_checkpoints(b["checkpoints"])
    world.state["watch"] = {"plot": [TALUKA, "वडगाव", "45/2"], "to": "सुनीता पाटील"}
    world.state["alerts"], world.state["attempts"] = [], []
    world.audit()            # the auditor takes its verified copies
    world.save()
    return world
