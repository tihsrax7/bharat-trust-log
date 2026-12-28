"""HTTP API, and the server for the built screens."""
import base64
import io
import json
import os
import re
import threading
import time
from collections import OrderedDict, defaultdict
from contextlib import contextmanager
from hashlib import sha256
from pathlib import Path

import segno
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, HTMLResponse
from pydantic import BaseModel, Field
from sqlalchemy import select

from . import attacks, bench
from .core import qr
from .core.encoding import CERTIFICATE, KEY_ADD, KEY_REVOKE, LAND, RTI_APPLICATION, RTI_REPLY, EncodingError, survey_key
from .keys import WITNESSES, Identities, load_seed
from .log import Rejected
from .remote import remote_witnesses
from .seed import STORY_PLOT, TALUKA, VILLAGES, seed
from .store import Store, make_engine, worlds as worlds_table
from .world import World, new_id, trust_json

STATIC = Path(os.environ.get("BTL_STATIC", Path(__file__).resolve().parents[2] / "frontend" / "out"))
IN_MEMORY, STORED = 60, 200
WID = re.compile(r"[A-Za-z0-9]{6,24}")

ids = Identities(load_seed())
engine = make_engine()
loaded: "OrderedDict[str, World]" = OrderedDict()
registry = threading.Lock()
turns: dict[str, threading.Lock] = defaultdict(threading.Lock)
heavy = threading.Lock()

app = FastAPI(title="Bharat Trust Log", description="Synthetic data only. Prototype for Incursion 2027, GW-4.",
              docs_url=None, redoc_url=None)


def security_headers(script_hashes: list[str]) -> dict:
    scripts = " ".join(["'self'", "'wasm-unsafe-eval'", *(f"'sha256-{h}'" for h in script_hashes)])
    return {
        "Content-Security-Policy": f"default-src 'self'; script-src {scripts}; style-src 'self' 'unsafe-inline'; "
                                   "img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self'; "
                                   "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
        "Permissions-Policy": "camera=(self), microphone=(), geolocation=()",
    }


@app.middleware("http")
async def headers(request: Request, call_next):
    if int(request.headers.get("content-length") or 0) > 200_000:
        return Response("Too large", 413)
    response = await call_next(request)
    for k, v in security_headers([]).items():
        response.headers.setdefault(k, v)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


# ------------------------------------------------------------------ sandboxes
def new_world() -> World:
    wid = new_id()
    w = seed(World(wid, engine, ids, remote_witnesses()))
    with registry:
        loaded[wid] = w
        while len(loaded) > IN_MEMORY:
            turns.pop(loaded.popitem(last=False)[0], None)
    with engine.connect() as c:
        old = [r[0] for r in c.execute(select(worlds_table.c.id).order_by(worlds_table.c.used.desc()).offset(STORED))]
    for o in old:
        World(o, engine, ids).db.drop()
    return w


@contextmanager
def world(wid: str):
    if not WID.fullmatch(wid):
        raise HTTPException(404, "No such sandbox")
    db = Store(engine, wid)
    with turns[wid], db.exclusive():
        raw = db.load_state()
        if raw is None:
            loaded.pop(wid, None)
            turns.pop(wid, None)
            raise HTTPException(404, "This sandbox has ended. Start a new one")
        w = loaded.get(wid)
        if w is None or w.saved != raw:      # new here, or changed by another copy of the server
            w = World.load(wid, engine, ids, remote_witnesses())
        with registry:
            loaded[wid] = w
            loaded.move_to_end(wid)
            while len(loaded) > IN_MEMORY:
                turns.pop(loaded.popitem(last=False)[0], None)
        try:
            yield w
        except (Rejected, EncodingError) as e:
            raise HTTPException(409, str(e)) from None
        except ValueError:
            raise HTTPException(400, "That input is not valid") from None
        finally:
            w.save()


def is_hex(s: str, n: int) -> str:
    if not re.fullmatch(rf"[0-9a-f]{{{n}}}", s):
        raise HTTPException(400, "That input is not valid")
    return s


class Issue(BaseModel):
    type: str = Field(pattern="^(land|rti_application|rti_reply|certificate)$")
    fields: dict[str, str] = Field(max_length=10)
    officers: list[str] | None = Field(None, max_length=2)


class Correct(BaseModel):
    record: str
    changes: dict[str, str] = Field(max_length=10)
    reason: str = "CLERICAL"
    officers: list[str] | None = Field(None, max_length=2)


class Record(BaseModel):
    record: str


class Officer(BaseModel):
    officer: str = Field(max_length=8)


class Attack(BaseModel):
    value: str | None = Field(None, max_length=80)


TYPES = {"land": LAND, "rti_application": RTI_APPLICATION, "rti_reply": RTI_REPLY, "certificate": CERTIFICATE}


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/trust")
def trust():
    """The public keys a verifier pins."""
    t = trust_json(ids.trust())
    for w, (_, label) in zip(t["witnesses"], WITNESSES):
        w["label"] = label
    return t


@app.post("/api/worlds")
def create():
    with heavy:
        return new_world().view()


@app.get("/api/w/{wid}")
def view(wid: str):
    with world(wid) as w:
        return w.view()


@app.get("/api/w/{wid}/officers")
def officers(wid: str):
    with world(wid) as w:
        return [{"slug": o.slug, "name": o.name, "role": o.role, "office": o.office, "active": o.key.id in w.log.active}
                for o in ids.officers.values() if o.office != "ADMIN"]


# ------------------------------------------------------------------ departments
def _after_write(w: World, i: int) -> dict:
    now = w.now()
    cp = w.publish()
    w.audit()
    return {"leaf": i, "record": w.log.leaves[i].record_id.hex(), "receipt": w.log.receipt(i, now), "trusted": cp["trusted"], "view": w.view()}


@app.post("/api/w/{wid}/story")
def story(wid: str):
    """Step 1 of the demo: two officers issue the 7/12 for survey 45/2."""
    with world(wid) as w:
        i = w.issue(LAND, STORY_PLOT, ["rev1", "rev2"])
        w.state["story"] = w.log.leaves[i].record_id.hex()
        return _after_write(w, i)


@app.post("/api/w/{wid}/issue")
def issue(wid: str, req: Issue):
    with world(wid) as w:
        return _after_write(w, w.issue(TYPES[req.type], req.fields, req.officers))


@app.post("/api/w/{wid}/correct")
def correct(wid: str, req: Correct):
    is_hex(req.record, 32)
    with world(wid) as w:
        return _after_write(w, w.correct(req.record, req.changes, req.reason, req.officers))


@app.post("/api/w/{wid}/revoke")
def revoke(wid: str, req: Record):
    is_hex(req.record, 32)
    with world(wid) as w:
        return _after_write(w, w.revoke(req.record))


@app.post("/api/w/{wid}/erase")
def erase(wid: str, req: Record):
    is_hex(req.record, 32)
    with world(wid) as w:
        return _after_write(w, w.erase(req.record))


@app.post("/api/w/{wid}/key/{action}")
def officer_key(wid: str, action: str, req: Officer):
    if action not in ("revoke", "add") or req.officer not in ids.officers or ids.officers[req.officer].office == "ADMIN":
        raise HTTPException(400, "Unknown officer or action")
    with world(wid) as w:
        o = ids.officers[req.officer]
        if (o.key.id in w.log.active) == (action == "add"):
            raise Rejected("That key is already in this state")
        return _after_write(w, w.key_event(o, KEY_ADD if action == "add" else KEY_REVOKE))


@app.post("/api/w/{wid}/restore")
def restore(wid: str):
    with world(wid) as w:
        return {"restored": w.restore(), "view": w.view()}


@app.post("/api/w/{wid}/witness/{n}")
def toggle(wid: str, n: int):
    with world(wid) as w:
        if n not in (0, 1, 2):
            raise HTTPException(404, "No such witness")
        w.state["up"][n] = not w.state["up"][n]
        if w.state["up"][n] and w.pending:
            w.publish()
        return w.view()


@app.post("/api/w/{wid}/attack/{name}")
def attack(wid: str, name: str, req: Attack | None = None):
    if name not in attacks.LIVE:
        raise HTTPException(404, "No such attack")
    with world(wid) as w:
        fn = attacks.LIVE[name]
        value = req.value if req else None
        if name == "edit-area" and value:
            from .core.encoding import area_value
            fn(w, area_value(value))
        elif name == "edit-owner" and value:
            fn(w, value)
        else:
            fn(w)
        return w.view()


# ------------------------------------------------------------------ citizens, registrar, auditor
def svg(data: bytes, scale=4, error="l") -> str:
    out = io.BytesIO()
    code = segno.make(data, error=error, mode="byte", boost_error=False, micro=False)
    code.save(out, kind="svg", scale=scale, border=4, dark="#101820", light="#ffffff", xmldecl=False, svgns=True, omitsize=True)
    return out.getvalue().decode()


def short_code(leaf_hash: str) -> str:
    return f"BTL-{leaf_hash[:4]}-{leaf_hash[4:8]}".upper()


@app.get("/api/w/{wid}/copy/{leaf}")
def printed_copy(wid: str, leaf: int):
    with world(wid) as w:
        data = w.payload(leaf)
        p = qr.decode(data)
        return {"leaf": w.public_leaf(leaf), "fields": p.fields, "code": short_code(w.log.tree.levels[0][leaf].hex()),
                "size": p.size, "bytes": len(data), "svg": svg(data, error="m"), "payload": base64.b64encode(data).decode()}


def newest(w: World, record: str) -> dict:
    p = w.latest_proof(record)
    if p["value"] and p["key"]:
        p["leaf"] = w.log.entries[int.from_bytes(bytes.fromhex(p["value"])[:8], "big")].hex()
    return p


@app.get("/api/w/{wid}/latest/{record}")
def latest_version(wid: str, record: str):
    """Newest version of a record, with a proof. The phone checks it, so it need not trust us."""
    is_hex(record, 32)
    with world(wid) as w:
        return newest(w, record)


@app.get("/api/w/{wid}/registrar")
def registrar(wid: str, survey: str, village: str = VILLAGES[0]):
    if len(survey) > 40 or len(village) > 60:
        raise HTTPException(400, "That input is too long")
    with world(wid) as w:
        key = survey_key(survey)
        rows = [r for r in w.db.records() if r["rtype"] == LAND] + \
               [{**c, "record_id": w.log.leaves[i].record_id.hex()} for i, c in w.db.copies().items() if w.log.leaves[i].rtype == LAND]
        hit = next((r for r in rows if r["fields"]["survey"] == key and r["fields"]["village"] == village and r["fields"]["taluka"] == TALUKA), None)
        if not hit:
            raise HTTPException(404, f"No record for survey {key} in {village}")
        return {"survey": key, "village": village, "record": hit["record_id"], "history": w.history(hit["record_id"]),
                "latest": newest(w, hit["record_id"])}


@app.get("/api/w/{wid}/records")
def department_records(wid: str, limit: int = 60):
    """The department's own database rows, newest first. Synthetic people only."""
    with world(wid) as w:
        rows = w.db.records()[::-1][:max(1, min(limit, 300))]
        return [{"row": r["row"], "leaf": r["leaf_index"], "record": r["record_id"], "version": r["version"], "type": r["rtype"],
                 "date": r["issue_date"], "fields": r["fields"]} for r in rows]


@app.get("/api/w/{wid}/radar")
def radar(wid: str):
    with world(wid) as w:
        return w.radar()


@app.get("/api/w/{wid}/evidence/{leaf}")
def evidence(wid: str, leaf: int):
    with world(wid) as w:
        f = next((f for f in w.audit() if f["leaf"] == leaf), None)
        if not f:
            raise HTTPException(404, "There is nothing to report for this entry")
        body = json.dumps(w.evidence(f), ensure_ascii=False, indent=2)
        return Response(body, media_type="application/json",
                        headers={"Content-Disposition": f'attachment; filename="evidence-entry-{leaf}.json"'})


@app.get("/api/w/{wid}/fork")
def fork(wid: str):
    """The two conflicting checkpoints, as codes for two phones to compare."""
    with world(wid) as w:
        if not w.state["fork"]:
            raise HTTPException(404, "No second history has been signed")
        false = w.parse(w.state["fork"])
        true = next((w.parse(c["note"]) for c in w.cps[::-1] if c["size"] == false.checkpoint.size), None)
        return {k: {"root": s.checkpoint.root.hex(), "size": s.checkpoint.size, "cosigned": len(s.cosignatures),
                    "svg": svg(qr.encode_checkpoint(s)), "payload": base64.b64encode(qr.encode_checkpoint(s)).decode()}
                for k, s in (("shown_to_all", true), ("shown_to_one", false)) if s}


# ------------------------------------------------------------------ the public log, for anyone's own tools
@app.get("/api/w/{wid}/log/checkpoint")
def log_checkpoint(wid: str):
    with world(wid) as w:
        return Response(w.cps[-1]["note"], media_type="text/plain; charset=utf-8")


@app.get("/api/w/{wid}/log/entries")
def log_entries(wid: str, start: int = 0, end: int = 1000):
    with world(wid) as w:
        return {"start": max(start, 0), "entries": [e.hex() for e in w.log.entries[max(start, 0):end][:1000]]}


@app.get("/api/w/{wid}/log/inclusion")
def log_inclusion(wid: str, index: int, size: int):
    with world(wid) as w:
        return {"path": [h.hex() for h in w.log.tree.inclusion_proof(index, size)]}


@app.get("/api/w/{wid}/log/consistency")
def log_consistency(wid: str, old: int, new: int):
    with world(wid) as w:
        return {"path": [h.hex() for h in w.log.tree.consistency_proof(old, new)]}


# ------------------------------------------------------------------ tests anyone can run
_last: dict = {}


def _cached(name: str, seconds: int, fn):
    with heavy:
        if name not in _last or time.time() - _last[name][0] > seconds:
            _last[name] = (time.time(), fn())
        return _last[name][1]


@app.post("/api/attack-tests")
def attack_tests():
    def run():
        t = time.time()
        rows = attacks.run_all(lambda n: seed(World(f"test{n}", make_engine("sqlite://"), ids), days=6, per_day=8, number=n))
        return {"tests": rows, "seconds": round(time.time() - t, 2)}
    return _cached("tests", 5, run)


@app.post("/api/benchmark")
def benchmark():
    return _cached("bench", 5, bench.tree_bench)


@app.get("/api/results")
def results():
    path = Path(__file__).resolve().parents[2] / "results" / "benchmark.json"
    return json.loads(path.read_text()) if path.exists() else {}


# ------------------------------------------------------------------ screens
_INLINE = re.compile(rb"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", re.S)
_pages: dict[Path, tuple[bytes, dict]] = {}


def page(path: Path) -> HTMLResponse:
    """Serves a built page and allows exactly the inline scripts it was built with."""
    if path not in _pages:
        html = path.read_bytes()
        hashes = sorted({base64.b64encode(sha256(s).digest()).decode() for s in _INLINE.findall(html)})
        _pages[path] = (html, security_headers(hashes))
    html, head = _pages[path]
    return HTMLResponse(html, headers={**head, "Cache-Control": "no-cache"})


@app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
def screens(path: str):
    if path.startswith("api/"):
        raise HTTPException(404, "Not found")
    root = STATIC.resolve()
    target = (root / path).resolve()
    if not target.is_relative_to(root):
        raise HTTPException(404, "Not found")
    for candidate in (target, target / "index.html", root / f"{path}.html"):
        if candidate.is_file():
            if candidate.suffix == ".html":
                return page(candidate)
            immutable = path.startswith("_next/static/")
            return FileResponse(candidate, headers={"Cache-Control": "public, max-age=31536000, immutable" if immutable else "no-cache"})
    missing = root / "404.html"
    if missing.is_file():
        r = page(missing)
        r.status_code = 404
        return r
    raise HTTPException(404, "The screens are not built yet. See the README")
