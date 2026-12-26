from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")

DATA_DIR = Path(os.getenv("DATA_DIR", str(BACKEND_DIR / "data")))
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", str(BACKEND_DIR / "uploads")))
DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

DATABASE_URL = os.getenv("DATABASE_URL") or f"sqlite:///{(DATA_DIR / 'paani.db').as_posix()}"
# Supabase/Render often hand out postgresql:// URLs; SQLAlchemy needs the psycopg driver name.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = "postgresql+psycopg://" + DATABASE_URL[len("postgres://"):]
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = "postgresql+psycopg://" + DATABASE_URL[len("postgresql://"):]

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]

ADMIN_PASSCODE = os.getenv("ADMIN_PASSCODE", "paani-admin")

# Gemini (optional). Without a key the app falls back to a rule-based estimate.
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
GEMINI_TIMEOUT_SECONDS = float(os.getenv("GEMINI_TIMEOUT_SECONDS", "25"))

# Supabase Storage (optional). Without it photos are stored locally.
SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY", "").strip()
SUPABASE_BUCKET = os.getenv("SUPABASE_BUCKET", "report-photos").strip()

MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(6 * 1024 * 1024)))
MAX_IMAGE_EDGE = int(os.getenv("MAX_IMAGE_EDGE", "1600"))
JPEG_QUALITY = int(os.getenv("JPEG_QUALITY", "82"))

# Tanker queue assumptions
AVG_MINUTES_PER_TANKER = int(os.getenv("AVG_MINUTES_PER_TANKER", "25"))

AI_ENABLED = bool(GEMINI_API_KEY)
STORAGE_BACKEND = "supabase" if (SUPABASE_URL and SUPABASE_SERVICE_KEY) else "local"
