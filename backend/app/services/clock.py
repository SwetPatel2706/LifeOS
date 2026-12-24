"""Dates and times are read in the user's timezone."""

from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy.orm import Session

from app.models import UserSettings


def timezone(session: Session) -> ZoneInfo:
    return ZoneInfo(session.get_one(UserSettings, 1).timezone)


def local_now(session: Session) -> datetime:
    """Wall-clock time where the user is, without tzinfo so it compares with stored dates."""
    return datetime.now(timezone(session)).replace(tzinfo=None)
