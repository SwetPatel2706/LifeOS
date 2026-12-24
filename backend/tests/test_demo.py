from datetime import datetime, timedelta

import pytest

from app.demo import seed
from app.services import calendar, clock


@pytest.mark.parametrize("hour", ["00:05", "09:00", "13:40", "18:25", "22:50", "23:59"])
def test_the_sample_data_works_at_any_time_of_day(client, session, monkeypatch, hour):
    at = datetime.fromisoformat(f"2030-01-07T{hour}")
    monkeypatch.setattr(clock, "local_now", lambda session: at)
    seed(session)

    assert len(client.get("/api/lists").json()) == 4
    assert len(client.get("/api/tasks?view=today").json()) == 5
    attention = [task["title"] for task in client.get("/api/tasks?view=attention").json()]
    assert attention == ["Submit lab record", "Return library books"]
    assert {entry["actor"] for entry in client.get("/api/activity").json()} == {"user", "ai"}
    assert client.get("/api/reminders").json()[0]["title"] == "Write literature survey"
    # Nothing overlaps, in the past or in the week ahead.
    days = calendar.day_range(at.date() - timedelta(days=1), at.date() + timedelta(days=7))
    slots = [block.slot for block in calendar.busy(session, *days)]
    assert all(a.end <= b.start for a, b in zip(slots, slots[1:], strict=False))
