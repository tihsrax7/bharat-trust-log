"""One complete sandbox: departments, their database, the log, three witnesses, monitors.

Every visitor gets their own, so one judge's attack never breaks another judge's demo.
"""
import json
import os
import secrets
import threading
import time

from .core import latest, qr
from .core.encoding import (CERTIFICATE, CORRECTION, ERASED, FIELDS, KEY_ADD, KEY_EVENT, KEY_REVOKE, LAND, NO_PREVIOUS,
                            ORIGINAL, REVOKED, RTI_APPLICATION, RTI_REPLY, TYPE_NAMES, ACTION_NAMES, Leaf,
                            commitment, normalise)
from .core.notes import SignedCheckpoint
from .keys import CERTS, ORIGIN_PREFIX, REVENUE, RTI, WITNESSES, Identities, Officer
from .log import PublicLog, Rejected
from .monitor import IST, audit, public_monitor, window_of
from .radar import radar
from .store import Store
from .witness import Witness

OFFICE_OF = {LAND: REVENUE, RTI_APPLICATION: RTI, RTI_REPLY: RTI, CERTIFICATE: CERTS}
MAX_ENTRIES = 900
REASONS = ("CLERICAL", "RE-SURVEY", "COURT-ORDER", "OTHER")


class World:
    def __init__(self, wid: str, engine, ids: Identities, remote_witnesses=None):
        self.id, self.ids = wid, ids
        self.db = Store(engine, wid)
        self.lock = threading.RLock()
        self.trust = ids.trust()
        self.offset = 0           # demo clock, only moved while seeding or by the "silent log" attack
        self._fixed = None
        self.log = PublicLog(ids, ORIGIN_PREFIX + wid)
        self.remote = bool(remote_witnesses)
        self.witnesses = remote_witnesses or [Witness(k, self.trust, self.now) for k in ids.witness_keys]
        self.state = {"up": [True, True, True], "alerts": [], "refusals": [], "attempts": [], "found": {}, "story": None,
                      "fork": None, "watch": None}
        self.cps: list[dict] = []            # trusted checkpoints only, oldest first
        self.pending = None                  # last checkpoint that did not get enough witnesses
        self.batch = None                    # set while seeding, to write in bulk
        self.saved, self.saved_at = "", 0    # the state as last written to the database

    # ------------------------------------------------------------------ time and life cycle
    def now(self) -> int:
        return self._fixed if self._fixed is not None else int(time.time()) + self.offset

    def today(self) -> str:
        from datetime import datetime
        return datetime.fromtimestamp(self.now(), IST).date().isoformat()

    @classmethod
    def load(cls, wid, engine, ids, remote_witnesses=None):
        w = cls(wid, engine, ids, remote_witnesses)
        raw = w.db.load_state()
        if raw is None:
            return None
        w.state.update(json.loads(raw))
        w.saved, w.saved_at = raw, int(time.time())
        w.log.restore(w.db.leaves())
        rows = w.db.checkpoints()
        w.cps = [c for c in rows if c["trusted"]]
        if rows and not rows[-1]["trusted"]:
            w.pending = rows[-1]
        if not w.remote:
            for wit in w.witnesses:
                seen = [c for c in rows if any(k == wit.key.id for k, _, _ in w.parse(c["note"]).cosignatures)]
                if seen:
                    wit.restore(w.log.origin, w.log.entries[:seen[-1]["size"]], seen[-1]["note"])
        return w

    def save(self):
        """Writes the state if anything changed. It includes the log's size and newest checkpoint, so
        another copy of the server can tell from this one value that its own copy is out of date."""
        if self.batch is not None:
            return
        self.state["log"] = [self.log.tree.size, len(self.cps), self.cps[-1]["time"] if self.cps else 0,
                             self.pending["time"] if self.pending else 0]
        raw, now = json.dumps(self.state, ensure_ascii=False, sort_keys=True), int(time.time())
        if raw != self.saved or now - self.saved_at > 600:
            self.db.save_state(raw, now)
            self.saved, self.saved_at = raw, now

    def close(self):
        if not self.remote:
            for w in self.witnesses:
                w.forget(self.log.origin)

    def parse(self, note: str) -> SignedCheckpoint:
        return SignedCheckpoint.from_note(note, self.trust)

    # ------------------------------------------------------------------ writing records
    def sign(self, leaf: Leaf, officers) -> Leaf:
        m = leaf.signed_message()
        return leaf.with_signatures(*(o.key.sign(m) for o in officers))

    def _write(self, leaf: Leaf, fields: dict | None, salt: bytes) -> int:
        if self.log.tree.size >= MAX_ENTRIES:
            raise Rejected("This sandbox is full. Start a new one")
        i = self.log.append(leaf)
        row = None if fields is None else {
            "leaf_index": i, "record_id": leaf.record_id.hex(), "version": leaf.version, "rtype": leaf.rtype,
            "issue_date": leaf.issue_date, "fields": fields, "salt": salt.hex()}
        if self.batch is not None:
            self.batch["leaves"].append(leaf.encode())
            if row:
                self.batch["records"].append(row)
        else:
            self.db.add_leaves(i, [leaf.encode()])
            if row:
                self.db.add_records([row])
        return i

    def officers_for(self, office: str, slugs=None) -> tuple[Officer, Officer]:
        if slugs:
            try:
                chosen = [self.ids.officers[s] for s in slugs]
            except KeyError:
                raise Rejected("Unknown officer") from None
            if len(chosen) != 2:
                raise Rejected("Two different officers must sign")
            return tuple(chosen)
        active = [o for o in self.ids.officers.values() if o.office == office and o.key.id in self.log.active]
        if len(active) < 2:
            raise Rejected("This office has fewer than two active officers")
        return tuple(active[:2])

    def find_plot(self, taluka: str, village: str, survey: str):
        """Newest row for a plot, looked up inside the department's private database."""
        best = None
        rows = self.batch["records"] if self.batch is not None else self.db.records()
        for r in rows:
            f = r["fields"]
            if r["rtype"] == LAND and (f["taluka"], f["village"], f["survey"]) == (taluka, village, survey):
                best = r
        return best

    def issue(self, rtype: int, fields: dict, slugs=None, issue_date: str | None = None, checked=True) -> int:
        fields = normalise(rtype, fields)
        office = OFFICE_OF[rtype]
        officers = self.officers_for(office, slugs)
        if rtype == LAND and checked:
            old = self.find_plot(fields["taluka"], fields["village"], fields["survey"])
            if old:
                self._attempt("duplicate", f"Second history for survey {fields['survey']} refused")
                self._alert(fields, "attempt")
                raise Rejected(f"Survey {fields['survey']} already has a record. Changing it needs a linked correction")
        salt = os.urandom(32)
        leaf = Leaf(rtype, ORIGINAL, os.urandom(16), 1, NO_PREVIOUS, office, issue_date or self.today(),
                    commitment(salt, rtype, fields), "", tuple(o.key.id for o in officers))
        i = self._write(self.sign(leaf, officers), fields, salt)
        self._alert(fields, "new")
        return i

    def _follow(self, record_id: str, action: int, fields: dict | None, reason: str, slugs) -> int:
        head = self.log.heads.get(bytes.fromhex(record_id))
        if head is None:
            raise Rejected("No such record in the log")
        old = self.log.leaves[head]
        officers = self.officers_for(old.office, slugs)
        if fields is None:   # revoked or erased: nothing private to keep
            salt, com = b"\0" * 32, bytes(32)
        else:
            fields = normalise(old.rtype, fields)
            salt = os.urandom(32)
            com = commitment(salt, old.rtype, fields)
        leaf = Leaf(old.rtype, action, old.record_id, old.version + 1, head, old.office, self.today(), com, reason,
                    tuple(o.key.id for o in officers))
        try:
            i = self._write(self.sign(leaf, officers), fields, salt)
        except Rejected as e:
            self._attempt("correction", str(e), head)
            raise
        return i

    def correct(self, record_id: str, changes: dict, reason="CLERICAL", slugs=None) -> int:
        if reason not in REASONS:
            raise Rejected("Unknown reason code")
        head = self.log.heads.get(bytes.fromhex(record_id))
        base = self.trusted_fields(head) if head is not None else None
        if base is None:
            raise Rejected("The current version of this record is missing or altered. Restore it first")
        if any(k not in base for k in changes):
            raise Rejected("Unknown field")
        fields = {**base, **changes}
        if normalise(self.log.leaves[head].rtype, fields) == base:
            raise Rejected("Nothing changed")
        i = self._follow(record_id, CORRECTION, fields, reason, slugs)
        self._alert(normalise(self.log.leaves[head].rtype, fields), "correction")
        return i

    def revoke(self, record_id: str, slugs=None) -> int:
        fields = self.trusted_fields(self.log.heads.get(bytes.fromhex(record_id), -1))
        head = self.log.heads.get(bytes.fromhex(record_id))
        # A revocation keeps the last field values, so the printed proof still explains itself.
        if fields is None:
            raise Rejected("The current version of this record is missing or altered. Restore it first")
        i = self._follow(record_id, REVOKED, fields, "REVOKED", slugs)
        self._alert(fields, "revoked")
        return i

    def erase(self, record_id: str, slugs=None) -> int:
        """Court-ordered removal: the private data and its salts go, the log stays valid."""
        i = self._follow(record_id, ERASED, None, "COURT-ORDER", slugs)
        rid = bytes.fromhex(record_id)
        for j, lf in enumerate(self.log.leaves):
            if lf.record_id == rid:
                self.db.delete_record(j)
                self.db.delete_copy(j)
        return i

    def key_event(self, officer: Officer, action: int) -> int:
        note = f"{officer.office}:{officer.key.public.hex()}"
        leaf = Leaf(KEY_EVENT, action, officer.key.id + bytes(12), 1, NO_PREVIOUS, "ADMIN", self.today(),
                    commitment(bytes(32), KEY_EVENT, {"officer": officer.slug, "role": officer.role}), note,
                    tuple(a.key.id for a in self.ids.admins))
        return self._write(self.sign(leaf, self.ids.admins), None, b"")

    def trusted_fields(self, index: int | None) -> dict | None:
        """The record's fields, only if the department's row still matches the log."""
        if index is None or index < 0:
            return None
        for r in self.db.records():
            if r["leaf_index"] == index:
                ok = commitment(bytes.fromhex(r["salt"]), r["rtype"], r["fields"]) == self.log.leaves[index].commitment
                return r["fields"] if ok else None
        return None

    def restore(self) -> int:
        """Puts tampered or deleted rows back from the auditor's verified copies."""
        with self.lock:
            findings = self.audit()
            copies, n = self.db.copies(), 0
            for f in findings:
                if f["kind"] == "unlogged":
                    self.db.delete_row(f["row"])
                    n += 1
                elif f["kind"] in ("changed", "missing") and f["leaf"] in copies:
                    i, lf = f["leaf"], self.log.leaves[f["leaf"]]
                    c = copies[i]
                    self.db.delete_record(i)
                    self.db.add_records([{"leaf_index": i, "record_id": lf.record_id.hex(), "version": lf.version,
                                          "rtype": lf.rtype, "issue_date": c["issue_date"], "fields": c["fields"],
                                          "salt": c["salt"]}])
                    n += 1
            self.audit()
            return n

    # ------------------------------------------------------------------ publishing
    def publish(self) -> dict:
        up = [w for w, on in zip(self.witnesses, self.state["up"]) if on]
        sc, refusals = self.log.publish(up)
        good = self.trust.valid_cosigners(sc)
        trusted = len(good) >= self.trust.quorum
        row = {"size": sc.checkpoint.size, "time": max(good.values()) if good else self.now(), "trusted": trusted,
               "note": sc.to_note(self.trust)}
        if trusted:
            self.cps.append(row)
            self.pending = None
        else:
            self.pending = row
        for r in refusals:
            self._refusal(r)
        if self.batch is not None:
            self.batch["checkpoints"].append(row)
        else:
            self.db.add_checkpoints([row])
        return row

    def _refusal(self, r: dict):
        self.state["refusals"] = ([{**r, "time": self.now()}] + self.state["refusals"])[:12]

    def _attempt(self, kind: str, text: str, leaf: int | None = None):
        self.state["attempts"] = ([{"kind": kind, "text": text, "leaf": leaf, "time": self.now()}] + self.state["attempts"])[:20]

    def _alert(self, fields: dict, kind: str):
        """Simulated SMS to an owner who opted in. Never carries a link or asks for an OTP."""
        watch = self.state["watch"]
        if watch and "survey" in fields and [fields["taluka"], fields["village"], fields["survey"]] == watch["plot"]:
            self.state["alerts"] = ([{"kind": kind, "survey": fields["survey"], "time": self.now(), "to": watch["to"]}]
                                    + self.state["alerts"])[:20]

    # ------------------------------------------------------------------ reading
    def rows(self):
        return self.db.records()

    def audit(self) -> list[dict]:
        findings, fresh = audit(self.log, self.db.records(), self.db.copies(), self.cps)
        self.db.add_copies(fresh)
        found, now = {}, self.now()
        for f in findings:
            key = f"{f['kind']}:{f['leaf'] if f['leaf'] is not None else 'row' + str(f.get('row'))}"
            f["detected_at"] = found[key] = self.state["found"].get(key, now)
        if found != self.state["found"]:
            self.state["found"] = found
            self.save()
        return findings

    def proof_checkpoint(self, index: int) -> dict | None:
        """The newest trusted checkpoint that covers this entry."""
        return self.cps[-1] if self.cps and self.cps[-1]["size"] > index else None

    def payload(self, index: int) -> bytes:
        """The bytes inside the QR code on a printed copy."""
        if not 0 <= index < self.log.tree.size or self.log.leaves[index].rtype == KEY_EVENT:
            raise Rejected("No such record")
        cp = self.proof_checkpoint(index)
        if not cp:
            raise Rejected("Two witnesses have not co-signed this record yet")
        copies = self.db.copies()
        if index in copies:
            fields, salt = copies[index]["fields"], bytes.fromhex(copies[index]["salt"])
        else:
            fields = self.trusted_fields(index)
            if fields is None:
                raise Rejected("The private record is gone, so a copy cannot be printed")
            salt = bytes.fromhex(next(r["salt"] for r in self.db.records() if r["leaf_index"] == index))
        sc = self.parse(cp["note"])
        c = sc.checkpoint
        return qr.encode(qr.Payload(c.origin, self.log.leaves[index], salt, fields, index, c.size,
                                    self.log.tree.inclusion_proof(index, c.size), c.map_root, sc.log_signature,
                                    sc.cosignatures[:self.trust.quorum]))

    def history(self, record_id: str) -> list[dict]:
        rid = bytes.fromhex(record_id)
        rows = {r["leaf_index"]: r for r in self.db.records()}
        copies = self.db.copies()
        out = []
        for i, lf in enumerate(self.log.leaves):
            if lf.record_id == rid and lf.rtype != KEY_EVENT:
                row, cp = rows.get(i), copies.get(i)
                before, after = window_of(i, self.cps)
                out.append({**self.public_leaf(i), "fields": cp["fields"] if cp else (row["fields"] if row else None),
                            "database": row["fields"] if row else None,
                            "matches": bool(row) and commitment(bytes.fromhex(row["salt"]), row["rtype"], row["fields"]) == lf.commitment
                            and row["issue_date"] == lf.issue_date,
                            "logged_after": before, "logged_before": after})
        return out

    def latest_proof(self, record_id: str) -> dict:
        """Signed answer to "which version is newest?", checkable by the phone itself."""
        if not self.cps:
            raise Rejected("No checkpoint has been co-signed yet")
        cp = self.cps[-1]
        p = self.log.map_at(cp["size"]).prove(latest.map_key(bytes.fromhex(record_id)))
        return {"note": cp["note"], "siblings": [s.hex() for s in p["siblings"]],
                "key": p["key"].hex() if p["key"] else None, "value": p["value"].hex() if p["value"] else None}

    def evidence(self, finding: dict) -> dict:
        """A file anyone can check without this server: see btl/check_evidence.py."""
        i = finding["leaf"]
        cp = self.proof_checkpoint(i) if i is not None else None
        out = {"format": "btl-evidence/v1", "finding": finding, "made_at": self.now(),
               "synthetic": True, "trust": trust_json(self.trust)}
        if cp:
            size = cp["size"]
            out |= {"leaf": self.log.entries[i].hex(), "leaf_index": i, "tree_size": size,
                    "inclusion_path": [h.hex() for h in self.log.tree.inclusion_proof(i, size)], "checkpoint": cp["note"]}
            c = self.db.copies().get(i)
            if c:
                out["original"] = {"fields": c["fields"], "salt": c["salt"]}
        return out

    def public_leaf(self, i: int) -> dict:
        lf = self.log.leaves[i]
        return {"i": i, "type": TYPE_NAMES[lf.rtype], "action": ACTION_NAMES[lf.action], "version": lf.version,
                "previous": None if lf.previous == NO_PREVIOUS else lf.previous, "office": lf.office,
                "date": lf.issue_date, "record": lf.record_id.hex(), "hash": self.log.tree.levels[0][i].hex(),
                "fingerprint": lf.commitment.hex(), "note": lf.note if lf.rtype != KEY_EVENT else lf.note.split(":")[0],
                "signers": [s.hex() for s in lf.signers]}

    def view(self) -> dict:
        """Everything the demo screen shows. Entries hold public metadata only."""
        with self.lock:
            findings = self.audit()
            bad = {f["leaf"]: f["kind"] for f in reversed(findings) if f["leaf"] is not None}
            entries = []
            for i in range(self.log.tree.size):
                lf = self.log.leaves[i]
                head = lf.rtype == KEY_EVENT or self.log.heads.get(lf.record_id) == i
                entries.append([i, lf.rtype, lf.action, lf.version, 1 if head else 0, bad.get(i, "")])
            cp = self.cps[-1] if self.cps else None
            sc = self.parse(cp["note"]) if cp else None
            pend = self.pending
            story = None
            if self.state["story"]:
                story = {"record": self.state["story"], "history": self.history(self.state["story"])}
            signed = {k.hex(): t for k, t, _ in sc.cosignatures} if sc else {}
            pend_signed = {k.hex() for k, _, _ in self.parse(pend["note"]).cosignatures} if pend else set()
            return {
                "id": self.id, "now": self.now(), "size": self.log.tree.size, "entries": entries,
                "checkpoint": cp and {"size": cp["size"], "time": cp["time"], "root": sc.checkpoint.root.hex(),
                                      "map_root": sc.checkpoint.map_root.hex(), "note": cp["note"]},
                "pending": pend and {"size": pend["size"], "time": pend["time"], "signed": len(pend_signed)},
                "observed_root": self.observed_root(findings),
                "witnesses": [{"id": w.key.id.hex(), "name": label, "key_name": w.key.name, "up": on,
                               "signed": signed.get(w.key.id.hex()), "signed_pending": w.key.id.hex() in pend_signed}
                              for w, (_, label), on in zip(self.witnesses, WITNESSES, self.state["up"])],
                "quorum": self.trust.quorum, "findings": findings, "story": story,
                "refusals": self.state["refusals"], "attempts": self.state["attempts"], "alerts": self.state["alerts"],
                "monitor": public_monitor(self.log, self.cps, self.parse, self.now()),
                "fork": self.state["fork"] is not None, "watch": self.state["watch"],
            }

    def observed_root(self, findings) -> str | None:
        """The root you get if you rebuild the tree from the department's database as it is now."""
        from .core.merkle import MerkleTree, leaf_hash
        size = self.cps[-1]["size"] if self.cps else 0
        bad = {f["leaf"] for f in findings if f["kind"] in ("changed", "missing")}
        if not size:
            return None
        if not bad:
            return self.log.tree.root(size).hex()
        rows = {r["leaf_index"]: r for r in self.db.records()}
        t = MerkleTree()
        for i in range(size):
            if i not in bad:
                t.append_hash(self.log.tree.levels[0][i])
            elif i in rows:
                body = self.log.entries[i] + repr(sorted(rows[i]["fields"].items())).encode() + rows[i]["issue_date"].encode()
                try:
                    from dataclasses import replace
                    lf = replace(self.log.leaves[i], issue_date=rows[i]["issue_date"], commitment=commitment(
                        bytes.fromhex(rows[i]["salt"]), rows[i]["rtype"], rows[i]["fields"]))
                    body = lf.encode()
                except (ValueError, KeyError):
                    pass
                t.append_hash(leaf_hash(body))
        return t.root().hex()

    def radar(self) -> list[dict]:
        out = radar(self.log.leaves, self.cps)
        for r in out:
            o = self.ids.by_id.get(bytes.fromhex(r["officer"]))
            r["name"], r["role"] = (o.name, o.role) if o else ("Unknown", "")
            r["active"] = bytes.fromhex(r["officer"]) in self.log.active
        return out


def trust_json(t) -> dict:
    return {"log_name": t.log_name, "log_public": t.log_public.hex(), "quorum": t.quorum, "origin_prefix": ORIGIN_PREFIX,
            "witnesses": [{"id": k.hex(), "name": n, "public": p.hex()} for k, (n, p) in t.witnesses.items()]}


def new_id() -> str:
    return secrets.token_urlsafe(8).replace("-", "a").replace("_", "b")
