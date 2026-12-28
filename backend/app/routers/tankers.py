from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import config
from ..database import get_db
from ..models import TankerRequest
from ..schemas import TankerCreate, TankerPublicOut, TankerQueueOut

router = APIRouter(prefix="/api/tankers", tags=["tankers"])


def queued_ids(db: Session) -> list[int]:
    return list(
        db.scalars(
            select(TankerRequest.id)
            .where(TankerRequest.status == "queued")
            .order_by(TankerRequest.token.asc())
        ).all()
    )


def _fill_queue(out: TankerQueueOut | TankerPublicOut, tanker: TankerRequest, queued: list[int]) -> None:
    out.queue_length = len(queued)
    if tanker.status == "queued" and tanker.id in queued:
        out.position = queued.index(tanker.id) + 1
        out.ahead = out.position - 1
        out.eta_minutes = (out.ahead + 1) * config.AVG_MINUTES_PER_TANKER


def with_queue(tanker: TankerRequest, queued: list[int]) -> TankerQueueOut:
    """Full tanker record (including contact details) for authenticated admin routes."""
    out = TankerQueueOut.model_validate(tanker)
    _fill_queue(out, tanker, queued)
    return out


def with_public_queue(tanker: TankerRequest, queued: list[int]) -> TankerPublicOut:
    """Safe public view: queue state and timestamps only, never personal details."""
    out = TankerPublicOut.model_validate(tanker)
    _fill_queue(out, tanker, queued)
    return out


@router.post("", response_model=TankerPublicOut, status_code=201)
def create_tanker_request(payload: TankerCreate, db: Session = Depends(get_db)) -> TankerPublicOut:
    tanker: TankerRequest | None = None
    for _ in range(5):
        next_token = (db.scalar(select(func.max(TankerRequest.token))) or 0) + 1
        tanker = TankerRequest(
            token=next_token,
            name=payload.name,
            phone=payload.phone,
            address=payload.address,
            lat=payload.lat,
            lng=payload.lng,
            notes=payload.notes,
            status="queued",
        )
        db.add(tanker)
        try:
            db.commit()
            break
        except IntegrityError:
            db.rollback()
            tanker = None
    if tanker is None:
        raise HTTPException(status_code=503, detail="Could not assign a token right now. Please try again.")
    db.refresh(tanker)
    return with_public_queue(tanker, queued_ids(db))


@router.get("/{tanker_id}", response_model=TankerPublicOut)
def get_tanker_request(tanker_id: int, db: Session = Depends(get_db)) -> TankerPublicOut:
    tanker = db.get(TankerRequest, tanker_id)
    if tanker is None:
        raise HTTPException(status_code=404, detail="Tanker request not found")
    return with_public_queue(tanker, queued_ids(db))
