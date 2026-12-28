"""Canonical bytes for records and log leaves.

The same record must produce the same bytes on the server and on the phone, so JSON is
never hashed. Marathi text can look identical and still differ in bytes, so text is
normalised first (Unicode NFC, Devanagari digits to 0-9 in number fields).
"""
import re
import struct
import unicodedata
from dataclasses import dataclass, replace
from datetime import date
from hashlib import sha256

from .merkle import leaf_hash

LAND, RTI_APPLICATION, RTI_REPLY, CERTIFICATE, KEY_EVENT = 1, 2, 3, 4, 5
ORIGINAL, CORRECTION, REVOKED, ERASED, KEY_ADD, KEY_REVOKE = 0, 1, 2, 3, 4, 5
NO_PREVIOUS = 0xFFFFFFFF

TYPE_NAMES = {LAND: "land", RTI_APPLICATION: "rti_application", RTI_REPLY: "rti_reply",
              CERTIFICATE: "certificate", KEY_EVENT: "key_event"}
ACTION_NAMES = {ORIGINAL: "original", CORRECTION: "correction", REVOKED: "revoked",
                ERASED: "erased", KEY_ADD: "key_add", KEY_REVOKE: "key_revoke"}

# Field order is part of the format. Never reorder; add a new record type instead.
FIELDS = {
    LAND: ("district", "taluka", "village", "survey", "area", "owner", "crop", "remarks"),
    RTI_APPLICATION: ("reference", "applicant", "subject"),
    RTI_REPLY: ("reference", "application", "applicant", "reply"),
    CERTIFICATE: ("reference", "kind", "holder", "details"),
    KEY_EVENT: ("officer", "role"),
}
NUMERIC = {"survey", "area", "reference", "application"}
_DIGITS = {ord("०") + i: str(i) for i in range(10)}
MAX_FIELD_BYTES = 600


class EncodingError(ValueError):
    pass


def clean_text(text: str) -> str:
    text = unicodedata.normalize("NFC", text)
    for i, ch in enumerate(text):
        cat = unicodedata.category(ch)
        if cat in ("Cf", "Cc", "Cs", "Co", "Cn"):
            joiner = ch in "\u200c\u200d"
            if joiner and i and "\u0900" <= text[i - 1] <= "\u097f":
                continue
            raise EncodingError("The text contains an invisible or invalid character")
    return re.sub(r"\s+", " ", text).strip()


def survey_key(text: str) -> str:
    """'४५/२', '45-2' and '45 / 2' are all the same plot: '45/2'."""
    text = clean_text(text).translate(_DIGITS)
    parts = [p.strip() for p in re.split(r"[/\\\-\u2010-\u2015\u2044\u2215|]", text)]
    if not parts or any(not re.fullmatch(r"[0-9A-Za-z\u0900-\u097f]+", p) for p in parts):
        raise EncodingError("The survey number should look like 45/2")
    return "/".join((p.lstrip("0") or "0") if p.isdigit() else p.upper() for p in parts)


def area_value(text: str) -> str:
    text = clean_text(text).translate(_DIGITS)
    if not re.fullmatch(r"\d{1,5}(\.\d{1,4})?", text):
        raise EncodingError("The area should be a number in hectares, like 1.25")
    whole, _, frac = text.partition(".")
    return f"{int(whole)}.{(frac + '00')[:max(2, len(frac))]}"


def normalise(rtype: int, fields: dict) -> dict:
    if rtype not in FIELDS:
        raise EncodingError("Unknown record type")
    out = {}
    for name in FIELDS[rtype]:
        value = str(fields.get(name, ""))
        if name == "survey":
            value = survey_key(value)
        elif name == "area":
            value = area_value(value)
        else:
            value = clean_text(value)
            if name in NUMERIC:
                value = value.translate(_DIGITS)
        if len(value.encode()) > MAX_FIELD_BYTES:
            raise EncodingError(f"The {name} field is too long")
        out[name] = value
    return out


def canonical_record(rtype: int, values: list[str]) -> bytes:
    if len(values) != len(FIELDS[rtype]):
        raise EncodingError("Wrong number of fields")
    out = bytes([rtype])
    for v in values:
        b = v.encode()
        out += struct.pack(">H", len(b)) + b
    return out


def commitment(salt: bytes, rtype: int, fields: dict) -> bytes:
    if len(salt) != 32:
        raise EncodingError("The salt must be 32 bytes")
    return sha256(b"btl-record-v1" + salt + canonical_record(rtype, [fields[f] for f in FIELDS[rtype]])).digest()


@dataclass(frozen=True)
class Leaf:
    """The public part of one log entry. Holds no names, survey numbers or free text."""
    rtype: int
    action: int
    record_id: bytes
    version: int
    previous: int
    office: str
    issue_date: str
    commitment: bytes
    note: str           # coarse reason code, or a public key for key events
    signers: tuple[bytes, bytes]
    signatures: tuple[bytes, bytes] = (b"", b"")

    def body(self) -> bytes:
        office, note = self.office.encode(), self.note.encode()
        date.fromisoformat(self.issue_date)
        if len(self.issue_date) != 10 or len(self.record_id) != 16 or len(self.commitment) != 32:
            raise EncodingError("Malformed leaf")
        if len(office) > 32 or len(note) > 80 or any(len(s) != 4 for s in self.signers):
            raise EncodingError("Malformed leaf")
        return (bytes([1, self.rtype, self.action]) + self.record_id
                + struct.pack(">HI", self.version, self.previous)
                + bytes([len(office)]) + office
                + struct.pack(">I", int(self.issue_date.replace("-", "")))
                + self.commitment + bytes([len(note)]) + note + self.signers[0] + self.signers[1])

    def signed_message(self) -> bytes:
        return b"btl-leaf-v1\n" + self.body()

    def encode(self) -> bytes:
        if any(len(s) != 64 for s in self.signatures):
            raise EncodingError("A leaf needs two signatures")
        return self.body() + self.signatures[0] + self.signatures[1]

    def hash(self) -> bytes:
        return leaf_hash(self.encode())

    def with_signatures(self, a: bytes, b: bytes) -> "Leaf":
        return replace(self, signatures=(a, b))

    @staticmethod
    def decode(data: bytes) -> "Leaf":
        r = Reader(data)
        if r.u8() != 1:
            raise EncodingError("Unknown leaf format")
        rtype, action, rid = r.u8(), r.u8(), r.take(16)
        version, previous = r.u16(), r.u32()
        office, issued = r.text(r.u8()), r.date()
        com, note = r.take(32), r.text(r.u8())
        signers, sigs = (r.take(4), r.take(4)), (r.take(64), r.take(64))
        r.end()
        if rtype not in TYPE_NAMES or action not in ACTION_NAMES:
            raise EncodingError("Unknown record type or action")
        leaf = Leaf(rtype, action, rid, version, previous, office, issued, com, note, signers, sigs)
        if leaf.encode() != data:
            raise EncodingError("Leaf is not in canonical form")
        return leaf


class Reader:
    """Bounds-checked reader: malformed input raises EncodingError, nothing else."""

    def __init__(self, data: bytes):
        self.data, self.pos = data, 0

    def take(self, n: int) -> bytes:
        if self.pos + n > len(self.data):
            raise EncodingError("The data ends too early")
        out = self.data[self.pos:self.pos + n]
        self.pos += n
        return out

    def u8(self): return self.take(1)[0]
    def u16(self): return int.from_bytes(self.take(2), "big")
    def u32(self): return int.from_bytes(self.take(4), "big")
    def u64(self): return int.from_bytes(self.take(8), "big")

    def time(self) -> int:
        t = self.u64()
        if t > 8_640_000_000_000:
            raise EncodingError("Time is out of range")
        return t

    def text(self, n: int) -> str:
        try:
            return self.take(n).decode("utf-8", "strict")
        except UnicodeDecodeError:
            raise EncodingError("Text is not valid UTF-8") from None

    def date(self) -> str:
        s = str(self.u32())
        try:
            return date.fromisoformat(f"{s[:4]}-{s[4:6]}-{s[6:]}").isoformat()
        except ValueError:
            raise EncodingError("Invalid date") from None

    def end(self):
        if self.pos != len(self.data):
            raise EncodingError("Unexpected extra data")
