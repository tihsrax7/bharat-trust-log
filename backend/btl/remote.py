"""Talks to witnesses that run as separate processes (BTL_WITNESS_URLS)."""
import base64
import os

import httpx

from .keys import WITNESSES
from .witness import Refusal


class _Name:
    def __init__(self, name, kid):
        self.name, self.id = name, kid


class RemoteWitness:
    def __init__(self, url: str, name: str, kid: bytes):
        self.url, self.key = url.rstrip("/"), _Name(name, kid)
        self.http = httpx.Client(base_url=self.url, timeout=5)

    def _call(self, method, path, **kw):
        try:
            return self.http.request(method, path, **kw)
        except httpx.HTTPError:
            raise Refusal("This witness cannot be reached") from None

    def size(self, origin: str) -> int:
        return self._call("GET", "/size", params={"origin": origin}).json()["size"]

    def add_checkpoint(self, note, old_size, proof, entries):
        enc = lambda xs: [base64.b64encode(x).decode() for x in xs]
        r = self._call("POST", "/add-checkpoint", json={"note": note, "old_size": old_size, "proof": enc(proof), "entries": enc(entries)})
        if r.status_code == 409:
            raise Refusal(**r.json()["detail"])
        if r.status_code != 200:
            raise Refusal(f"This witness answered with error {r.status_code}")
        j = r.json()
        return bytes.fromhex(j["key_id"]), j["time"], base64.b64decode(j["signature"])


_shared = None


def remote_witnesses():
    """None means: run the witnesses inside this server."""
    global _shared
    urls = [u for u in os.environ.get("BTL_WITNESS_URLS", "").split(",") if u.strip()]
    if not urls:
        return None
    if len(urls) != 3:
        raise RuntimeError("BTL_WITNESS_URLS needs three addresses")
    if _shared is None:
        from .keys import Identities, load_seed
        _shared = [RemoteWitness(u.strip(), name, k.id)
                   for u, (name, _), k in zip(urls, WITNESSES, Identities(load_seed()).witness_keys)]
    return _shared
