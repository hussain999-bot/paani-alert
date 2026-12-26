from __future__ import annotations

import base64
import json
import logging
import re

import httpx

from . import config
from .schemas import UrgencyResult, label_for

logger = logging.getLogger("paani.ai")

ALLOWED_CATEGORIES = {"leak", "flooding", "no_water", "overflow", "other"}

SYSTEM_PROMPT = (
    "You are the triage assistant for Paani Alert, a civic reporting service for water problems "
    "in Karachi. You rate how urgently a municipal team should respond to a citizen report. "
    "Judge public safety risk, scale of water waste or flooding, danger to people/vehicles/buildings, "
    "and the visual evidence. Be practical and consistent."
)

USER_PROMPT = (
    "Look at the attached photo from a citizen report and return ONLY a JSON object with these keys:\n"
    '- "urgency": integer 1-5 (1 = minor nuisance, 2 = low, 3 = notable, 4 = serious, 5 = emergency / major flooding or danger to life)\n'
    '- "category": one of "leak", "flooding", "no_water", "overflow", "other"\n'
    '- "reason": a short explanation (max 30 words) of what you see and why it matters\n'
    '- "confidence": number between 0 and 1 for how clear the photo is\n'
    "If the photo is unclear or unrelated, choose a low confidence and keep urgency conservative."
)

RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "urgency": {"type": "INTEGER"},
        "category": {"type": "STRING"},
        "reason": {"type": "STRING"},
        "confidence": {"type": "NUMBER"},
    },
    "required": ["urgency", "category", "reason", "confidence"],
}

FALLBACK_URGENCY = {
    "flooding": (5, "Automatic estimate: flooding blocks streets and can endanger people — treat as urgent until reviewed."),
    "no_water": (4, "Automatic estimate: no water reported for a community — high priority until reviewed."),
    "leak": (3, "Automatic estimate: a leaking pipe wastes water and can worsen — needs inspection."),
    "overflow": (3, "Automatic estimate: overflowing water risks flooding and waste — needs inspection."),
}


def fallback_result(report_type: str) -> UrgencyResult:
    score, reason = FALLBACK_URGENCY.get(report_type, (2, "Automatic estimate based on the report type."))
    category = report_type if report_type in ALLOWED_CATEGORIES else "other"
    return UrgencyResult(urgency=score, category=category, reason=reason, confidence=0.4)


def _extract_json(text: str) -> dict:
    text = text.strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, flags=re.DOTALL)
        if not match:
            raise ValueError("Gemini response did not contain JSON")
        return json.loads(match.group(0))


def analyze_photo(
    image_bytes: bytes,
    report_type: str,
    description: str | None = None,
) -> UrgencyResult:
    """Call Gemini Vision and coerce the answer into a validated UrgencyResult."""
    if not config.AI_ENABLED:
        raise RuntimeError("Gemini is not configured")

    prompt = (
        f"Citizen report type: {report_type}\n"
        f"Citizen description: {description or '(none provided)'}\n\n"
        f"{USER_PROMPT}"
    )
    payload = {
        "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"inline_data": {"mime_type": "image/jpeg", "data": base64.b64encode(image_bytes).decode("ascii")}},
                    {"text": prompt},
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
            "responseSchema": RESPONSE_SCHEMA,
        },
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{config.GEMINI_MODEL}:generateContent"

    with httpx.Client(timeout=config.GEMINI_TIMEOUT_SECONDS) as client:
        response = client.post(
            url,
            headers={"x-goog-api-key": config.GEMINI_API_KEY, "content-type": "application/json"},
            json=payload,
        )
    if response.status_code >= 400:
        raise RuntimeError(f"Gemini HTTP {response.status_code}: {response.text[:300]}")

    data = response.json()
    candidates = data.get("candidates") or []
    if not candidates:
        raise RuntimeError("Gemini returned no candidates (possibly blocked content)")
    parts = candidates[0].get("content", {}).get("parts") or []
    text = "".join(part.get("text", "") for part in parts)
    if not text.strip():
        raise RuntimeError("Gemini returned an empty response")

    raw = _extract_json(text)
    score = int(round(float(raw.get("urgency", 3))))
    score = max(1, min(5, score))
    category = str(raw.get("category", "other")).strip().lower()
    if category not in ALLOWED_CATEGORIES:
        category = "other"
    reason = " ".join(str(raw.get("reason", "")).split())[:400] or "AI rated urgency from the photo."
    try:
        confidence = max(0.0, min(1.0, float(raw.get("confidence", 0.6))))
    except (TypeError, ValueError):
        confidence = 0.6
    return UrgencyResult(urgency=score, category=category, reason=reason, confidence=confidence)


def analyze_report_task(report_id: int, image_bytes: bytes) -> None:
    """Background task: rate urgency with Gemini, or fall back to a rule-based estimate."""
    from .database import SessionLocal
    from .models import Report, utcnow

    with SessionLocal() as db:
        report = db.get(Report, report_id)
        if report is None:
            return
        try:
            if not config.AI_ENABLED:
                raise RuntimeError("Gemini not configured")
            result = analyze_photo(image_bytes, report.type, report.description)
            report.urgency_score = result.urgency
            report.urgency_label = label_for(result.urgency)
            report.urgency_reason = result.reason
            report.ai_status = "done"
        except Exception as exc:  # noqa: BLE001 - AI must never break reporting
            logger.warning("AI urgency fallback for report %s: %s", report_id, exc)
            result = fallback_result(report.type)
            report.urgency_score = result.urgency
            report.urgency_label = label_for(result.urgency)
            report.urgency_reason = result.reason
            report.ai_status = "fallback"
        report.updated_at = utcnow()
        db.commit()
