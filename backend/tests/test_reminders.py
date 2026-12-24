from datetime import datetime

import pytest

from app.services import clock

DAY = "2030-01-07"


@pytest.fixture
def at(monkeypatch):
    """Sets the clock. It starts at 10:00."""

    def set_clock(moment: str):
        value = datetime.fromisoformat(moment)
        monkeypatch.setattr(clock, "local_now", lambda session: value)

    set_clock(f"{DAY}T10:00")
    return set_clock


def make(client, path, **body) -> int:
    response = client.post(f"/api/{path}", json=body)
    assert response.status_code == 201, response.json()
    return response.json()["id"]


def task(client, **fields) -> int:
    return make(client, "tasks", **({"title": "Essay"} | fields))


def event(client, start=f"{DAY}T12:00", end=f"{DAY}T13:00", **fields) -> int:
    return make(client, "events", title="Exam", start_at=start, end_at=end, **fields)


def shown(client) -> list[dict]:
    return client.get("/api/reminders").json()


def times(client) -> list[str]:
    return [row["remind_at"][:16] for row in shown(client)]


def undo_last(client):
    change = client.get("/api/activity").json()[0]["id"]
    assert client.post(f"/api/activity/{change}/undo", json={}).status_code == 204


@pytest.mark.parametrize(
    ("fields", "expected"),
    [
        ({"planned_date": DAY, "start_time": "14:00"}, f"{DAY}T13:45"),
        # Too close for the default, so at the start itself.
        ({"planned_date": DAY, "start_time": "10:10"}, f"{DAY}T10:10"),
        ({"planned_date": "2030-01-08"}, "2030-01-08T09:00"),
        ({"due_date": "2030-01-09"}, "2030-01-09T09:00"),
        ({"due_date": "2030-01-09", "due_time": "17:00"}, "2030-01-09T16:45"),
        ({"planned_date": "2030-01-08", "due_date": "2030-01-09"}, "2030-01-08T09:00"),
    ],
)
def test_default_time(client, at, fields, expected):
    make(client, "reminders", task_id=task(client, **fields))
    assert times(client) == [expected]


@pytest.mark.parametrize("fields", [{}, {"planned_date": DAY}, {"due_date": "2030-01-01"}])
def test_without_a_usable_default_it_asks_for_a_time(client, at, fields):
    task_id = task(client, **fields)
    refused = client.post("/api/reminders", json={"task_id": task_id})
    assert (refused.status_code, refused.json()["code"]) == (422, "choose_time")
    make(client, "reminders", task_id=task_id, remind_at=f"{DAY}T18:30")
    make(client, "reminders", task_id=task_id, remind_at=f"{DAY}T19:00")
    assert times(client) == [f"{DAY}T19:00"]


def test_the_default_comes_from_settings(client, at):
    client.patch("/api/settings", json={"default_reminder_min": 60, "work_start": "08:00"})
    event(client, remind=True)
    make(client, "reminders", task_id=task(client, planned_date="2030-01-08"))
    assert times(client) == [f"{DAY}T11:00", "2030-01-08T08:00"]


def test_an_event_and_its_reminder_are_one_change(client, at):
    event(client, remind=True)
    assert [row["title"] for row in shown(client)] == ["Exam"]
    undo_last(client)
    assert shown(client) == []


def test_a_past_event_cannot_have_a_reminder(client, at):
    body = {"title": "x", "start_at": f"{DAY}T08:00", "end_at": f"{DAY}T09:00", "remind": True}
    assert client.post("/api/events", json=body).status_code == 422
    assert client.get("/api/activity").json() == []


def test_it_is_new_once_and_again_after_a_snooze(client, at):
    event_id = event(client, remind=True)
    [row] = shown(client)
    assert (row["due"], row["new"], row["event_id"]) == (False, False, event_id)
    at(f"{DAY}T11:45")
    [row] = shown(client)
    assert (row["due"], row["new"]) == (True, True)
    client.post("/api/reminders/shown", json={"ids": [row["id"]]})
    [row] = shown(client)
    assert (row["due"], row["new"]) == (True, False)

    client.post(f"/api/reminders/{row['id']}/snooze", json={"until": "10min"})
    [row] = shown(client)
    assert (row["due"], row["snoozed"], row["remind_at"][:16]) == (False, True, f"{DAY}T11:55")
    at(f"{DAY}T11:55")
    assert shown(client)[0]["new"]


def test_popping_up_does_not_count_as_a_change(client, at):
    event(client, remind=True)
    at(f"{DAY}T11:50")
    client.post("/api/reminders/shown", json={"ids": [shown(client)[0]["id"]]})
    assert len(client.get("/api/activity").json()) == 1
    undo_last(client)  # without asking first


@pytest.mark.parametrize(
    ("until", "expected"),
    [("10min", f"{DAY}T12:10"), ("1hour", f"{DAY}T13:00"), ("tomorrow", "2030-01-08T09:00")],
)
def test_snooze_and_undo(client, at, until, expected):
    event(client, remind=True)
    at(f"{DAY}T12:00")
    reminder = shown(client)[0]["id"]
    client.post(f"/api/reminders/{reminder}/snooze", json={"until": until})
    assert times(client) == [expected]
    undo_last(client)
    assert times(client) == [f"{DAY}T11:45"]


def test_done_completes_the_task_and_undo_brings_both_back(client, at):
    task_id = task(client, planned_date=DAY, start_time="14:00")
    reminder = make(client, "reminders", task_id=task_id)
    assert client.post(f"/api/reminders/{reminder}/done", json={}).status_code == 200
    assert client.get(f"/api/tasks/{task_id}").json()["status"] == "done"
    assert shown(client) == []
    undo_last(client)
    assert client.get(f"/api/tasks/{task_id}").json()["status"] == "todo"
    assert len(shown(client)) == 1


def test_done_asks_about_unfinished_subtasks(client, at):
    task_id = task(client, planned_date=DAY, start_time="14:00")
    child = task(client, parent_id=task_id)
    make(client, "reminders", task_id=child, remind_at=f"{DAY}T12:00")
    reminder = make(client, "reminders", task_id=task_id)
    refused = client.post(f"/api/reminders/{reminder}/done", json={})
    assert refused.json()["code"] == "open_subtasks"
    client.post(f"/api/reminders/{reminder}/done", json={"complete_subtasks": True})
    assert shown(client) == []


def test_done_on_an_event_only_closes_the_reminder(client, at):
    event_id = event(client, remind=True)
    client.post(f"/api/reminders/{shown(client)[0]['id']}/done", json={})
    assert shown(client) == []
    assert client.get(f"/api/events/{event_id}").status_code == 200


def test_reopening_a_task_does_not_bring_its_reminder_back(client, at):
    task_id = task(client, planned_date=DAY, start_time="14:00")
    make(client, "reminders", task_id=task_id)
    for status in ("done", "todo"):
        client.patch(f"/api/tasks/{task_id}", json={"status": status})
    assert shown(client) == []


@pytest.mark.parametrize(
    ("before", "patch", "expected"),
    [
        ({"start_time": "14:00"}, {"start_time": "16:30"}, f"{DAY}T16:15"),
        ({"start_time": "14:00"}, {"planned_date": "2030-01-09"}, "2030-01-09T13:45"),
        # A time given or taken away has no amount to move by, so only the day counts.
        ({"start_time": "14:00"}, {"start_time": None}, f"{DAY}T13:45"),
        ({"start_time": "14:00"}, {"planned_date": None}, f"{DAY}T13:45"),
        ({"start_time": "14:00"}, {"title": "Report"}, f"{DAY}T13:45"),
    ],
)
def test_it_moves_with_its_task(client, at, before, patch, expected):
    task_id = task(client, planned_date=DAY, **before)
    make(client, "reminders", task_id=task_id)
    client.patch(f"/api/tasks/{task_id}", json=patch)
    assert times(client) == [expected]
    undo_last(client)
    assert times(client) == [f"{DAY}T13:45"]


def test_a_deadline_moves_it_only_while_no_day_is_planned(client, at):
    task_id = task(client, due_date="2030-01-09")
    make(client, "reminders", task_id=task_id)
    client.patch(f"/api/tasks/{task_id}", json={"due_date": "2030-01-10"})
    assert times(client) == ["2030-01-10T09:00"]
    client.patch(f"/api/tasks/{task_id}", json={"planned_date": "2030-01-08"})
    client.patch(f"/api/tasks/{task_id}", json={"due_date": "2030-01-12"})
    assert times(client) == ["2030-01-10T09:00"]


def test_it_moves_with_its_event_and_uses_the_new_title(client, at):
    event_id = event(client, remind=True)
    body = {"title": "Viva", "start_at": f"{DAY}T15:00", "end_at": f"{DAY}T16:00"}
    client.patch(f"/api/events/{event_id}", json=body)
    [row] = shown(client)
    assert (row["title"], row["remind_at"][:16]) == ("Viva", f"{DAY}T14:45")


def test_it_moves_with_an_applied_plan(client, at):
    task_id = task(client, planned_date=DAY, start_time="09:00", duration_min=30)
    make(client, "reminders", task_id=task_id, remind_at=f"{DAY}T10:05")
    plan = client.post("/api/plans", json={"task_id": task_id, "tomorrow": True}).json()
    client.post(f"/api/plans/{plan['id']}/apply", json={})
    assert times(client) == ["2030-01-08T10:05"]


def test_deleting_the_item_hides_its_reminder_until_undone(client, at):
    event_id = event(client, remind=True)
    client.delete(f"/api/events/{event_id}")
    assert shown(client) == []
    undo_last(client)
    assert len(shown(client)) == 1


def test_remove_a_reminder_and_undo(client, at):
    event(client, remind=True)
    reminder = shown(client)[0]["id"]
    client.delete(f"/api/reminders/{reminder}")
    assert shown(client) == []
    assert client.post(f"/api/reminders/{reminder}/done", json={}).status_code == 404
    undo_last(client)
    assert len(shown(client)) == 1


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"task_id": 1, "event_id": 1},
        {"task_id": 1, "remind_at": "2020-01-01T10:00"},
        {"task_id": 1, "remind_at": "2030-01-08T10:00Z"},
    ],
)
def test_bad_reminders_are_refused(client, at, body):
    task(client)
    event(client)
    assert client.post("/api/reminders", json=body).status_code == 422


def test_settings_are_saved_logged_and_undone(client):
    first = client.get("/api/settings").json()
    client.patch("/api/settings", json={"working_days": [3, 1, 1], "ask_every_change": True})
    saved = client.get("/api/settings").json()
    assert (saved["working_days"], saved["ask_every_change"]) == ([1, 3], True)
    assert client.get("/api/meta").json()["working_days"] == [1, 3]
    [entry] = client.get("/api/activity").json()
    assert {(f["field"], f["after"]) for f in entry["items"][0]["fields"]} == {
        ("working_days", "Mon, Wed"),
        ("ask_every_change", "on"),
    }
    client.patch("/api/settings", json={"work_end": "18:00"})
    # A later change to another setting is kept, without asking.
    assert client.post(f"/api/activity/{entry['id']}/undo", json={}).status_code == 204
    assert client.get("/api/settings").json() == first | {"work_end": "18:00:00"}


@pytest.mark.parametrize(
    "body",
    [
        {"working_days": []},
        {"working_days": [8]},
        {"working_days": None},
        {"work_end": "08:00"},
        {"work_start": "21:00"},
        {"default_reminder_min": -1},
        {"timezone": "UTC"},
    ],
)
def test_bad_settings_are_refused(client, body):
    assert client.patch("/api/settings", json=body).status_code == 422
