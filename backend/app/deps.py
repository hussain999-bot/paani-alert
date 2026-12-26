from __future__ import annotations

import hmac

from fastapi import Header, HTTPException

from . import config

DEV_DEFAULT_PASSCODE = "paani-admin"


def require_admin(x_admin_passcode: str | None = Header(default=None)) -> None:
    if not x_admin_passcode or not hmac.compare_digest(x_admin_passcode, config.ADMIN_PASSCODE):
        raise HTTPException(status_code=401, detail="Invalid admin passcode")
