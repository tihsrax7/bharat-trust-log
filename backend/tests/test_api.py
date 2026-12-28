import re

from fastapi.testclient import TestClient

from btl.api import app

c = TestClient(app)


def start():
    return c.post("/api/worlds").json()["id"]


def test_ppt_demo_from_start_to_finish():
    w = start()
    r = c.post(f"/api/w/{w}/story").json()
    assert r["trusted"] and r["receipt"]["signature"]
    v = c.post(f"/api/w/{w}/attack/edit-area").json()
    f = v["findings"][0]
    assert f["changed"][0] == {"field": "area", "logged": "1.25", "now": "1.75"}
    assert v["observed_root"] != v["checkpoint"]["root"]
    e = c.get(f"/api/w/{w}/evidence/{f['leaf']}")
    assert e.status_code == 200 and "attachment" in e.headers["content-disposition"]
    assert c.post(f"/api/w/{w}/restore").json()["restored"] == 1
    r = c.post(f"/api/w/{w}/correct", json={"record": v["story"]["record"], "changes": {"area": "1.30"}}).json()
    assert r["view"]["findings"] == []
    g = c.get(f"/api/w/{w}/registrar", params={"survey": "४५/२"}).json()
    assert [h["version"] for h in g["history"]] == [1, 2]


def test_rti_reply_from_a_second_department():
    w = start()
    r = c.post(f"/api/w/{w}/issue", json={"type": "rti_reply", "fields": {
        "reference": "RPL/2026/9001", "application": "RTI/2026/9000", "applicant": "मीना काळे", "reply": "माहिती"}}).json()
    copy = c.get(f"/api/w/{w}/copy/{r['leaf']}").json()
    assert copy["leaf"]["office"] == "RTI-SHIVPUR" and copy["bytes"] < 1200


def test_sandboxes_are_separate():
    a, b = start(), start()
    c.post(f"/api/w/{a}/attack/delete")
    assert c.get(f"/api/w/{a}").json()["findings"] and not c.get(f"/api/w/{b}").json()["findings"]


def test_bad_input_never_crashes():
    w = start()
    assert c.get("/api/w/nope!").status_code == 404
    assert c.get("/api/w/abcdefgh").status_code == 404
    assert c.get(f"/api/w/{w}/latest/zz").status_code == 400
    assert c.get(f"/api/w/{w}/copy/99999").status_code == 409
    assert c.get(f"/api/w/{w}/registrar", params={"survey": "<script>"}).status_code == 409
    assert c.get(f"/api/w/{w}/log/inclusion", params={"index": -1, "size": 5}).status_code == 400
    assert c.post(f"/api/w/{w}/attack/drop-table").status_code == 404
    assert c.post(f"/api/w/{w}/correct", json={"record": "0" * 32, "changes": {}}).status_code == 409
    assert c.get("/%2e%2e/%2e%2e/etc/passwd").status_code == 404
    assert c.post("/api/worlds", content=b"x" * 300_000).status_code == 413


def test_security_policy_has_no_unsafe_scripts():
    csp = c.get("/api/trust").headers["content-security-policy"]
    scripts = re.search(r"script-src ([^;]+)", csp).group(1)
    assert "unsafe-inline" not in scripts and "unsafe-eval'" not in scripts.replace("'wasm-unsafe-eval'", "")


def test_two_copies_of_the_server_stay_in_step():
    """Hosts like Vercel run several copies. Each must notice what another one wrote."""
    from btl import api
    w = start()
    ours = api.loaded.pop(w)
    c.post(f"/api/w/{w}/story")                     # handled by "another copy", loaded from the database
    assert api.loaded[w] is not ours
    size = c.get(f"/api/w/{w}").json()["size"]
    api.loaded[w] = ours                            # our copy is now out of date
    v = c.get(f"/api/w/{w}").json()
    assert v["size"] == size and v["story"]
    assert c.post(f"/api/w/{w}/correct", json={"record": v["story"]["record"], "changes": {"area": "1.30"}}).status_code == 200


def test_reading_does_not_write():
    from btl import api
    w = start()
    c.get(f"/api/w/{w}")
    saved = api.loaded[w].saved
    c.get(f"/api/w/{w}")
    assert api.loaded[w].saved == saved
