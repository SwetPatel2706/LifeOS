"""The user's words against the dates the model chose."""

from datetime import date, datetime

import pytest

from app.agent.graph.dates import correction, named_days, wrong_days
from app.services import clock
from tests.test_assistant import chat  # noqa: F401
from tests.test_tasks import add

THURSDAY = date(2026, 12, 24)


@pytest.mark.parametrize(
    ("words", "days"),
    [
        ("Gym on Tuesday", ["2026-12-29"]),
        ("gym on tues, and call Ravi TOMORROW", ["2026-12-25", "2026-12-29"]),
        ("gym on wendesday", ["2026-12-30"]),
        ("pay fees tomorow", ["2026-12-25"]),
        ("quiz the day after tomorrow", ["2026-12-26"]),
        ("fees by 29 December", ["2026-12-29"]),
        ("fees by the 3rd of Jan", ["2027-01-03"]),
        ("fees by Dec 29th", ["2026-12-29"]),
        ("kal gym jana hai", ["2026-12-25"]),
        ("party on Thursday", ["2026-12-24", "2026-12-31"]),
        ("gym next Tuesday", ["2026-12-29", "2027-01-05"]),
        ("gift due in 3 days", ["2026-12-27"]),
        ("gift due in a couple of days", ["2026-12-26"]),
        ("gift due a week from today", ["2026-12-31"]),
        ("3 din baad exam hai", ["2026-12-27"]),
        ("report due in two weeks, start Monday", ["2026-12-28", "2027-01-07"]),
        ("pack the day before Tuesday", ["2026-12-28"]),
        ("pack two days before 2 January", ["2026-12-31"]),
        ("rest the day after Tuesday", ["2026-12-30"]),
        ("remind me the day before my exam on Tuesday", ["2026-12-28", "2026-12-29"]),
        ("exam on Tuesday, remind me the evening before", ["2026-12-28", "2026-12-29"]),
        # Nothing to compare with.
        ("add milk", []),
        ("gym every Tuesday", []),
        ("gym on Tuesday next week", []),
        ("move Friday's quiz two days later", []),
        ("move Friday's quiz by 2 days", []),
        ("study for 3 days", []),
        ("may I have 3 more", []),
        ("buy a sun hat", []),
        ("plan the holiday someday", []),
    ],
)
def test_days_in_the_words(words, days):
    assert [str(day) for day in sorted(named_days(words, THURSDAY))] == days


def test_a_range_only_has_to_include_the_day():
    named = named_days("what is on Tuesday", THURSDAY)
    assert wrong_days({"start": "2026-12-24", "end": "2026-12-31"}, named) == {}
    assert wrong_days({"start": "2027-01-05", "end": "2027-01-05"}, named)


@pytest.fixture
def thursday(monkeypatch):
    monkeypatch.setattr(clock, "local_now", lambda session: datetime(2026, 12, 24, 10))


def script(first, second=None):
    """The scripted model reads its calls from the message, so the user's words are a title."""
    lines = [f'call create_task {{"title": "Gym on Tuesday", "due_date": "{first}"}}']
    if second:
        lines += ["then", f'call create_task {{"title": "Gym on Tuesday", "due_date": "{second}"}}']
    return "\n".join(lines)


def test_a_wrong_day_goes_back_and_the_right_one_runs(client, chat, thursday):  # noqa: F811
    chat.say(script("2027-01-05", "2026-12-29"))
    assert chat.results[0]["error"].endswith("Call create_task again with due_date=2026-12-29.")
    assert chat.results[1]["item"]["due_date"] == "2026-12-29"
    assert len(client.get("/api/tasks?view=all").json()) == 1


def test_the_same_day_again_is_for_the_user_to_decide(client, chat, thursday):  # noqa: F811
    chat.say(script("2026-12-30", "2026-12-30"))
    assert "error" in chat.results[0]
    assert '"tuesday" is Tuesday 2026-12-29' in chat.waiting[0]["note"]
    assert client.get("/api/tasks?view=all").json() == []
    chat.answer(approved=True)
    assert chat.results[1]["item"]["due_date"] == "2026-12-30"


def test_the_time_is_kept_in_the_right_date():
    named = named_days("remind me on Tuesday", THURSDAY)
    wrong = {"planned_date": "2027-01-05", "remind_at": "2027-01-05T08:00"}
    assert correction("create_task", wrong, named).endswith(
        "with planned_date=2026-12-29, remind_at=2026-12-29T08:00."
    )


def test_a_right_day_runs_at_once(client, chat, thursday):  # noqa: F811
    chat.say(script("2026-12-29"))
    assert chat.results[0]["item"]["due_date"] == "2026-12-29"


def test_a_wrong_day_is_never_shown_for_approval(client, chat, thursday):  # noqa: F811
    task = add(client, "Report", planned_date="2026-12-25", start_time="10:00")["id"]
    move = f'call update_task {{"task_id": {task}, "description": "for Tuesday", "planned_date": '
    chat.say(f'{move}"2027-01-05"}}\nthen\n{move}"2026-12-29"}}')
    assert "error" in chat.results[0]
    after = {line["field"]: line["after"] for line in chat.waiting[0]["fields"]}
    assert after["planned_date"] == "2026-12-29"
