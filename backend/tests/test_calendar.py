from datetime import datetime, timedelta

import pytest
from sqlalchemy import select

from app.models import Event
from app.services import clock
from tests.test_tasks import add, titles, today
from tests.test_undo import undo


def add_event(client, title="Lecture", start="2030-01-07T10:00", end="2030-01-07T11:00", **fields):
    body = {"title": title, "start_at": start, "end_at": end, **fields}
    response = client.post("/api/events", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def show(client, start="2030-01-07", end="2030-01-08"):
    body = client.get("/api/calendar", params={"start": start, "end": end}).json()
    return [item["title"] for item in body["events"]], [item["title"] for item in body["tasks"]]


def next_slot(client, kind, item_id):
    response = client.get("/api/calendar/next-slot", params={"kind": kind, "id": item_id})
    assert response.status_code == 200, response.text
    return response.json()


def test_event_times_are_wall_clock_and_stored_in_utc(client, session):
    event_id = add_event(client, location="Room 204")["id"]
    event = client.get(f"/api/events/{event_id}").json()
    assert (event["start_at"], event["location"]) == ("2030-01-07T10:00:00", "Room 204")
    assert session.scalars(select(Event)).one().start_at == datetime.fromisoformat(
        "2030-01-07T04:30:00+00:00"
    )


@pytest.mark.parametrize(
    "body",
    [
        {"title": " "},
        {"end_at": "2030-01-07T10:00"},
        {"end_at": "2030-01-07T09:00"},
        {"end_at": None},
        {"start_at": "2030-01-07T10:00Z"},
        {"colour": "red"},
    ],
)
def test_invalid_events_are_rejected(client, body):
    valid = {"title": "A", "start_at": "2030-01-07T10:00", "end_at": "2030-01-07T11:00"}
    assert client.post("/api/events", json=valid | body).status_code == 422
    event_id = add_event(client)["id"]
    assert client.patch(f"/api/events/{event_id}", json=body).status_code == 422


def test_unknown_event(client):
    assert client.get("/api/events/99").status_code == 404
    assert client.delete("/api/events/99").status_code == 404


def test_range_includes_what_reaches_into_it(client):
    add_event(client, "overnight", "2030-01-06T23:00", "2030-01-07T01:00")
    add_event(client, "ends at midnight", "2030-01-06T22:00", "2030-01-07T00:00")
    add_event(client, "next day", "2030-01-08T00:00", "2030-01-08T01:00")
    add(client, "late task", planned_date="2030-01-06", start_time="23:30")
    add(client, "timed", planned_date="2030-01-07", start_time="23:30")
    add(client, "anytime", planned_date="2030-01-07")
    assert show(client) == (["overnight"], ["late task", "timed"])


def test_range_is_limited(client):
    for end in ("2030-01-07", "2031-01-07"):
        response = client.get("/api/calendar", params={"start": "2030-01-07", "end": end})
        assert response.status_code == 422


def test_undo_for_events(client):
    made = add_event(client)
    url = f"/api/events/{made['id']}"
    times = {"start_at": "2030-01-07T12:00", "end_at": "2030-01-07T13:00"}
    moved = client.patch(url, json=times).json()
    change = client.get("/api/activity").json()[0]["items"][0]["fields"][0]
    assert (change["before"], change["after"]) == ("2030-01-07T10:00:00", "2030-01-07T12:00:00")

    deleted = client.delete(url).json()
    assert show(client) == ([], [])
    assert undo(client, deleted["change_set_id"]).status_code == 204
    assert undo(client, moved["change_set_id"]).status_code == 204
    assert client.get(url).json()["start_at"] == "2030-01-07T10:00:00"
    # Back to how it was created, so this is not "changed since".
    assert undo(client, made["change_set_id"]).status_code == 204
    assert show(client) == ([], [])


def test_undoing_a_move_after_another_move_asks_first(client):
    url = f"/api/events/{add_event(client)['id']}"
    first = client.patch(url, json={"end_at": "2030-01-07T12:00"}).json()
    client.patch(url, json={"end_at": "2030-01-07T13:00"})
    assert undo(client, first["change_set_id"]).json()["code"] == "changed_since"


def test_unchanged_event_is_not_logged(client):
    url = f"/api/events/{add_event(client)['id']}"
    assert client.patch(url, json={"end_at": "2030-01-07T11:00"}).json()["change_set_id"] is None


def test_conflicts(client):
    add_event(client, "Review")
    assert add_event(client, "After", "2030-01-07T11:00", "2030-01-07T12:00")["conflicts"] == []
    task = add(client, "Essay", planned_date="2030-01-07", start_time="09:30")
    assert task["conflicts"] == [{"title": "Review", "minutes": 30}]
    url = f"/api/tasks/{task['id']}"
    assert client.patch(url, json={"title": "Essay 2"}).json()["conflicts"] == []
    assert len(client.patch(url, json={"duration_min": 120}).json()["conflicts"]) == 2
    # A finished task takes no time.
    client.patch(url, json={"status": "done"})
    clash = add_event(client, "Early", "2030-01-07T09:00", "2030-01-07T10:00")
    assert clash["conflicts"] == []


def test_next_slot(client):
    add_event(client, "Review")
    add_event(client, "Seminar", "2030-01-07T11:30", "2030-01-07T12:00")
    task = add(client, "Essay", planned_date="2030-01-07", start_time="10:30")["id"]
    assert next_slot(client, "task", task) == {
        "start": "2030-01-07T12:00:00",
        "end": "2030-01-07T13:00:00",
    }
    late = add_event(client, "Late", "2030-01-07T20:30", "2030-01-07T22:00")["id"]
    assert next_slot(client, "event", late)["start"] == "2030-01-08T09:00:00"
    long = add_event(client, "Trip", "2030-01-10T00:00", "2030-01-10T20:00")["id"]
    assert next_slot(client, "event", long) is None


def test_next_slot_is_never_in_the_past(client, monkeypatch):
    task = add(client, "Essay", planned_date="2026-01-05", start_time="10:00")["id"]
    monkeypatch.setattr(clock, "local_now", lambda _: datetime(2026, 1, 6, 9, 50, 12))
    assert next_slot(client, "task", task)["start"] == "2026-01-06T10:00:00"


def test_next_slot_needs_a_time(client):
    task = add(client)["id"]
    params = {"kind": "task", "id": task}
    assert client.get("/api/calendar/next-slot", params=params).status_code == 422


def test_missed_and_unscheduled_views(client):
    now = today(client)
    yesterday = str(now - timedelta(days=1))
    parent = add(client, "missed", planned_date=yesterday)["id"]
    add(client, "missed at a time", planned_date=yesterday, start_time="10:00")
    add(client, "overdue", planned_date=yesterday, due_date=yesterday)
    add(client, "someday")
    add(client, "step", parent_id=parent)
    assert titles(client, view="missed") == ["missed", "missed at a time"]
    assert titles(client, view="unscheduled") == ["overdue", "missed", "someday"]


def test_meta_has_working_hours(client):
    meta = client.get("/api/meta").json()
    assert meta["working_days"] == [1, 2, 3, 4, 5, 6, 7]
    assert (meta["work_start"], meta["work_end"]) == ("09:00:00", "21:00:00")
