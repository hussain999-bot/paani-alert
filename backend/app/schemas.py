from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, field_validator

from .models import URGENCY_LABELS, utcnow


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


UTCDateTime = Annotated[datetime, BeforeValidator(_as_utc)]

ReportType = Literal["leak", "flooding", "no_water", "overflow"]
ReportStatus = Literal["new", "in_progress", "fixed"]
TankerStatus = Literal["queued", "dispatched", "delivered", "cancelled"]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class ReportUpdateOut(ORMModel):
    id: int
    status: ReportStatus
    note: str | None
    created_at: UTCDateTime


class ReportOut(ORMModel):
    id: int
    type: ReportType
    description: str | None
    photo_url: str
    lat: float
    lng: float
    address: str | None
    status: ReportStatus
    urgency_score: int | None
    urgency_label: str | None
    urgency_reason: str | None
    ai_status: str
    created_at: UTCDateTime
    updated_at: UTCDateTime
    updates: list[ReportUpdateOut] = []


class ReportStatusChange(BaseModel):
    status: ReportStatus
    note: str | None = Field(default=None, max_length=500)

    @field_validator("note")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class ReportStats(BaseModel):
    total: int
    new: int
    in_progress: int
    fixed: int


class TankerCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=7, max_length=20)
    address: str = Field(min_length=5, max_length=400)
    lat: float | None = Field(default=None, ge=24.6, le=25.4)
    lng: float | None = Field(default=None, ge=66.6, le=67.6)
    notes: str | None = Field(default=None, max_length=400)

    @field_validator("name", "address", "notes")
    @classmethod
    def clean_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = " ".join(value.split())
        return value or None

    @field_validator("phone")
    @classmethod
    def clean_phone(cls, value: str) -> str:
        digits = "".join(ch for ch in value if ch.isdigit() or ch == "+")
        if len(digits) < 7:
            raise ValueError("Enter a valid phone number")
        return digits


class TankerPublicOut(ORMModel):
    """Everything a public status page may show. No name, phone, address, notes or coordinates."""

    id: int
    token: int
    status: TankerStatus
    created_at: UTCDateTime
    updated_at: UTCDateTime
    dispatched_at: UTCDateTime | None
    delivered_at: UTCDateTime | None
    position: int | None = None
    ahead: int = 0
    queue_length: int = 0
    eta_minutes: int | None = None


class TankerOut(ORMModel):
    id: int
    token: int
    name: str
    phone: str
    address: str
    lat: float | None
    lng: float | None
    notes: str | None
    status: TankerStatus
    created_at: UTCDateTime
    updated_at: UTCDateTime
    dispatched_at: UTCDateTime | None
    delivered_at: UTCDateTime | None


class TankerQueueOut(TankerOut):
    position: int | None = None
    ahead: int = 0
    queue_length: int = 0
    eta_minutes: int | None = None


class TankerAdvance(BaseModel):
    status: Literal["dispatched", "delivered", "cancelled"]


class AdminLogin(BaseModel):
    passcode: str


class UrgencyResult(BaseModel):
    urgency: int = Field(ge=1, le=5)
    category: ReportType | Literal["other"] = "other"
    reason: str = Field(max_length=500)
    confidence: float = Field(default=0.6, ge=0, le=1)


def label_for(score: int | None) -> str | None:
    if score is None:
        return None
    return URGENCY_LABELS.get(max(1, min(5, score)), "Medium")


# keep utcnow import referenced for tooling / tests
__all__ = [
    "AdminLogin",
    "TankerAdvance",
    "TankerCreate",
    "TankerOut",
    "TankerPublicOut",
    "TankerQueueOut",
    "ReportOut",
    "ReportStats",
    "ReportStatusChange",
    "UrgencyResult",
    "label_for",
    "utcnow",
]
