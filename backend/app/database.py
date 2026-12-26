from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from . import config

connect_args = {"check_same_thread": False} if config.DATABASE_URL.startswith("sqlite") else {}
engine_kwargs: dict[str, object] = {"pool_pre_ping": True}
if not config.DATABASE_URL.startswith("sqlite"):
    # Serverless functions: keep each instance's pool small and recycle stale connections.
    engine_kwargs.update(pool_size=2, max_overflow=3, pool_recycle=300)

engine = create_engine(config.DATABASE_URL, connect_args=connect_args, **engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from . import models  # noqa: F401  (register models with Base)

    Base.metadata.create_all(bind=engine)
