from __future__ import annotations

import hmac
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import config
from ..database import get_db
from ..deps import require_admin
from ..models import Report, ReportUpdate, TankerRequest, utcnow
from ..schemas import (
    AdminLogin,
    ReportOut,
    ReportStatusChange,
    TankerAdvance,
    TankerQueueOut,
    TankerStatus,
)
from .tankers import queued_ids, with_queue

router = APIRouter(prefix="/api/admin", tags=["admin"])

DEFAULT_NOTES = {
    "new": "Report received and queued for review.",
    "in_progress": "Repair team assigned and work has started.",
    "fixed": "Issue resolved and verified. Thanks for reporting!",
}

TANKER_TRANSITIONS = {
    "queued": {"dispatched", "cancelled"},
    "dispatched": {"delivered", "cancelled"},
    "delivered": set(),
    "cancelled": set(),
}


@router.post("/login")
def admin_login(payload: AdminLogin) -> dict[str, bool]:
    if not hmac.compare_digest(payload.passcode, config.ADMIN_PASSCODE):
        raise HTTPException(status_code=401, detail="Incorrect passcode")
    return {"ok": True}


@router.patch("/reports/{report_id}/status", response_model=ReportOut)
def change_report_status(
    report_id: int,
    payload: ReportStatusChange,
    _: Annotated[None, Depends(require_admin)],
    db: Session = Depends(get_db),
) -> Report:
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    if report.status == payload.status:
        raise HTTPException(status_code=409, detail=f"Report is already marked '{payload.status}'.")
    report.status = payload.status
    report.updated_at = utcnow()
    db.add(
        ReportUpdate(
            report_id=report.id,
            status=payload.status,
            note=payload.note or DEFAULT_NOTES[payload.status],
        )
    )
    db.commit()
    db.refresh(report)
    return report


@router.get("/tankers", response_model=list[TankerQueueOut])
def admin_list_tankers(
    _: Annotated[None, Depends(require_admin)],
    status_filter: Annotated[TankerStatus | None, Query(alias="status")] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
    db: Session = Depends(get_db),
) -> list[TankerQueueOut]:
    query = select(TankerRequest)
    if status_filter:
        query = query.where(TankerRequest.status == status_filter)
    query = query.order_by(TankerRequest.token.desc()).limit(limit)
    queued = queued_ids(db)
    return [with_queue(tanker, queued) for tanker in db.scalars(query).all()]


@router.patch("/tankers/{tanker_id}/status", response_model=TankerQueueOut)
def advance_tanker_status(
    tanker_id: int,
    payload: TankerAdvance,
    _: Annotated[None, Depends(require_admin)],
    db: Session = Depends(get_db),
) -> TankerQueueOut:
    tanker = db.get(TankerRequest, tanker_id)
    if tanker is None:
        raise HTTPException(status_code=404, detail="Tanker request not found")
    if payload.status not in TANKER_TRANSITIONS[tanker.status]:
        raise HTTPException(
            status_code=409,
            detail=f"A '{tanker.status}' request cannot be changed to '{payload.status}'.",
        )
    now = utcnow()
    tanker.status = payload.status
    tanker.updated_at = now
    if payload.status == "dispatched":
        tanker.dispatched_at = now
    elif payload.status == "delivered":
        tanker.delivered_at = now
    db.commit()
    db.refresh(tanker)
    return with_queue(tanker, queued_ids(db))
