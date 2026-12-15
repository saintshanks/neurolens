"""Vercel Python entrypoint for the NeuroLens API.

Vercel's FastAPI preset looks for an ``app`` instance in a supported entrypoint
file (this root-level ``main.py``). The real application lives in
``backend/app/main.py``; this wrapper only re-exports it.
"""
from backend.app.main import app  # noqa: F401
