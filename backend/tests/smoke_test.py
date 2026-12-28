"""End-to-end API smoke test. Run: .venv\\Scripts\\python.exe tests\\smoke_test.py"""

from __future__ import annotations

import os
import shutil
import sys
from io import BytesIO
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND))
TEST_DATA = BACKEND / "data" / "smoke"
TEST_UPLOADS = TEST_DATA / "uploads"
shutil.rmtree(TEST_DATA, ignore_errors=True)
TEST_UPLOADS.mkdir(parents=True, exist_ok=True)

os.environ["DATABASE_URL"] = f"sqlite:///{(TEST_DATA / 'smoke.db').as_posix()}"
os.environ["UPLOAD_DIR"] = str(TEST_UPLOADS)
os.environ["ADMIN_PASSCODE"] = "test-pass"
os.environ["GEMINI_API_KEY"] = ""
os.environ["SUPABASE_URL"] = ""
os.environ["SUPABASE_SERVICE_KEY"] = ""

from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from app.main import app  # noqa: E402


def make_png() -> bytes:
    img = Image.new("RGB", (640, 480), (30, 110, 160))
    buf = BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def main() -> None:
    with TestClient(app) as client:
        health = client.get("/api/health")
        assert health.status_code == 200 and health.json()["status"] == "ok", health.text
        print("health:", health.json())

        # --- Create report with photo ---
        files = {"photo": ("flood.png", make_png(), "image/png")}
        data = {
            "type": "flooding",
            "description": "Test flooding outside my house",
            "address": "Test Road, Karachi",
            "lat": "24.9",
            "lng": "67.1",
        }
        created = client.post("/api/reports", data=data, files=files)
        assert created.status_code == 201, created.text
        report = created.json()
        report_id = report["id"]
        assert report["status"] == "new"
        assert report["photo_url"].startswith("/uploads/") and report["photo_url"].endswith(".jpg")
        assert report["photo_url"].split("/")[-1] not in ("", "flood.png"), "photo should be re-encoded as JPEG"
        print("report created:", report_id, report["photo_url"])

        # TestClient runs background tasks before returning, so urgency should be resolved by now.
        detail = client.get(f"/api/reports/{report_id}").json()
        assert detail["ai_status"] == "fallback", detail
        assert detail["urgency_score"] == 5 and detail["urgency_label"] == "Critical", detail
        assert len(detail["updates"]) == 1
        print("AI fallback urgency:", detail["urgency_score"], detail["urgency_label"])

        # Photo is served
        photo = client.get(report["photo_url"])
        assert photo.status_code == 200 and photo.headers["content-type"] == "image/jpeg", photo.status_code
        assert Image.open(BytesIO(photo.content)).format == "JPEG"

        # Validation: bad file rejected
        bad = client.post(
            "/api/reports",
            data={**data, "type": "leak"},
            files={"photo": ("notes.txt", b"not an image", "text/plain")},
        )
        assert bad.status_code == 422, bad.text

        # List + stats + filters
        listing = client.get("/api/reports").json()
        assert any(r["id"] == report_id for r in listing)
        stats = client.get("/api/reports/stats").json()
        assert stats == {"total": 1, "new": 1, "in_progress": 0, "fixed": 0}, stats

        # --- Tanker queue ---
        payload = {"name": "Test User", "phone": "0300-1234567", "address": "Block 1, Gulshan", "lat": 24.92, "lng": 67.09}
        t1 = client.post("/api/tankers", json=payload)
        assert t1.status_code == 201, t1.text
        t1 = t1.json()
        assert (t1["token"], t1["position"], t1["eta_minutes"]) == (1, 1, 25), t1
        assert not ({"name", "phone", "address", "notes", "lat", "lng"} & set(t1)), t1
        payload["name"] = "Second User"
        t2 = client.post("/api/tankers", json=payload).json()
        assert (t2["token"], t2["position"], t2["eta_minutes"]) == (2, 2, 50), t2
        print("tanker queue:", t1["token"], t1["position"], "|", t2["token"], t2["position"])

        # --- Admin auth ---
        assert client.patch(f"/api/admin/reports/{report_id}/status", json={"status": "in_progress"}).status_code == 401
        assert client.post("/api/admin/login", json={"passcode": "wrong"}).status_code == 401
        assert client.post("/api/admin/login", json={"passcode": "test-pass"}).status_code == 200
        headers = {"X-Admin-Passcode": "test-pass"}

        # --- Report status transitions ---
        moved = client.patch(
            f"/api/admin/reports/{report_id}/status",
            json={"status": "in_progress", "note": "Team on the way"},
            headers=headers,
        )
        assert moved.status_code == 200, moved.text
        moved = moved.json()
        assert moved["status"] == "in_progress" and len(moved["updates"]) == 2
        assert moved["updates"][-1]["note"] == "Team on the way"
        again = client.patch(f"/api/admin/reports/{report_id}/status", json={"status": "in_progress"}, headers=headers)
        assert again.status_code == 409, again.text

        # --- Tanker admin flow + queue recalculation ---
        listed = client.get("/api/admin/tankers", headers=headers).json()
        assert len(listed) == 2 and listed[0]["phone"] == "03001234567", listed
        dispatched = client.patch(f"/api/admin/tankers/{t1['id']}/status", json={"status": "dispatched"}, headers=headers)
        assert dispatched.status_code == 200
        dispatched = dispatched.json()
        assert dispatched["status"] == "dispatched" and dispatched["position"] is None and dispatched["dispatched_at"]
        second = client.get(f"/api/tankers/{t2['id']}").json()
        assert (second["position"], second["eta_minutes"], second["queue_length"]) == (1, 25, 1), second
        assert "phone" not in second and "address" not in second and "name" not in second, second
        delivered = client.patch(f"/api/admin/tankers/{t1['id']}/status", json={"status": "delivered"}, headers=headers)
        assert delivered.status_code == 200 and delivered.json()["delivered_at"]
        conflict = client.patch(f"/api/admin/tankers/{t1['id']}/status", json={"status": "cancelled"}, headers=headers)
        assert conflict.status_code == 409, conflict.text
        assert client.post("/api/tankers", json={**payload, "phone": "12"}).status_code == 422

    print("ALL SMOKE TESTS PASSED")


if __name__ == "__main__":
    try:
        main()
    finally:
        shutil.rmtree(TEST_DATA, ignore_errors=True)
