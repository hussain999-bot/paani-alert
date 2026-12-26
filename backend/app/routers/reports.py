from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import config
from ..ai import analyze_report_task
from ..database import get_db
from ..models import Report, ReportUpdate
from ..schemas import ReportOut, ReportStats, ReportStatus, ReportType
from ..storage import InvalidImageError, process_image, save_photo

router = APIRouter(prefix="/api/reports", tags=["reports"])

KARACHI_LAT = (24.6, 25.4)
KARACHI_LNG = (66.6, 67.6)


@router.post("", response_model=ReportOut, status_code=201)
def create_report(
    background_tasks: BackgroundTasks,
    report_type: Annotated[ReportType, Form(alias="type")],
    lat: Annotated[float, Form(ge=KARACHI_LAT[0], le=KARACHI_LAT[1])],
    lng: Annotated[float, Form(ge=KARACHI_LNG[0], le=KARACHI_LNG[1])],
    photo: Annotated[UploadFile, File()],
    description: Annotated[str | None, Form(max_length=600)] = None,
    address: Annotated[str | None, Form(max_length=300)] = None,
    db: Session = Depends(get_db),
) -> Report:
    raw = photo.file.read(config.MAX_UPLOAD_BYTES + 1)
    if len(raw) > config.MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="The photo is too large (max 6 MB).")
    try:
        image_bytes = process_image(raw)
    except InvalidImageError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    photo_url = save_photo(image_bytes)
    report = Report(
        type=report_type,
        description=(description or "").strip() or None,
        address=(address or "").strip() or None,
        photo_url=photo_url,
        lat=lat,
        lng=lng,
        status="new",
        ai_status="pending",
    )
    db.add(report)
    db.flush()
    db.add(ReportUpdate(report_id=report.id, status="new", note="Report submitted"))
    db.commit()
    db.refresh(report)

    if config.AI_INLINE:
        # Serverless hosts freeze the function after the response, so rate before returning.
        analyze_report_task(report.id, image_bytes)
        db.expire_all()
        db.refresh(report)
    else:
        # Gemini urgency runs after the response so reporting stays fast.
        background_tasks.add_task(analyze_report_task, report.id, image_bytes)
    return report


@router.get("/stats", response_model=ReportStats)
def report_stats(db: Session = Depends(get_db)) -> ReportStats:
    rows = db.execute(select(Report.status, func.count(Report.id)).group_by(Report.status)).all()
    counts = {status: count for status, count in rows}
    return ReportStats(
        total=sum(counts.values()),
        new=counts.get("new", 0),
        in_progress=counts.get("in_progress", 0),
        fixed=counts.get("fixed", 0),
    )


@router.get("", response_model=list[ReportOut])
def list_reports(
    status_filter: Annotated[ReportStatus | None, Query(alias="status")] = None,
    report_type: Annotated[ReportType | None, Query(alias="type")] = None,
    limit: Annotated[int, Query(ge=1, le=1000)] = 500,
    db: Session = Depends(get_db),
) -> list[Report]:
    query = select(Report)
    if status_filter:
        query = query.where(Report.status == status_filter)
    if report_type:
        query = query.where(Report.type == report_type)
    query = query.order_by(Report.created_at.desc(), Report.id.desc()).limit(limit)
    return list(db.scalars(query).all())


@router.get("/{report_id}", response_model=ReportOut)
def get_report(report_id: int, db: Session = Depends(get_db)) -> Report:
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    return report
