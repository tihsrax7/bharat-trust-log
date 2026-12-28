"""Signed checkpoints (C2SP tlog-checkpoint) and witness co-signatures (cosignature/v1)."""
import base64
import binascii
from dataclasses import dataclass, field
from hashlib import sha256

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat

MAP_LINE = "latest-map "
QUORUM = 2


def b64(b: bytes) -> str:
    return base64.b64encode(b).decode()


def unb64(s: str) -> bytes:
    try:
        raw = base64.b64decode(s, validate=True)
    except (binascii.Error, ValueError):
        raise ValueError("Bad base64") from None
    if b64(raw) != s:
        raise ValueError("Non-canonical base64")
    return raw


class Key:
    """An Ed25519 key with a name. kind 1 = plain signature, kind 4 = witness co-signature."""

    def __init__(self, name: str, seed: bytes, kind: int = 1):
        self.name, self.kind = name, kind
        self._sk = Ed25519PrivateKey.from_private_bytes(seed)
        self.public = self._sk.public_key().public_bytes(Encoding.Raw, PublicFormat.Raw)
        self.id = key_id(name, kind, self.public)

    def sign(self, message: bytes) -> bytes:
        return self._sk.sign(message)


def key_id(name: str, kind: int, public: bytes) -> bytes:
    return sha256(name.encode() + b"\n" + bytes([kind]) + public).digest()[:4]


# Public keys of tiny order accept some signatures for any message. OpenSSL lets them
# through and the phone's library does not, so they are refused here too.
_P = 2**255 - 19
_SMALL_ORDER_Y = {0, 1, _P - 1} | {int.from_bytes(bytes.fromhex(h), "little") for h in (
    "26e8958fc2b227b045c3f489f2ef98f0d5dfac05d3c63339b13802886d53fc05",
    "c7176a703d4dd84fba3c0b760d10670f2a2053fa2c39ccc64ec7fd7792ac037a")}


def verify_sig(public: bytes, signature: bytes, message: bytes) -> bool:
    if (int.from_bytes(public, "little") & (2**255 - 1)) % _P in _SMALL_ORDER_Y:
        return False
    try:
        Ed25519PublicKey.from_public_bytes(public).verify(signature, message)
        return True
    except (InvalidSignature, ValueError):
        return False


@dataclass(frozen=True)
class Checkpoint:
    origin: str
    size: int
    root: bytes
    map_root: bytes

    def text(self) -> str:
        return f"{self.origin}\n{self.size}\n{b64(self.root)}\n{MAP_LINE}{b64(self.map_root)}\n"

    @staticmethod
    def parse(text: str) -> "Checkpoint":
        lines = text.split("\n")
        if len(lines) != 5 or lines[4] or not lines[3].startswith(MAP_LINE) or not lines[0]:
            raise ValueError("Malformed checkpoint")
        if not (lines[1].isascii() and lines[1].isdigit()) or str(int(lines[1])) != lines[1]:
            raise ValueError("Malformed tree size")
        cp = Checkpoint(lines[0], int(lines[1]), unb64(lines[2]), unb64(lines[3][len(MAP_LINE):]))
        if len(cp.root) != 32 or len(cp.map_root) != 32:
            raise ValueError("Malformed root")
        return cp


def cosign_message(text: str, time: int) -> bytes:
    return f"cosignature/v1\ntime {time}\n{text}".encode()


@dataclass
class SignedCheckpoint:
    checkpoint: Checkpoint
    log_signature: bytes
    cosignatures: list[tuple[bytes, int, bytes]] = field(default_factory=list)  # key id, time, signature

    def to_note(self, trust: "Trust") -> str:
        out = self.checkpoint.text() + "\n"
        out += f"— {trust.log_name} {b64(key_id(trust.log_name, 1, trust.log_public) + self.log_signature)}\n"
        for kid, t, sig in self.cosignatures:
            out += f"— {trust.witnesses[kid][0]} {b64(kid + t.to_bytes(8, 'big') + sig)}\n"
        return out

    @staticmethod
    def from_note(note: str, trust: "Trust") -> "SignedCheckpoint":
        text, sep, sigs = note.partition("\n\n")
        if not sep:
            raise ValueError("Malformed note")
        out = SignedCheckpoint(Checkpoint.parse(text + "\n"), b"")
        for line in sigs.splitlines():
            parts = line.split(" ")
            if len(parts) != 3 or parts[0] != "—":
                raise ValueError("Malformed signature line")
            raw = unb64(parts[2])
            if parts[1] == trust.log_name and raw[:4] == key_id(trust.log_name, 1, trust.log_public):
                out.log_signature = raw[4:]
            elif raw[:4] in trust.witnesses and trust.witnesses[raw[:4]][0] == parts[1] and len(raw) == 76:
                out.cosignatures.append((raw[:4], int.from_bytes(raw[4:12], "big"), raw[12:]))
        return out


@dataclass(frozen=True)
class Trust:
    """What a verifier pins: the log's key and the witnesses' keys."""
    log_name: str
    log_public: bytes
    witnesses: dict[bytes, tuple[str, bytes]]
    quorum: int = QUORUM

    def log_signed(self, sc: SignedCheckpoint) -> bool:
        return verify_sig(self.log_public, sc.log_signature, sc.checkpoint.text().encode())

    def valid_cosigners(self, sc: SignedCheckpoint) -> dict[bytes, int]:
        good = {}
        for kid, t, sig in sc.cosignatures:
            if kid in self.witnesses and verify_sig(self.witnesses[kid][1], sig, cosign_message(sc.checkpoint.text(), t)):
                good[kid] = t
        return good

    def accepts(self, sc: SignedCheckpoint) -> bool:
        return self.log_signed(sc) and len(self.valid_cosigners(sc)) >= self.quorum
