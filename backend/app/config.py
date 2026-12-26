from __future__ import annotations

import os
import tempfile
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


def _prepare_dir(env_name: str, default: Path) -> Path:
    """Pick a writable directory: env override, /tmp on Vercel (read-only bundle), then default."""
    raw = os.getenv(env_name, "").strip()
    candidates: list[Path] = [Path(raw)] if raw else []
    tmp_dir = Path(tempfile.gettempdir()) / f"paani-alert-{env_name.lower()}"
    if os.getenv("VERCEL"):
        candidates.append(tmp_dir)
    candidates.append(default)
    for candidate in candidates:
        try:
            candidate.mkdir(parents=True, exist_ok=True)
            return candidate
        except OSError:
            continue
    tmp_dir.mkdir(parents=True, exist_ok=True)
    return tmp_dir


DATA_DIR = _prepare_dir("DATA_DIR", BACKEND_DIR / "data")
UPLOAD_DIR = _prepare_dir("UPLOAD_DIR", BACKEND_DIR / "uploads")

DATABASE_URL = os.getenv("DATABASE_URL") or f"sqlite:///{(DATA_DIR / 'paani.db').as_posix()}"
# Supabase/Render often hand out postgresql:// URLs; SQLAlchemy needs the psycopg driver name.
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = "postgresql+psycopg://" + DATABASE_URL[len("postgres://"):]
elif DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = "postgresql+psycopg://" + DATABASE_URL[len("postgresql://"):]

CORS_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]
# Optional regex for extra allowed origins, e.g. https://.*\.vercel\.app
CORS_ORIGIN_REGEX = os.getenv("CORS_ORIGIN_REGEX", "").strip() or None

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
# Serverless hosts (Vercel) freeze a function once the response is sent, so Gemini runs inline there.
_ai_inline_env = os.getenv("AI_INLINE", "").strip().lower()
AI_INLINE = (
    _ai_inline_env in {"1", "true", "yes", "on"}
    if _ai_inline_env
    else bool(os.getenv("VERCEL"))
)
STORAGE_BACKEND = "supabase" if (SUPABASE_URL and SUPABASE_SERVICE_KEY) else "local"
