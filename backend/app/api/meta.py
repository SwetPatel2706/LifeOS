from fastapi import APIRouter

from app.db import SessionDep
from app.schemas import Meta
from app.services import calendar, clock, tasks

router = APIRouter(prefix="/api")


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/meta")
def meta(session: SessionDep) -> Meta:
    hours = calendar.work_hours(session)
    return Meta(
        timezone=str(clock.timezone(session)),
        today=clock.local_now(session).date(),
        counts=tasks.view_counts(session),
        working_days=sorted(hours.days),
        work_start=hours.start,
        work_end=hours.end,
    )
