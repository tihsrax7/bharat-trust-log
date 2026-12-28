import json
import os
import random

import pytest

from btl import attacks, attacks as A
from btl.check_evidence import check
from btl.core import qr
from btl.core.encoding import EncodingError, Leaf
from btl.keys import Identities
from btl.log import Rejected
from btl.radar import radar
from btl.seed import STORY_PLOT, seed
from btl.store import make_engine
from btl.world import LAND, World

ids = Identities(os.urandom(32))


def fresh(n=0, days=8, engine=None):
    return seed(World(f"test{n}", engine or make_engine(os.environ.get("TEST_DATABASE_URL", "sqlite://")), ids), days=days, number=n)


@pytest.fixture
def w():
    world = fresh()
    i = world.issue(LAND, STORY_PLOT, ["rev1", "rev2"])
    world.state["story"] = world.log.leaves[i].record_id.hex()
    world.publish()
    world.audit()
    yield world
    world.db.drop()


def test_honest_history_raises_no_alarm():
    for n in range(5):
        x = fresh(n, days=30)
        assert x.audit() == []
        assert [r for r in x.radar() if r["flags"]] == []
        x.db.drop()


@pytest.mark.parametrize("number,name,fn", attacks.TESTS, ids=[t[1] for t in attacks.TESTS])
def test_attack(number, name, fn):
    x = fresh(number, days=6)
    verdict, _ = fn(x)
    x.db.drop()
    assert verdict == ("flagged" if number in (4, 10, 14, 16, 17) else "caught")


def test_offline_copy_rejects_every_single_byte_change(w):
    data = w.payload(A.target(w))
    assert qr.verify(data, w.trust)[0] == "ok"
    for k in range(len(data)):
        bad = bytearray(data)
        bad[k] ^= 1 << (k % 8)
        assert qr.verify(bytes(bad), w.trust)[0] != "ok", k


def test_parsers_survive_garbage(w):
    rng, good = random.Random(1), w.payload(A.target(w))
    for _ in range(3000):
        junk = bytearray(good[:rng.randrange(len(good))]) + rng.randbytes(rng.randrange(60))
        for _ in range(3):
            if junk:
                junk[rng.randrange(len(junk))] = rng.randrange(256)
        assert qr.verify(bytes(junk), w.trust)[0] != "ok"
        try:
            Leaf.decode(bytes(junk))
        except EncodingError:
            pass


def test_edit_shows_original_value_and_portable_evidence(w):
    i = A.edit_area(w)
    f = w.audit()[0]
    assert (f["kind"], f["leaf"]) == ("changed", i)
    assert f["changed"] == [{"field": "area", "logged": "1.25", "now": "1.75"}]
    pack = json.loads(json.dumps(w.evidence(f)))
    assert check(pack)[0]
    pack["original"]["fields"]["area"] = "9.99"
    assert not check(pack)[0]


def test_correction_needs_an_intact_record_then_links(w):
    rid = w.state["story"]
    A.edit_area(w)
    with pytest.raises(Rejected):
        w.correct(rid, {"area": "1.30"})
    w.restore()
    old = A.target(w)
    old_paper = w.payload(old)
    new = w.correct(rid, {"area": "1.30"}, "RE-SURVEY")
    w.publish()
    assert w.audit() == []
    assert w.log.leaves[new].previous == old and w.log.leaves[new].version == 2
    assert qr.verify(old_paper, w.trust)[0] == "ok"      # the old copy is still genuine
    assert [h["fields"]["area"] for h in w.history(rid)] == ["1.25", "1.30"]


def test_quorum(w):
    w.state["up"] = [False, True, True]
    assert w.publish()["trusted"]
    w.state["up"] = [False, False, True]
    before = w.cps[-1]
    w.issue(LAND, {**STORY_PLOT, "survey": "50/1"})
    assert not w.publish()["trusted"]
    assert w.cps[-1] is before
    w.state["up"] = [True, True, True]
    assert w.publish()["trusted"]


def test_erasure_is_not_mistaken_for_tampering(w):
    rid = w.state["story"]
    paper = w.payload(A.target(w))
    w.erase(rid)
    w.publish()
    assert w.audit() == []
    assert not any(r["record_id"] == rid for r in w.db.records())
    assert not any(c["fields"].get("survey") == "45/2" for c in w.db.copies().values())
    assert qr.verify(paper, w.trust)[0] == "ok"


def test_restart_keeps_everything(w):
    A.edit_area(w)
    w.save()
    before = w.view()
    again = World.load(w.id, w.db.engine, ids)
    after = again.view()
    assert before["checkpoint"] == after["checkpoint"] and before["findings"] == after["findings"]
    again.restore()
    A.mass_corrections(again)
    assert any(r["flags"] for r in again.radar())
    assert again.cps[-1]["size"] == again.log.tree.size     # restored witnesses still co-sign


def test_public_log_holds_no_personal_data(w):
    public = b"".join(w.log.entries)
    for r in w.db.records():
        for name in ("owner", "applicant", "holder", "village", "survey", "crop", "subject"):
            v = r["fields"].get(name, "")
            if len(v.encode()) > 6:
                assert v.encode() not in public
