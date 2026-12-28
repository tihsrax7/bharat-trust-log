"""Offline proof carried by the QR code on the paper.

It holds everything needed to rebuild the leaf, the tree root and the signed checkpoint.
The root itself is not stored: the phone recomputes it from the record, and if anything
was changed the log's signature over that root no longer verifies.
"""
import struct
from dataclasses import dataclass

from .encoding import FIELDS, KEY_EVENT, EncodingError, Leaf, Reader, TYPE_NAMES, ACTION_NAMES, commitment
from .merkle import root_from_inclusion
from .notes import Checkpoint, SignedCheckpoint, Trust

MAGIC = b"BTL1"
MAX_BYTES = 2900


@dataclass
class Payload:
    origin: str
    leaf: Leaf
    salt: bytes
    fields: dict
    index: int
    size: int
    path: list[bytes]
    map_root: bytes
    log_signature: bytes
    cosignatures: list[tuple[bytes, int, bytes]]


def encode(p: Payload) -> bytes:
    def short(s: str) -> bytes:
        b = s.encode()
        return bytes([len(b)]) + b

    lf = p.leaf
    out = MAGIC + short(p.origin) + bytes([lf.rtype, lf.action]) + lf.record_id
    out += struct.pack(">HI", lf.version, lf.previous) + short(lf.office)
    out += struct.pack(">I", int(lf.issue_date.replace("-", ""))) + short(lf.note)
    out += b"".join(lf.signers) + b"".join(lf.signatures) + p.salt
    for name in FIELDS[lf.rtype]:
        b = p.fields[name].encode()
        out += struct.pack(">H", len(b)) + b
    out += struct.pack(">II", p.index, p.size) + bytes([len(p.path)]) + b"".join(p.path)
    out += p.map_root + p.log_signature + bytes([len(p.cosignatures)])
    for kid, t, sig in p.cosignatures:
        out += kid + struct.pack(">Q", t) + sig
    return out


def decode(data: bytes) -> Payload:
    if len(data) > MAX_BYTES or data[:4] != MAGIC:
        raise EncodingError("This is not a Bharat Trust Log code")
    r = Reader(data)
    r.take(4)
    origin = r.text(r.u8())
    rtype, action = r.u8(), r.u8()
    if rtype not in TYPE_NAMES or rtype == KEY_EVENT or action not in ACTION_NAMES:
        raise EncodingError("Unknown record type")
    rid, version, previous = r.take(16), r.u16(), r.u32()
    office, issued, note = r.text(r.u8()), r.date(), r.text(r.u8())
    signers, sigs, salt = (r.take(4), r.take(4)), (r.take(64), r.take(64)), r.take(32)
    fields = {name: r.text(r.u16()) for name in FIELDS[rtype]}
    index, size = r.u32(), r.u32()
    n = r.u8()
    if n > 40:
        raise EncodingError("Proof is too long")
    path = [r.take(32) for _ in range(n)]
    map_root, log_sig = r.take(32), r.take(64)
    w = r.u8()
    if w > 8:
        raise EncodingError("Too many co-signatures")
    cos = [(r.take(4), r.time(), r.take(64)) for _ in range(w)]
    r.end()
    leaf = Leaf(rtype, action, rid, version, previous, office, issued,
                commitment(salt, rtype, fields), note, signers, sigs)
    return Payload(origin, leaf, salt, fields, index, size, path, map_root, log_sig, cos)


def verify(data: bytes, trust: Trust) -> tuple[str, Payload | None, SignedCheckpoint | None]:
    """Returns (result, payload, checkpoint). Result is 'ok' or the name of the failed check."""
    try:
        p = decode(data)
    except EncodingError:
        return "format", None, None
    root = root_from_inclusion(p.index, p.size, p.leaf.hash(), p.path)
    if root is None:
        return "proof", p, None
    sc = SignedCheckpoint(Checkpoint(p.origin, p.size, root, p.map_root), p.log_signature, p.cosignatures)
    if not trust.log_signed(sc):
        return "log_signature", p, None
    if len(trust.valid_cosigners(sc)) < trust.quorum:
        return "witnesses", p, sc
    return "ok", p, sc


# -- a bare checkpoint, shown by one phone and scanned by another to compare histories

CP_MAGIC = b"BTC1"


def encode_checkpoint(sc: SignedCheckpoint) -> bytes:
    c, o = sc.checkpoint, sc.checkpoint.origin.encode()
    out = CP_MAGIC + bytes([len(o)]) + o + struct.pack(">I", c.size) + c.root + c.map_root + sc.log_signature
    out += bytes([len(sc.cosignatures)])
    for kid, t, sig in sc.cosignatures:
        out += kid + struct.pack(">Q", t) + sig
    return out


def decode_checkpoint(data: bytes) -> SignedCheckpoint:
    if len(data) > MAX_BYTES or data[:4] != CP_MAGIC:
        raise EncodingError("This is not a checkpoint code")
    r = Reader(data)
    r.take(4)
    origin, size, root, map_root, sig = r.text(r.u8()), r.u32(), r.take(32), r.take(32), r.take(64)
    w = r.u8()
    if w > 8:
        raise EncodingError("Too many co-signatures")
    cos = [(r.take(4), r.time(), r.take(64)) for _ in range(w)]
    r.end()
    return SignedCheckpoint(Checkpoint(origin, size, root, map_root), sig, cos)
