"""Storage. SQLite by default, Postgres when DATABASE_URL is set.

`records` is the department's own private database: the thing an insider can edit.
`leaves` and `checkpoints` are the public log. `auditor` is the auditor's own copy.
"""
import json
import os
from contextlib import contextmanager
from pathlib import Path

from sqlalchemy import (Boolean, Column, Integer, LargeBinary, MetaData, String, Table, Text, BigInteger,
                        create_engine, delete, event, insert, select, text, update)
from sqlalchemy.pool import StaticPool

meta = MetaData()
worlds = Table("worlds", meta, Column("id", String(32), primary_key=True),
               Column("used", BigInteger, nullable=False), Column("state", Text, nullable=False))
records = Table("records", meta, Column("row", Integer, primary_key=True, autoincrement=True),
                Column("world", String(32), index=True, nullable=False), Column("leaf_index", Integer),
                Column("record_id", String(32), nullable=False), Column("version", Integer, nullable=False),
                Column("rtype", Integer, nullable=False), Column("issue_date", String(10), nullable=False),
                Column("fields", Text, nullable=False), Column("salt", String(64), nullable=False))
leaves = Table("leaves", meta, Column("world", String(32), primary_key=True),
               Column("idx", Integer, primary_key=True, autoincrement=False), Column("data", LargeBinary, nullable=False))
checkpoints = Table("checkpoints", meta, Column("seq", Integer, primary_key=True, autoincrement=True),
                    Column("world", String(32), index=True, nullable=False), Column("size", Integer, nullable=False),
                    Column("time", BigInteger, nullable=False), Column("trusted", Boolean, nullable=False),
                    Column("note", Text, nullable=False))
auditor = Table("auditor", meta, Column("world", String(32), primary_key=True),
                Column("leaf_index", Integer, primary_key=True, autoincrement=False),
                Column("issue_date", String(10), nullable=False), Column("fields", Text, nullable=False),
                Column("salt", String(64), nullable=False))
_ALL = (records, leaves, checkpoints, auditor)


def make_engine(url: str | None = None):
    url = url or os.environ.get("DATABASE_URL")
    if not url:
        folder = Path(os.environ.get("BTL_DATA_DIR", "data"))
        folder.mkdir(parents=True, exist_ok=True)
        url = f"sqlite:///{folder / 'trustlog.db'}"
    if url.startswith("postgres"):
        url = "postgresql+psycopg://" + url.split("://", 1)[1]
    if url == "sqlite://":
        engine = create_engine(url, connect_args={"check_same_thread": False}, poolclass=StaticPool)
    elif url.startswith("sqlite"):
        engine = create_engine(url, connect_args={"check_same_thread": False, "timeout": 20})

        @event.listens_for(engine, "connect")
        def pragmas(conn, _):
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("PRAGMA synchronous=NORMAL")
    else:
        # prepare_threshold=None: prepared statements do not work through hosted connection poolers.
        engine = create_engine(url, pool_pre_ping=True, pool_size=5, max_overflow=20, pool_recycle=240,
                               connect_args={"prepare_threshold": None, "connect_timeout": 15})
    meta.create_all(engine)
    return engine


class Store:
    """All queries for one sandbox."""

    def __init__(self, engine, world: str):
        self.engine, self.world = engine, world

    def _run(self, stmt, rows=None):
        with self.engine.begin() as c:
            return c.execute(stmt, rows) if rows else c.execute(stmt)

    def _all(self, stmt):
        with self.engine.connect() as c:
            return [dict(r._mapping) for r in c.execute(stmt)]

    # -- sandbox state
    @contextmanager
    def exclusive(self):
        """One request at a time per sandbox, even when several copies of the server share one Postgres."""
        if self.engine.dialect.name != "postgresql":
            yield
            return
        with self.engine.begin() as c:      # released when this transaction ends, so it is safe behind a pooler
            c.execute(text("SELECT pg_advisory_xact_lock(hashtext(:w))"), {"w": self.world})
            yield

    def load_state(self) -> str | None:
        rows = self._all(select(worlds.c.state).where(worlds.c.id == self.world))
        return rows[0]["state"] if rows else None

    def save_state(self, state: str, now: int):
        with self.engine.begin() as c:
            values = {"used": now, "state": state}
            if not c.execute(update(worlds).where(worlds.c.id == self.world).values(**values)).rowcount:
                c.execute(insert(worlds).values(id=self.world, **values))

    def drop(self):
        with self.engine.begin() as c:
            for t in _ALL:
                c.execute(delete(t).where(t.c.world == self.world))
            c.execute(delete(worlds).where(worlds.c.id == self.world))

    # -- department database
    def add_records(self, rows: list[dict]):
        if rows:
            self._run(insert(records), [{**r, "world": self.world, "fields": json.dumps(r["fields"], ensure_ascii=False)}
                                        for r in rows])

    def records(self):
        rows = self._all(select(records).where(records.c.world == self.world).order_by(records.c.row))
        for r in rows:
            r["fields"] = json.loads(r["fields"])
        return rows

    def update_record(self, leaf_index: int, **values):
        if "fields" in values:
            values["fields"] = json.dumps(values["fields"], ensure_ascii=False)
        self._run(update(records).where(records.c.world == self.world, records.c.leaf_index == leaf_index).values(**values))

    def delete_record(self, leaf_index: int):
        self._run(delete(records).where(records.c.world == self.world, records.c.leaf_index == leaf_index))

    def delete_row(self, row: int):
        self._run(delete(records).where(records.c.world == self.world, records.c.row == row))

    # -- public log
    def add_leaves(self, start: int, data: list[bytes]):
        if data:
            self._run(insert(leaves), [{"world": self.world, "idx": start + i, "data": d} for i, d in enumerate(data)])

    def leaves(self):
        return [r["data"] for r in self._all(select(leaves).where(leaves.c.world == self.world).order_by(leaves.c.idx))]

    def add_checkpoints(self, rows: list[dict]):
        if rows:
            self._run(insert(checkpoints), [{**r, "world": self.world} for r in rows])

    def checkpoints(self):
        return self._all(select(checkpoints).where(checkpoints.c.world == self.world).order_by(checkpoints.c.seq))

    # -- auditor's own copy
    def add_copies(self, rows: list[dict]):
        if rows:
            self._run(insert(auditor), [{**r, "world": self.world, "fields": json.dumps(r["fields"], ensure_ascii=False)}
                                        for r in rows])

    def copies(self):
        out = {}
        for r in self._all(select(auditor).where(auditor.c.world == self.world)):
            r["fields"] = json.loads(r["fields"])
            out[r["leaf_index"]] = r
        return out

    def delete_copy(self, leaf_index: int):
        self._run(delete(auditor).where(auditor.c.world == self.world, auditor.c.leaf_index == leaf_index))
