from __future__ import annotations

import logging
import uuid
from io import BytesIO

import httpx
from PIL import Image, ImageOps, UnidentifiedImageError

from . import config

logger = logging.getLogger("paani.storage")

ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}


class InvalidImageError(ValueError):
    pass


def process_image(raw: bytes) -> bytes:
    """Validate, re-orient, resize and re-encode uploaded photos as JPEG.

    Re-encoding strips EXIF metadata (including GPS) and keeps files small.
    """
    if not raw:
        raise InvalidImageError("The photo is empty.")
    if len(raw) > config.MAX_UPLOAD_BYTES:
        raise InvalidImageError("The photo is too large (max 6 MB).")
    try:
        with Image.open(BytesIO(raw)) as image:
            if image.format not in ALLOWED_FORMATS:
                raise InvalidImageError("Please upload a JPG, PNG or WEBP photo.")
            image = ImageOps.exif_transpose(image)
            if image.mode in ("RGBA", "LA", "P"):
                background = Image.new("RGB", image.size, (255, 255, 255))
                converted = image.convert("RGBA")
                background.paste(converted, mask=converted.getchannel("A"))
                image = background
            elif image.mode != "RGB":
                image = image.convert("RGB")
            image.thumbnail((config.MAX_IMAGE_EDGE, config.MAX_IMAGE_EDGE))
            out = BytesIO()
            image.save(out, format="JPEG", quality=config.JPEG_QUALITY, optimize=True)
            return out.getvalue()
    except InvalidImageError:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise InvalidImageError("We couldn't read that image. Please upload a JPG, PNG or WEBP photo.") from exc


def _save_local(image_bytes: bytes) -> str:
    filename = f"{uuid.uuid4().hex}.jpg"
    target = config.UPLOAD_DIR / filename
    target.write_bytes(image_bytes)
    return f"/uploads/{filename}"


def _save_supabase(image_bytes: bytes) -> str:
    path = f"{uuid.uuid4().hex}.jpg"
    upload_url = f"{config.SUPABASE_URL}/storage/v1/object/{config.SUPABASE_BUCKET}/{path}"
    key = config.SUPABASE_SERVICE_KEY
    headers = {
        "apikey": key,
        "Content-Type": "image/jpeg",
        "x-upsert": "true",
        "cache-control": "max-age=31536000",
    }
    # Legacy service_role keys are JWTs and also go in Authorization.
    # New secret keys (sb_secret_...) are opaque and must only be sent in `apikey`.
    if key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {key}"
    with httpx.Client(timeout=30) as client:
        response = client.post(upload_url, headers=headers, content=image_bytes)
    if response.status_code >= 300:
        raise RuntimeError(f"Supabase upload failed ({response.status_code}): {response.text[:200]}")
    return f"{config.SUPABASE_URL}/storage/v1/object/public/{config.SUPABASE_BUCKET}/{path}"


def save_photo(image_bytes: bytes) -> str:
    """Store a processed JPEG and return its URL (relative for local, absolute for Supabase)."""
    if config.STORAGE_BACKEND == "supabase":
        try:
            return _save_supabase(image_bytes)
        except Exception as exc:  # noqa: BLE001 - stay reliable, fall back to local disk
            logger.warning("Supabase upload failed, falling back to local storage: %s", exc)
    return _save_local(image_bytes)
