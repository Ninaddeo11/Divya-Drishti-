"""ASGI entry point for Vercel's read-only demo."""
import os

os.environ["DIVYA_BUNDLED"] = "1"

from backend.main import app

__all__ = ["app"]
