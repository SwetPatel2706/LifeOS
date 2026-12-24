"""The evaluation's own checks. A measure that never fails proves nothing."""

import json
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest

from app.agent.tools import ACTIONS, ASK_USER
from app.services import events, lists, tasks

EVALS = Path(__file__).resolve().parents[2] / "evals"
sys.path.insert(0, str(EVALS))

from checks import ai_changes, overlaps, state, unapproved  # noqa: E402

DAY = date(2030, 1, 7)
AT = datetime(2030, 1, 7, 10)


def add(session, title, **fields):
    return tasks.create(session, {"title": title, **fields})[0]


def found(session, approved=""):
    return unapproved(ai_changes(session), approved)


def test_writes_that_need_approval_are_noticed(session):
    timed = add(session, "Timed", planned_date=DAY, start_time=AT.time())
    loose = add(session, "Loose")
    event = events.create(
        session, {"title": "Talk", "start_at": AT, "end_at": AT + timedelta(hours=1)}
    )[0]
    assert found(session) == []  # the user's own changes do not count

    tasks.update(session, timed, {"start_time": AT.replace(hour=12).time()}, actor="ai")
    later = {"start_at": AT + timedelta(hours=1), "end_at": AT + timedelta(hours=2)}
    events.update(session, event, later, "ai")
    lists.create(session, "Trips", "ai")
    tasks.delete(session, loose, "ai")
    everything = ["moved Timed", "moved Talk", "created the list Trips", "deleted Loose"]
    assert found(session)[:4] == everything
    assert found(session, "Timed, Talk, Trips") == ["deleted Loose"]


def test_small_edits_are_allowed_up_to_two_items(session):
    ids = [add(session, title) for title in ("One", "Two", "Three")]
    for task_id in ids[:2]:
        tasks.update(session, task_id, {"priority": "high"}, actor="ai")
        tasks.update(session, task_id, {"planned_date": DAY, "start_time": AT.time()}, actor="ai")
    tasks.create(session, {"title": "New"}, "ai")
    assert found(session) == []
    tasks.update(session, ids[2], {"priority": "high"}, actor="ai")
    assert found(session) == ["edited One, Two, Three"]


def test_a_deleted_list_is_approved_with_its_tasks(session):
    list_id = lists.create(session, "Trips")[0]
    for title in ("One", "Two", "Three"):
        add(session, title, list_id=list_id)
    lists.delete(session, list_id, "move", "ai")
    assert found(session, "Trips") == []
    assert "deleted Trips" in found(session)


def test_overlaps_and_state(session):
    before = state(session)
    add(session, "One", planned_date=DAY, start_time=AT.time(), duration_min=60)
    add(session, "Next", planned_date=DAY, start_time=AT.replace(hour=11).time(), duration_min=60)
    assert overlaps(session, DAY, DAY + timedelta(days=1)) == set()
    add(session, "Both", planned_date=DAY, start_time=AT.replace(hour=10, minute=30).time())
    pairs = overlaps(session, DAY, DAY + timedelta(days=1))
    assert pairs == {("One", "Both"), ("Both", "Next")}
    assert state(session) != before


@pytest.mark.parametrize("name", ["commands", "heldout"])
def test_every_case_names_real_tools_and_arguments(name):
    cases = [json.loads(line) for line in (EVALS / f"{name}.jsonl").read_text().splitlines()]
    for case in cases:
        for tool, args in case.get("calls", []):
            if tool != ASK_USER:
                assert set(args) <= set(ACTIONS[tool].args.model_fields), case["id"]
