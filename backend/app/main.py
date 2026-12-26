from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app import config
from app.database import init_db
from app.routers import admin, reports, tankers

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("paani")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    logger.info("Paani Alert API ready | AI=%s | storage=%s", config.AI_ENABLED, config.STORAGE_BACKEND)
    yield


app = FastAPI(title="Paani Alert API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.CORS_ORIGINS,
    allow_origin_regex=config.CORS_ORIGIN_REGEX,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Local photo storage is served from /uploads. With Supabase, photos are absolute URLs.
app.mount("/uploads", StaticFiles(directory=config.UPLOAD_DIR), name="uploads")

app.include_router(reports.router)
app.include_router(tankers.router)
app.include_router(admin.router)


@app.get("/api/health")
def health() -> dict[str, object]:
    return {
        "status": "ok",
        "ai_enabled": config.AI_ENABLED,
        "storage": config.STORAGE_BACKEND,
        "database": "sqlite" if config.DATABASE_URL.startswith("sqlite") else "postgres",
    }


@app.get("/api/meta")
def meta() -> dict[str, object]:
    return {
        "app_name": "Paani Alert",
        "city": "Karachi",
        "ai_enabled": config.AI_ENABLED,
        "avg_minutes_per_tanker": config.AVG_MINUTES_PER_TANKER,
        "max_upload_mb": round(config.MAX_UPLOAD_BYTES / (1024 * 1024), 1),
    }
