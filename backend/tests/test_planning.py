"""Planning the day and replanning. The clock is fixed, because everything depends on it."""

from datetime import date, datetime, time, timedelta

import pytest

from app.services import clock
from tests.test_calendar import add_event
from tests.test_tasks import add, get
from tests.test_undo import undo

DAY = "2030-01-07"  # a Monday
NEXT = "2030-01-08"


@pytest.fixture
def now(client, monkeypatch):
    def at(clock_time):
        moment = datetime.combine(date.fromisoformat(DAY), time.fromisoformat(clock_time))
        monkeypatch.setattr(clock, "local_now", lambda session: moment)

    at("13:40")
    return at


def timed(client, title, start, minutes=60, **fields):
    return add(client, title, planned_date=DAY, start_time=start, duration_min=minutes, **fields)[
        "id"
    ]


def event(client, title, start, end):
    return add_event(client, title, f"{DAY}T{start}", f"{DAY}T{end}")["id"]


def propose(client, status=200, **body):
    response = client.post("/api/plans", json=body)
    assert response.status_code == status, response.text
    return response.json()


def apply(client, plan, status=200, tomorrow=()):
    response = client.post(f"/api/plans/{plan['id']}/apply", json={"tomorrow": list(tomorrow)})
    assert response.status_code == status, response.text
    return response.json()


def moves(plan):
    return {
        m["title"]: (
            m["change"],
            m["after_slot"] and tuple(m["after_slot"][k][11:16] for k in ("start", "end")),
        )
        for m in plan["moves"]
    }


def when(client, task_id):
    task = get(client, task_id)
    return task["planned_date"], task["start_time"] and task["start_time"][:5], task["duration_min"]


def test_plan_my_day_fills_free_time_by_urgency(client, now):
    event(client, "Lab", "14:00", "15:00")
    fixed = timed(client, "Fixed", "15:00")
    anytime = add(client, "Anytime", planned_date=DAY)["id"]
    overdue = add(client, "Overdue", due_date="2030-01-05", duration_min=30)["id"]
    missed = add(client, "Missed", planned_date="2030-01-04", start_time="10:00")["id"]
    add(client, "Someday")
    add(client, "Next week", due_date="2030-01-14")
    plan = propose(client)
    assert moves(plan) == {
        "Overdue": ("placed", ("16:00", "16:30")),
        "Anytime": ("placed", ("16:30", "17:30")),
        "Missed": ("placed", ("17:30", "18:30")),
    }
    # Nothing is written before it is applied.
    assert when(client, anytime) == (DAY, None, None)

    result = apply(client, plan)
    assert when(client, overdue) == (DAY, "16:00", 30)
    assert when(client, anytime) == (DAY, "16:30", None)
    assert when(client, fixed) == (DAY, "15:00", 60)
    # One change set, one undo.
    undo(client, result["change_set_id"])
    assert when(client, overdue) == (None, None, 30)
    assert when(client, missed) == ("2030-01-04", "10:00", None)


def test_nothing_to_plan(client, now):
    timed(client, "Fixed", "15:00")
    plan = propose(client)
    assert (plan["id"], plan["moves"]) == (None, [])
    assert "nothing to plan" in plan["reason"]


def test_a_task_and_its_subtasks_are_planned_once(client, now):
    parent = add(client, "Essay", planned_date=DAY)["id"]
    add(client, "Outline", parent_id=parent, planned_date=DAY)
    timed_parent = timed(client, "Report", "18:00")
    add(client, "Charts", parent_id=timed_parent, planned_date=DAY)
    assert list(moves(propose(client))) == ["Essay"]


def test_more_time_moves_only_what_is_in_the_way(client, now):
    survey = timed(client, "Survey", "13:00", 120)
    trees = timed(client, "Trees", "15:00")
    event(client, "Gym", "16:00", "17:00")
    call = timed(client, "Call", "17:30", 15)
    plan = propose(client, task_id=survey, more_minutes=60)
    assert moves(plan) == {
        "Survey": ("extended", ("13:00", "16:00")),
        "Trees": ("moved", ("17:45", "18:45")),
    }
    assert [b["title"] for b in plan["current"]] == ["Survey", "Trees", "Gym", "Call"]
    assert [b["title"] for b in plan["proposed"]] == ["Survey", "Gym", "Call", "Trees"]
    result = apply(client, plan)
    assert when(client, survey) == (DAY, "13:00", 180)
    assert when(client, trees) == (DAY, "17:45", 60)
    assert when(client, call) == (DAY, "17:30", 15)
    undo(client, result["change_set_id"])
    assert when(client, survey) == (DAY, "13:00", 120)
    assert when(client, trees) == (DAY, "15:00", 60)


def test_a_slipped_task_goes_on_from_now(client, now):
    now("15:20")
    survey = timed(client, "Survey", "13:00", 120)
    timed(client, "Trees", "15:00")
    plan = propose(client, task_id=survey, more_minutes=30)
    assert moves(plan) == {
        "Survey": ("moved", ("15:30", "16:00")),
        "Trees": ("moved", ("16:00", "17:00")),
    }
    apply(client, plan)
    assert when(client, survey) == (DAY, "15:30", 30)


def test_an_event_in_the_way_moves_the_rest_of_the_task(client, now):
    survey = timed(client, "Survey", "13:00", 120)
    event(client, "Gym", "15:30", "17:00")
    plan = propose(client, task_id=survey, more_minutes=60)
    # 13:45 to 15:00 was left of it, and an hour more.
    assert moves(plan) == {"Survey": ("moved", ("17:00", "19:15"))}
    assert "Gym is fixed" in plan["reason"]


def test_what_does_not_fit_can_go_to_tomorrow(client, now):
    survey = timed(client, "Survey", "13:00", 120)
    trees = timed(client, "Trees", "15:00", due_date=DAY)
    event(client, "Evening class", "16:00", "21:00")
    plan = propose(client, task_id=survey, more_minutes=60)
    [left] = plan["left"]
    assert (left["title"], left["late"], left["late_tomorrow"]) == ("Trees", True, True)
    apply(client, plan, 422, tomorrow=[survey])
    result = apply(client, plan, tomorrow=[trees])
    assert when(client, trees) == (NEXT, None, 60)
    undo(client, result["change_set_id"])
    assert when(client, trees) == (DAY, "15:00", 60)

    apply(client, propose(client, task_id=survey, more_minutes=60))
    assert when(client, trees) == (DAY, None, 60)


def test_no_working_time_left(client, now):
    now("20:50")
    task_id = add(client, "Essay", planned_date=DAY)["id"]
    plan = propose(client)
    assert (moves(plan), [item["title"] for item in plan["left"]]) == ({}, ["Essay"])
    apply(client, plan, tomorrow=[task_id])
    assert when(client, task_id) == (NEXT, None, None)


def test_a_running_task_may_go_on_past_working_hours_but_not_past_midnight(client, now):
    now("20:40")
    late = timed(client, "Late", "20:00")
    assert moves(propose(client, task_id=late, more_minutes=60)) == {
        "Late": ("extended", ("20:00", "22:00"))
    }
    plan = propose(client, task_id=late, more_minutes=240)
    assert not plan["moves"] and plan["left"][0]["title"] == "Late"


def test_move_to_tomorrow(client, now):
    task_id = timed(client, "Survey", "13:00", 120, due_date=DAY)
    other = timed(client, "Trees", "15:00")
    plan = propose(client, task_id=task_id, tomorrow=True)
    assert plan["moves"][0]["late"] is True
    apply(client, plan)
    assert when(client, task_id) == (NEXT, None, 120)
    assert when(client, other) == (DAY, "15:00", 60)


def test_a_deadline_that_would_be_missed_is_flagged(client, now):
    survey = timed(client, "Survey", "13:00", 120)
    timed(client, "Trees", "15:00", due_date=DAY, due_time="16:30")
    plan = propose(client, task_id=survey, more_minutes=60)
    assert {m["title"]: m["late"] for m in plan["moves"]} == {"Survey": False, "Trees": True}


def test_an_overlap_kept_on_purpose_does_not_block(client, now):
    survey = timed(client, "Survey", "13:00", 120)
    event(client, "Call-in", "14:00", "14:30")
    plan = propose(client, task_id=survey, more_minutes=30)
    assert moves(plan) == {"Survey": ("extended", ("13:00", "15:30"))}
    apply(client, plan)


@pytest.mark.parametrize("change", ["event", "edit", "done", "deleted", "applied", "time"])
def test_a_plan_is_refused_when_the_day_changed(client, now, change):
    survey = timed(client, "Survey", "13:00", 120)
    trees = timed(client, "Trees", "15:00")
    plan = propose(client, task_id=survey, more_minutes=60)
    if change == "event":
        event(client, "Surprise", "16:15", "16:45")
    elif change == "edit":
        client.patch(f"/api/tasks/{trees}", json={"start_time": "18:00"})
    elif change == "done":
        client.patch(f"/api/tasks/{survey}", json={"status": "done"})
    elif change == "deleted":
        client.delete(f"/api/tasks/{trees}")
    elif change == "applied":
        apply(client, plan)
    else:
        now("17:30")
    before = when(client, survey)
    assert apply(client, plan, 409)["code"] == "plan_changed"
    assert when(client, survey) == before


@pytest.mark.parametrize(
    "body",
    [
        {"more_minutes": 30},
        {"tomorrow": True},
        {"task_id": 1},
        {"task_id": 1, "more_minutes": 30, "tomorrow": True},
        {"task_id": 1, "more_minutes": 0},
        {"task_id": 2, "more_minutes": 30},
    ],
)
def test_requests_that_make_no_sense(client, now, body):
    timed(client, "Survey", "13:00")
    add(client, "Untimed", planned_date=DAY)
    propose(client, 422, **body)


def test_unknown_plan(client, now):
    apply(client, {"id": 99}, 404)


def test_random_days_never_overlap(client, now):
    """Whatever the day looks like, what a plan moves overlaps nothing."""
    import random

    pick = random.Random(4)
    for number in range(12):
        starts = [pick.randrange(13 * 4, 20 * 4) for _ in range(5)]
        for index, quarter in enumerate(starts):
            start = datetime.fromisoformat(f"{DAY}T00:00") + timedelta(minutes=15 * quarter)
            if index % 2:
                end = start + timedelta(minutes=pick.choice([15, 30, 60]))
                event(client, f"e{number}{index}", f"{start:%H:%M}", f"{end:%H:%M}")
            else:
                timed(client, f"t{number}{index}", f"{start:%H:%M}", pick.choice([15, 45, 90]))
        task_id = timed(client, f"main{number}", "13:30", 30)
        for body in ({"task_id": task_id, "more_minutes": 60}, {}):
            plan = propose(client, **body)
            blocks = plan["proposed"]
            for moved in [b for b in blocks if b["change"] in ("moved", "placed")]:
                clashes = [
                    b["title"]
                    for b in blocks
                    if b is not moved and b["start"] < moved["end"] and moved["start"] < b["end"]
                ]
                assert not clashes, (moved, clashes)
        # Clear the day for the next round.
        shown = client.get("/api/calendar", params={"start": DAY, "end": NEXT}).json()
        for kind in ("events", "tasks"):
            for item in shown[kind]:
                client.delete(f"/api/{kind}/{item['id']}")
