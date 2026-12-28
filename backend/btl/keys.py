"""Demo identities. Every key is derived from one secret seed.

The seed comes from BTL_KEY_SEED, or is generated once with the OS random source and
kept in the data folder (which git ignores). It is never stored in the repository.
A production log would hold each key in separate hardware, run by separate bodies.
"""
import os
import secrets
from dataclasses import dataclass
from hashlib import sha256
from pathlib import Path

from .core.notes import Key, Trust

LOG_NAME = "trustlog.example/log"
ORIGIN_PREFIX = "trustlog.example/w/"
WITNESSES = [
    ("sic.example/witness", "Information Commission"),
    ("iit.example/witness", "University"),
    ("press.example/witness", "Newspaper"),
]


def load_seed() -> bytes:
    env = os.environ.get("BTL_KEY_SEED")
    if env:
        if len(env) < 24:
            raise RuntimeError("BTL_KEY_SEED must be at least 24 characters")
        return sha256(env.encode()).digest()
    path = Path(os.environ.get("BTL_DATA_DIR", "data")) / "key-seed"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(secrets.token_hex(32))
        path.chmod(0o600)
    return sha256(path.read_text().strip().encode()).digest()


@dataclass(frozen=True)
class Officer:
    slug: str
    name: str
    role: str
    office: str
    key: Key


REVENUE, RTI, CERTS, ADMIN = "REV-SHIVPUR", "RTI-SHIVPUR", "CSC-SHIVPUR", "ADMIN"

_PEOPLE = [
    ("rev1", "S. Pawar", "Talathi", REVENUE), ("rev2", "M. Jadhav", "Circle officer", REVENUE),
    ("rev3", "A. Shinde", "Talathi", REVENUE), ("rev4", "R. Gaikwad", "Circle officer", REVENUE),
    ("rev5", "V. More", "Talathi", REVENUE), ("rev6", "K. Bhosale", "Tehsildar", REVENUE),
    ("rti1", "N. Kulkarni", "Information officer", RTI), ("rti2", "P. Sawant", "Appellate officer", RTI),
    ("csc1", "D. Kale", "Certificate clerk", CERTS), ("csc2", "L. Mane", "Naib tehsildar", CERTS),
    ("adm1", "Key administrator 1", "State admin", ADMIN), ("adm2", "Key administrator 2", "State admin", ADMIN),
]


class Identities:
    def __init__(self, seed: bytes):
        def derive(role):
            return sha256(b"btl-demo-key" + seed + role.encode()).digest()
        self.log = Key(LOG_NAME, derive("log"))
        self.witness_keys = [Key(name, derive(name), kind=4) for name, _ in WITNESSES]
        self.officers = {s: Officer(s, n, r, o, Key(f"officer/{s}", derive(s))) for s, n, r, o in _PEOPLE}
        self.by_id = {o.key.id: o for o in self.officers.values()}
        self.admins = [self.officers["adm1"], self.officers["adm2"]]

    def trust(self) -> Trust:
        return Trust(LOG_NAME, self.log.public, {k.id: (k.name, k.public) for k in self.witness_keys})
