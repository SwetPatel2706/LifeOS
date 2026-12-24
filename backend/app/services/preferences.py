"""The Settings screen. The one row of settings is changed through the change log like the rest."""

from typing import Any

from sqlalchemy.orm import Session

from app.errors import DomainError
from app.models import UserSettings
from app.services.changes import Writer


def get(session: Session) -> UserSettings:
    return session.get_one(UserSettings, 1)


def update(session: Session, values: dict[str, Any]) -> int | None:
    row = get(session)
    start = values.get("work_start", row.work_start)
    if values.get("work_end", row.work_end) <= start:
        raise DomainError("Working hours must end after they start.")
    writer = Writer(session)
    writer.update(row, **values)
    return writer.commit("Changed settings")
