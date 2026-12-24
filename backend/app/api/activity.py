from typing import Literal

from fastapi import APIRouter

from app.db import SessionDep
from app.schemas import ActivityEntry, UndoIn
from app.services import activity, undo

router = APIRouter(prefix="/api/activity")


@router.get("")
def index(session: SessionDep, actor: Literal["user", "ai"] | None = None) -> list[ActivityEntry]:
    return activity.recent(session, actor)


@router.post("/{change_set_id}/undo", status_code=204)
def revert(change_set_id: int, body: UndoIn, session: SessionDep) -> None:
    undo.undo(session, change_set_id, force=body.force)
