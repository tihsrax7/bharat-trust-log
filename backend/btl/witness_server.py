"""One witness as a separate process with its own key and its own storage.

    BTL_WITNESS=0 uvicorn btl.witness_server:app --port 9101

Point the main server at the running witnesses with
    BTL_WITNESS_URLS=http://127.0.0.1:9101,http://127.0.0.1:9102,http://127.0.0.1:9103
"""
import base64
import json
import os
import threading
from hashlib import sha256
from pathlib import Path

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from .keys import Identities, load_seed
from .witness import Refusal, Witness

ids = Identities(load_seed())
key = ids.witness_keys[int(os.environ.get("BTL_WITNESS", "0"))]
witness = Witness(key, ids.trust())
folder = Path(os.environ.get("BTL_WITNESS_DIR", f"data/{key.name.split('.')[0]}"))
folder.mkdir(parents=True, exist_ok=True)
lock = threading.Lock()
for f in folder.glob("*.jsonl"):
    rows = [json.loads(line) for line in f.read_text().splitlines()]
    entries = [base64.b64decode(e) for r in rows for e in r["entries"]]
    witness.restore(rows[0]["origin"], entries, rows[-1]["note"])

app = FastAPI(title=f"Witness {key.name}")


class AddCheckpoint(BaseModel):
    note: str = Field(max_length=4000)
    old_size: int = Field(ge=0)
    proof: list[str] = Field(max_length=64)
    entries: list[str] = Field(max_length=5000)


@app.get("/size")
def size(origin: str):
    return {"size": witness.size(origin)}


@app.post("/add-checkpoint")
def add_checkpoint(req: AddCheckpoint):
    with lock:
        try:
            entries = [base64.b64decode(e, validate=True) for e in req.entries]
            kid, t, sig = witness.add_checkpoint(
                req.note, req.old_size, [base64.b64decode(p, validate=True) for p in req.proof], entries)
        except Refusal as e:
            if e.evidence:
                with open(folder / "evidence.log", "a") as out:
                    out.write(json.dumps({"reason": e.reason, **e.evidence}) + "\n")
            raise HTTPException(409, {"reason": e.reason, "evidence": e.evidence}) from None
        except ValueError:
            raise HTTPException(400, "Bad base64") from None
        origin = req.note.split("\n", 1)[0]
        with open(folder / f"{sha256(origin.encode()).hexdigest()[:32]}.jsonl", "a") as out:
            out.write(json.dumps({"origin": origin, "note": req.note, "entries": req.entries}) + "\n")
    return {"key_id": kid.hex(), "time": t, "signature": base64.b64encode(sig).decode()}
