from typing import Literal

from fastapi import APIRouter

from app.db import SessionDep
from app.schemas import ListIn, ListOut, Written
from app.services import lists

router = APIRouter(prefix="/api/lists")


@router.get("")
def index(session: SessionDep) -> list[ListOut]:
    return [
        ListOut(
            id=row.id,
            name=row.name,
            is_inbox=row.is_inbox,
            open_count=open_count,
            total_count=total,
        )
        for row, open_count, total in lists.overview(session)
    ]


@router.post("", status_code=201)
def create(body: ListIn, session: SessionDep) -> Written:
    list_id, change_set_id = lists.create(session, body.name)
    return Written(id=list_id, change_set_id=change_set_id)


@router.patch("/{list_id}")
def rename(list_id: int, body: ListIn, session: SessionDep) -> Written:
    return Written(id=list_id, change_set_id=lists.rename(session, list_id, body.name))


@router.delete("/{list_id}")
def delete(list_id: int, session: SessionDep, tasks: Literal["move", "delete"] = "move") -> Written:
    return Written(id=list_id, change_set_id=lists.delete(session, list_id, tasks))
