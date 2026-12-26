"""Vercel Functions entrypoint: loads the existing FastAPI app from ``app.main``."""

from app.main import app

__all__ = ["app"]
