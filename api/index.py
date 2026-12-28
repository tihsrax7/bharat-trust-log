"""Entry point on Vercel. Everything else runs from backend/btl, exactly as it does locally."""
import os
import sys
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import JSONResponse

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))


def load() -> FastAPI:
    # Vercel's disk is read-only and not shared between copies of the app, so both settings are needed there.
    missing = [name for name in ("DATABASE_URL", "BTL_KEY_SEED") if not os.environ.get(name)]
    if not missing:
        from btl.api import app as real
        return real

    setup = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @setup.api_route("/{path:path}", methods=["GET", "POST"])
    def not_ready(path: str):
        return JSONResponse({"detail": f"Setup is not finished. Add {' and '.join(missing)} in the Vercel project settings, then redeploy"}, 503)

    return setup


app = load()
