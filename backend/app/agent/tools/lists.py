from typing import Any, Literal

from pydantic import Field
from sqlalchemy.orm import Session

from app.agent.tools.base import ACTOR, Action, Args, Preview, count, difference
from app.schemas import ListName
from app.services import lists


def overview(session: Session) -> list[dict[str, Any]]:
    return [
        {"id": row.id, "name": row.name, "open_tasks": open_count}
        for row, open_count, _ in lists.overview(session)
    ]


def _written(verb: str, list_id: int, name: str, change_set_id: int | None) -> dict[str, Any]:
    item = {"id": list_id, "title": name}
    return {"action": verb, "kind": "list", "item": item, "change_set_id": change_set_id}


class ListLists(Args):
    pass


class CreateList(Args):
    name: ListName


def create_list(session: Session, args: CreateList) -> dict[str, Any]:
    list_id, change_set_id = lists.create(session, args.name, ACTOR)
    return _written("created", list_id, args.name, change_set_id)


def preview_create(session: Session, args: CreateList) -> Preview:
    return Preview("create", "list", args.name, significant=True)


class RenameList(Args):
    list_id: int
    name: ListName


def rename_list(session: Session, args: RenameList) -> dict[str, Any]:
    change_set_id = lists.rename(session, args.list_id, args.name, ACTOR)
    return _written("updated", args.list_id, args.name, change_set_id)


def preview_rename(session: Session, args: RenameList) -> Preview:
    row = lists.get(session, args.list_id)
    fields = difference({"name": row.name}, {"name": args.name})
    return Preview("edit", "list", row.name, fields, touches={("list", row.id)})


class DeleteList(Args):
    list_id: int
    tasks: Literal["move", "delete"] = Field(
        "move", description="move its tasks to Inbox, or delete them only if the user said so."
    )


def delete_list(session: Session, args: DeleteList) -> dict[str, Any]:
    name = lists.get(session, args.list_id).name
    change_set_id = lists.delete(session, args.list_id, args.tasks, ACTOR)
    return _written("deleted", args.list_id, name, change_set_id)


def preview_delete(session: Session, args: DeleteList) -> Preview:
    row = lists.get(session, args.list_id)
    total = next(total for other, _, total in lists.overview(session) if other.id == row.id)
    outcome = "will be deleted too" if args.tasks == "delete" else "will move to Inbox"
    note = f"{count(total, 'task')} {outcome}" if total else "It has no tasks"
    return Preview("delete", "list", row.name, note=note, significant=True)


ACTIONS = [
    Action(
        "list_lists",
        "The task lists and their ids.",
        ListLists,
        lambda session, args: {"lists": overview(session)},
    ),  # fmt: skip
    Action(
        "create_list",
        "Create a list. The app asks the user to approve. Prefer an existing list.",
        CreateList,
        create_list,
        preview_create,
    ),
    Action("rename_list", "Rename a list.", RenameList, rename_list, preview_rename),
    Action(
        "delete_list",
        "Delete a list. The app asks the user to confirm.",
        DeleteList,
        delete_list,
        preview_delete,
    ),
]
