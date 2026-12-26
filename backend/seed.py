"""Populate Paani Alert with realistic demo data for Karachi.

Usage:
    .venv\\Scripts\\python.exe seed.py          # only seeds when the DB is empty
    .venv\\Scripts\\python.exe seed.py --reset  # wipes reports/tankers and reseeds
"""

from __future__ import annotations

import argparse
import random
import sys
from datetime import timedelta
from io import BytesIO
from pathlib import Path

from dotenv import load_dotenv
from PIL import Image, ImageDraw, ImageFont


def _preload_env_file() -> None:
    """Load --env-file before app.config reads backend/.env and builds the DB engine."""
    if "--env-file" not in sys.argv:
        return
    index = sys.argv.index("--env-file")
    if index + 1 >= len(sys.argv):
        raise SystemExit("--env-file needs a path")
    env_path = Path(sys.argv[index + 1])
    if not env_path.exists():
        raise SystemExit(f"Env file not found: {env_path}")
    load_dotenv(env_path, override=True)


_preload_env_file()

from app import config  # noqa: E402
from app.database import Base, SessionLocal, engine  # noqa: E402
from app.models import Report, ReportUpdate, TankerRequest, utcnow  # noqa: E402

TYPE_COLORS = {
    "flooding": ((9, 32, 61), (24, 98, 148), (120, 196, 224)),
    "leak": ((6, 58, 68), (13, 122, 128), (156, 232, 222)),
    "no_water": ((63, 42, 18), (164, 106, 35), (246, 208, 132)),
    "overflow": ((28, 52, 42), (56, 128, 92), (188, 234, 198)),
}
TYPE_TITLES = {
    "flooding": "FLOODED STREET",
    "leak": "WATER LEAK",
    "no_water": "NO WATER SUPPLY",
    "overflow": "OVERFLOWING WATER",
}


def _font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "C:/Windows/Fonts/segoeuib.ttf",
        "C:/Windows/Fonts/arialbd.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    ]
    for candidate in candidates:
        if Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    return ImageFont.load_default()


def make_demo_photo(filename: str, kind: str, location: str, remote: bool = False) -> str:
    """Create a stylized placeholder photo (clearly labelled DEMO) and return its URL."""
    top, bottom, accent = TYPE_COLORS[kind]
    width, height = 1200, 800
    image = Image.new("RGB", (width, height))
    pixels = image.load()
    for y in range(height):
        t = y / (height - 1)
        row = tuple(int(top[c] + (bottom[c] - top[c]) * t) for c in range(3))
        for x in range(width):
            pixels[x, y] = row

    overlay = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    rng = random.Random(f"{kind}:{location}")

    # Water ripples / puddle shapes
    for i in range(9):
        cx = rng.randint(0, width)
        cy = rng.randint(330, height)
        rx = rng.randint(120, 340)
        ry = rng.randint(24, 70)
        alpha = rng.randint(18, 46)
        draw.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=(*accent, alpha))
        draw.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), outline=(*accent, 80), width=3)

    if kind == "flooding":
        # Rain streaks
        for _ in range(180):
            x = rng.randint(0, width)
            y = rng.randint(0, height - 120)
            length = rng.randint(30, 90)
            draw.line((x, y, x - 10, y + length), fill=(220, 240, 255, rng.randint(25, 70)), width=2)

    # Ground line / kerb for context
    draw.rectangle((0, 560, width, 800), fill=(8, 18, 28, 60))

    # Labels
    title_font = _font(64)
    small_font = _font(30)
    tag_font = _font(24)

    draw.rounded_rectangle((48, 48, 330, 104), radius=28, fill=(0, 0, 0, 120))
    draw.text((76, 60), "DEMO PHOTO", font=tag_font, fill=(255, 255, 255, 220))
    draw.text((64, 560), TYPE_TITLES[kind], font=title_font, fill=(255, 255, 255, 240))
    draw.text((66, 646), location[:52], font=small_font, fill=(235, 245, 255, 220))
    draw.text((66, 700), "Paani Alert sample report (not a real photo)", font=tag_font, fill=(220, 235, 245, 160))

    image = Image.alpha_composite(image.convert("RGBA"), overlay).convert("RGB")
    if remote:
        from app.storage import _save_supabase

        buffer = BytesIO()
        image.save(buffer, format="JPEG", quality=82, optimize=True)
        return _save_supabase(buffer.getvalue())
    target = config.UPLOAD_DIR / filename
    image.save(target, format="JPEG", quality=82, optimize=True)
    return f"/uploads/{filename}"


DEMO_REPORTS = [
    {
        "type": "flooding",
        "description": "Knee-deep water after last night's rain. Bikes and cars are stuck and shops are closed.",
        "address": "Nipa Chowrangi, Gulshan-e-Iqbal",
        "lat": 24.9202,
        "lng": 67.0899,
        "status": "new",
        "urgency": 5,
        "reason": "Deep standing water covering a main intersection with vehicles trapped — immediate pumping needed.",
        "ai_status": "done",
        "hours_ago": 2,
        "updates": [("new", "Report submitted", 0)],
    },
    {
        "type": "flooding",
        "description": "Road is flooded near the nursery flyover. Traffic is crawling and water is entering a school gate.",
        "address": "Shahrah-e-Faisal, near Nursery",
        "lat": 24.8681,
        "lng": 67.0682,
        "status": "in_progress",
        "urgency": 5,
        "reason": "Floodwater on a major artery and reaching a school entrance — high risk to children and traffic.",
        "ai_status": "done",
        "hours_ago": 6,
        "updates": [
            ("new", "Report submitted", 6),
            ("in_progress", "Sindh flood response team dispatched with two pumps.", 4),
        ],
    },
    {
        "type": "leak",
        "description": "Water has been gushing from a broken main line since morning. Half the street is wet.",
        "address": "Block 13D, Gulshan-e-Iqbal",
        "lat": 24.9264,
        "lng": 67.0945,
        "status": "new",
        "urgency": 4,
        "reason": "Large continuous leak from a main line flooding the street and wasting clean water.",
        "ai_status": "done",
        "hours_ago": 3,
        "updates": [("new", "Report submitted", 3)],
    },
    {
        "type": "no_water",
        "description": "No water in the whole block for three days. Families are buying tankers and some wells are dry.",
        "address": "Sector 11-B, North Karachi",
        "lat": 24.9876,
        "lng": 67.0483,
        "status": "in_progress",
        "urgency": 4,
        "reason": "Multi-day outage affecting an entire residential block — high hardship for many households.",
        "ai_status": "done",
        "hours_ago": 26,
        "updates": [
            ("new", "Report submitted", 26),
            ("in_progress", "Complaint forwarded to KW&SB; valve inspection scheduled.", 20),
        ],
    },
    {
        "type": "leak",
        "description": "Freshwater pipeline leaking at the corner of Khayaban-e-Bukhari. It was repaired today.",
        "address": "Khayaban-e-Bukhari, DHA Phase 6",
        "lat": 24.8022,
        "lng": 67.0698,
        "status": "fixed",
        "urgency": 4,
        "reason": "Continuous leak from a main line on a residential street; repaired and verified.",
        "ai_status": "done",
        "hours_ago": 52,
        "updates": [
            ("new", "Report submitted", 52),
            ("in_progress", "Repair crew assigned and pipe section isolated.", 46),
            ("fixed", "Leaking joint replaced and road restored. Verified by DHA maintenance.", 30),
        ],
    },
    {
        "type": "overflow",
        "description": "Sewage manhole overflowing on the street near the park. Bad smell and water pooling.",
        "address": "Clifton Block 2, near Park",
        "lat": 24.8134,
        "lng": 67.0322,
        "status": "fixed",
        "urgency": 3,
        "reason": "Overflowing manhole creating a health hazard and ponding on a residential street. Now cleared.",
        "ai_status": "done",
        "hours_ago": 76,
        "updates": [
            ("new", "Report submitted", 76),
            ("in_progress", "Sewer department informed; suction tanker requested.", 68),
            ("fixed", "Line cleared and area washed. Issue resolved.", 60),
        ],
    },
    {
        "type": "leak",
        "description": "Water dripping from a broken pipeline near Empress Market. Wasting water all day.",
        "address": "Saddar, near Empress Market",
        "lat": 24.8591,
        "lng": 67.0231,
        "status": "in_progress",
        "urgency": 3,
        "reason": "Steady leak on a busy commercial street; moderate waste and slip risk for pedestrians.",
        "ai_status": "done",
        "hours_ago": 20,
        "updates": [
            ("new", "Report submitted", 20),
            ("in_progress", "KW&SB team notified; repair scheduled tonight.", 12),
        ],
    },
    {
        "type": "flooding",
        "description": "Water has collected under the Malir Halt bridge again. Cars are slowing down to pass.",
        "address": "Malir Halt, main road",
        "lat": 24.8935,
        "lng": 67.1778,
        "status": "new",
        "urgency": 4,
        "reason": "Standing water under a low bridge, slowing traffic and risky for small cars and motorcycles.",
        "ai_status": "done",
        "hours_ago": 5,
        "updates": [("new", "Report submitted", 5)],
    },
    {
        "type": "no_water",
        "description": "No water supply in Bihar Colony for two days. Residents are collecting water from a distant tanker.",
        "address": "Bihar Colony, Lyari",
        "lat": 24.8677,
        "lng": 66.9982,
        "status": "in_progress",
        "urgency": 4,
        "reason": "Two-day outage in a dense neighbourhood with limited alternatives — high priority for tanker support.",
        "ai_status": "done",
        "hours_ago": 31,
        "updates": [
            ("new", "Report submitted", 31),
            ("in_progress", "Area verified; one water tanker added to the dispatch list.", 22),
        ],
    },
    {
        "type": "overflow",
        "description": "Water tank overflowing near the market. Clean water running down the street.",
        "address": "Korangi No. 5, main market",
        "lat": 24.8342,
        "lng": 67.1281,
        "status": "new",
        "urgency": 3,
        "reason": "Automatic estimate: overflowing water risks flooding and waste — needs inspection.",
        "ai_status": "fallback",
        "hours_ago": 1,
        "updates": [("new", "Report submitted", 1)],
    },
]

DEMO_TANKERS = [
    {"name": "Ali Raza", "phone": "03001234567", "address": "Block 13D, Gulshan-e-Iqbal", "lat": 24.926, "lng": 67.094, "notes": "2,000 gallon tanker for a family building.", "status": "queued", "hours_ago": 4},
    {"name": "Sana Khan", "phone": "03219876543", "address": "Sector 11-B, North Karachi", "lat": 24.988, "lng": 67.048, "notes": "Urgent — no water for three days.", "status": "queued", "hours_ago": 3},
    {"name": "Bilal Ahmed", "phone": "03335554433", "address": "Bihar Colony, Lyari", "lat": 24.868, "lng": 66.998, "notes": None, "status": "queued", "hours_ago": 2},
    {"name": "Hina Qureshi", "phone": "03451112233", "address": "Korangi No. 5, near market", "lat": 24.834, "lng": 67.128, "notes": "Shared by two houses.", "status": "queued", "hours_ago": 1},
    {"name": "Usman Tariq", "phone": "03127778899", "address": "Clifton Block 2", "lat": 24.813, "lng": 67.032, "notes": None, "status": "dispatched", "hours_ago": 8},
    {"name": "Farah Noor", "phone": "03094445566", "address": "Saddar, near Empress Market", "lat": 24.859, "lng": 67.023, "notes": None, "status": "delivered", "hours_ago": 26},
]


def seed(reset: bool = False, remote: bool = False) -> None:
    if remote:
        if not config.DATABASE_URL.startswith(("postgresql://", "postgresql+psycopg://", "postgres://")):
            raise SystemExit("--remote needs a PostgreSQL DATABASE_URL (use --env-file .env.remote).")
        if config.STORAGE_BACKEND != "supabase":
            raise SystemExit("--remote needs SUPABASE_URL and SUPABASE_SERVICE_KEY (use --env-file .env.remote).")
        from sqlalchemy.engine import make_url

        url = make_url(config.DATABASE_URL)
        print(f"Remote database: {url.host} / {url.database} | photo storage: {config.SUPABASE_BUCKET} @ {config.SUPABASE_URL}")
    Base.metadata.create_all(bind=engine)
    now = utcnow()
    with SessionLocal() as db:
        if reset:
            db.query(ReportUpdate).delete()
            db.query(Report).delete()
            db.query(TankerRequest).delete()
            db.commit()
        if db.query(Report).count() > 0 or db.query(TankerRequest).count() > 0:
            print("Database already has data. Use --reset to replace it.")
            return

        for index, item in enumerate(DEMO_REPORTS, start=1):
            filename = f"seed-{index:02d}-{item['type']}.jpg"
            photo_url = make_demo_photo(filename, item["type"], item["address"], remote=remote)
            created = now - timedelta(hours=item["hours_ago"])
            report = Report(
                type=item["type"],
                description=item["description"],
                photo_url=photo_url,
                lat=item["lat"],
                lng=item["lng"],
                address=item["address"],
                status=item["status"],
                urgency_score=item["urgency"],
                urgency_label={1: "Low", 2: "Medium", 3: "High", 4: "High", 5: "Critical"}[item["urgency"]],
                urgency_reason=item["reason"],
                ai_status=item["ai_status"],
                created_at=created,
                updated_at=created,
            )
            db.add(report)
            db.flush()
            for status, note, hours_ago in item["updates"]:
                db.add(
                    ReportUpdate(
                        report_id=report.id,
                        status=status,
                        note=note,
                        created_at=now - timedelta(hours=hours_ago),
                    )
                )

        for token, item in enumerate(DEMO_TANKERS, start=1):
            created = now - timedelta(hours=item["hours_ago"])
            tanker = TankerRequest(
                token=token,
                name=item["name"],
                phone=item["phone"],
                address=item["address"],
                lat=item["lat"],
                lng=item["lng"],
                notes=item["notes"],
                status=item["status"],
                created_at=created,
                updated_at=created,
                dispatched_at=created + timedelta(hours=1) if item["status"] in ("dispatched", "delivered") else None,
                delivered_at=created + timedelta(hours=3) if item["status"] == "delivered" else None,
            )
            db.add(tanker)

        db.commit()
    print(f"Seeded {len(DEMO_REPORTS)} reports and {len(DEMO_TANKERS)} tanker requests.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed Paani Alert demo data")
    parser.add_argument("--reset", action="store_true", help="Wipe existing reports/tankers first")
    parser.add_argument(
        "--remote",
        action="store_true",
        help="Seed a Supabase Postgres database and upload demo photos to Supabase Storage",
    )
    parser.add_argument("--env-file", help="Load DATABASE_URL / SUPABASE_* from this file (used with --remote)")
    args = parser.parse_args()
    seed(reset=args.reset, remote=args.remote)
