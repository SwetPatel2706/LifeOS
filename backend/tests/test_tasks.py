from datetime import date, datetime, time, timedelta

import pytest

from app.models import Task
from app.services import clock, tasks


def add(client, title="Task", **fields):
    response = client.post("/api/tasks", json={"title": title, **fields})
    assert response.status_code == 201, response.text
    return response.json()


def get(client, task_id):
    return client.get(f"/api/tasks/{task_id}").json()


def titles(client, **params):
    return [task["title"] for task in client.get("/api/tasks", params=params).json()]


def today(client):
    return date.fromisoformat(client.get("/api/meta").json()["today"])


def inbox_id(client):
    return client.get("/api/lists").json()[0]["id"]


def test_a_title_is_enough(client):
    task = get(client, add(client, "  Buy milk  ")["id"])
    assert task["title"] == "Buy milk"
    assert task["list_id"] == inbox_id(client)
    assert (task["status"], task["priority"], task["due_date"]) == ("todo", "none", None)


@pytest.mark.parametrize(
    "body",
    [
        {"title": "   "},
        {"title": "x", "due_time": "10:00"},
        {"title": "x", "start_time": "10:00"},
        {"title": "x", "duration_min": 0},
        {"title": "x", "priority": "urgent"},
        {"title": "x", "unknown": 1},
    ],
)
def test_invalid_input_is_rejected(client, body):
    assert client.post("/api/tasks", json=body).status_code == 422
    assert client.get("/api/activity").json() == []


def test_unknown_list_and_task(client):
    assert client.post("/api/tasks", json={"title": "x", "list_id": 999}).status_code == 404
    assert client.get("/api/tasks/999").status_code == 404
    assert client.patch("/api/tasks/999", json={"title": "y"}).status_code == 404


def test_clearing_a_date_clears_its_time(client):
    task_id = add(client, due_date="2026-01-05", due_time="10:00")["id"]
    client.patch(f"/api/tasks/{task_id}", json={"due_date": None})
    assert get(client, task_id)["due_time"] is None


def test_title_cannot_be_cleared(client):
    task_id = add(client)["id"]
    assert client.patch(f"/api/tasks/{task_id}", json={"title": None}).status_code == 422


def test_unchanged_edit_is_not_logged(client):
    task_id = add(client, "Same")["id"]
    response = client.patch(f"/api/tasks/{task_id}", json={"title": "Same"})
    assert response.json()["change_set_id"] is None
    assert len(client.get("/api/activity").json()) == 1


def test_subtasks_are_one_level_and_follow_their_task(client):
    other = client.post("/api/lists", json={"name": "College"}).json()["id"]
    parent = add(client, "Essay")["id"]
    child = add(client, "Outline", parent_id=parent)["id"]
    nested = client.post("/api/tasks", json={"title": "no", "parent_id": child})
    assert nested.status_code == 422
    assert client.patch(f"/api/tasks/{child}", json={"list_id": other}).status_code == 422

    client.patch(f"/api/tasks/{parent}", json={"list_id": other})
    assert get(client, child)["list_id"] == other
    assert titles(client, list_id=other) == ["Essay"]
    assert get(client, parent)["subtasks_total"] == 1


def test_completing_a_task_with_open_subtasks_asks_first(client):
    parent = add(client, "Essay")["id"]
    child = add(client, "Outline", parent_id=parent)["id"]

    asked = client.patch(f"/api/tasks/{parent}", json={"status": "done"})
    assert (asked.status_code, asked.json()["code"], asked.json()["count"]) == (
        409,
        "open_subtasks",
        1,
    )
    assert get(client, parent)["status"] == "todo"

    client.patch(f"/api/tasks/{parent}", json={"status": "done", "complete_subtasks": False})
    assert (get(client, parent)["status"], get(client, child)["status"]) == ("done", "todo")


def test_completing_with_subtasks(client):
    parent = add(client, "Essay")["id"]
    child = add(client, "Outline", parent_id=parent)["id"]
    client.patch(f"/api/tasks/{parent}", json={"status": "done", "complete_subtasks": True})
    assert get(client, child)["completed_at"] is not None
    assert titles(client, view="completed") == ["Outline", "Essay"]
    assert titles(client, view="all") == ["Essay"]


def test_deleting_a_task_takes_its_subtasks(client):
    parent = add(client, "Essay")["id"]
    child = add(client, "Outline", parent_id=parent)["id"]
    client.delete(f"/api/tasks/{parent}")
    assert client.get(f"/api/tasks/{child}").status_code == 404
    assert titles(client, view="all") == []


def test_smart_views(client):
    now = today(client)
    add(client, "late", due_date=str(now - timedelta(days=1)))
    add(client, "due today", due_date=str(now))
    add(client, "later", due_date=str(now + timedelta(days=3)))
    add(client, "planned", planned_date=str(now))
    add(client, "someday")

    assert titles(client, view="overdue") == ["late"]
    assert titles(client, view="upcoming") == ["later"]
    assert titles(client, view="today") == ["planned"]
    # By due date, undated last, oldest first.
    assert titles(client, view="all") == ["late", "due today", "later", "planned", "someday"]
    assert client.get("/api/meta").json()["counts"] == {"today": 1, "upcoming": 1, "overdue": 1}


def test_search_treats_wildcards_as_text(client):
    add(client, "Read 50% of the book")
    add(client, "Buy a book")
    assert titles(client, q="BOOK") == ["Read 50% of the book", "Buy a book"]
    assert titles(client, q="%") == ["Read 50% of the book"]


@pytest.mark.parametrize(
    ("due_date", "due_time", "at", "expected"),
    [
        (date(2026, 1, 5), None, datetime(2026, 1, 5, 23, 59), False),
        (date(2026, 1, 5), None, datetime(2026, 1, 6, 0, 0), True),
        (date(2026, 1, 5), time(17, 0), datetime(2026, 1, 5, 16, 59), False),
        (date(2026, 1, 5), time(17, 0), datetime(2026, 1, 5, 17, 1), True),
        (None, None, datetime(2026, 1, 5), False),
    ],
)
def test_overdue(due_date, due_time, at, expected):
    task = Task(status="todo", due_date=due_date, due_time=due_time)
    assert tasks.is_overdue(task, at) is expected


def test_overdue_filter_matches_the_rule_around_midnight(client, session, monkeypatch):
    add(client, "yesterday", due_date="2026-01-05")
    add(client, "timed", due_date="2026-01-06", due_time="00:30")
    for at, expected in [
        (datetime(2026, 1, 5, 23, 59), []),
        (datetime(2026, 1, 6, 0, 0), ["yesterday"]),
        (datetime(2026, 1, 6, 0, 31), ["yesterday", "timed"]),
    ]:
        monkeypatch.setattr(clock, "local_now", lambda _, at=at: at)
        assert [task.title for task in tasks.find(session, view="overdue")] == expected


def test_inbox_is_fixed(client):
    inbox = inbox_id(client)
    assert client.patch(f"/api/lists/{inbox}", json={"name": "Other"}).status_code == 422
    assert client.delete(f"/api/lists/{inbox}").status_code == 422


@pytest.mark.parametrize(("choice", "left"), [("move", ["Essay"]), ("delete", [])])
def test_deleting_a_list(client, choice, left):
    college = client.post("/api/lists", json={"name": "College"}).json()["id"]
    add(client, "Essay", list_id=college)
    assert client.get("/api/lists").json()[1]["total_count"] == 1

    client.delete(f"/api/lists/{college}", params={"tasks": choice})
    assert [row["name"] for row in client.get("/api/lists").json()] == ["Inbox"]
    assert titles(client, list_id=inbox_id(client)) == left


def test_attention_is_what_is_pending_but_not_planned_today(client):
    now = today(client)
    day = {n: str(now + timedelta(days=n)) for n in range(-2, 4)}
    add(client, "overdue", due_date=day[-1])
    add(client, "missed", planned_date=day[-1])
    add(client, "missed, due later", planned_date=day[-1], due_date=day[3])
    add(client, "due today", due_date=day[0])
    add(client, "due in two days", due_date=day[2])
    add(client, "due in three days", due_date=day[3])
    add(client, "due soon but planned", due_date=day[2], planned_date=day[1])
    add(client, "overdue but planned today", due_date=day[-1], planned_date=day[0])
    add(client, "someday")
    finished = add(client, "finished", due_date=day[-1])["id"]
    client.patch(f"/api/tasks/{finished}", json={"status": "done"})
    assert titles(client, view="attention") == [
        "overdue",
        "due today",
        "due in two days",
        "missed, due later",
        "missed",
    ]
