"""LifeOS with sample data, in a database of its own. The real one is never touched.

    cd backend && uv run python -m app.demo [--keep]

Starts afresh each time, or goes on with the last demo with --keep. All of it is made up, and
placed around the current time, so there is always something running, late and still to come.
"""

import argparse
import os
from datetime import datetime, time, timedelta

import uvicorn
from sqlalchemy import create_engine, delete, make_url, text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import get_engine, migrate
from app.models import Change, ChangeSet
from app.services import clock, events, lists, reminders, tasks

NAME = "lifeos_demo"


def seed(session: Session) -> None:
    """Fills an empty database."""
    at = clock.local_now(session)
    today = at.date()
    start = at.replace(minute=at.minute // 15 * 15, second=0, microsecond=0)

    def day(offset: int):
        return today + timedelta(days=offset)

    def task(title: str, list_id: int, **fields) -> int:
        return tasks.create(session, {"title": title, "list_id": list_id, **fields})[0]

    def event(title: str, begin: datetime, minutes: int, location: str = "") -> int:
        end = begin + timedelta(minutes=minutes)
        values = {"title": title, "location": location, "start_at": begin, "end_at": end}
        return events.create(session, values)[0]

    def near(minutes: int, length: int) -> dict | None:
        """A time that many minutes from now, unless it is not today any more."""
        begin = start + timedelta(minutes=minutes)
        if begin.date() != today or (begin + timedelta(minutes=length)).date() != today:
            return None
        return {"planned_date": today, "start_time": begin.time(), "duration_min": length}

    inbox = lists.inbox(session).id
    college, project, personal = (
        lists.create(session, name)[0] for name in ("College", "Final Year Project", "Personal")
    )

    # Today, around now. Near midnight those that do not fit the day have no time.
    anytime = {"planned_date": today}
    slipped = near(-120, 60)
    task("Revise binary trees", college, priority="medium", **(slipped or anytime))
    current = task(
        "Write literature survey", project, priority="high", **(near(-15, 60) or anytime)
    )
    later = task("Practise SQL joins", college, **(near(180, 60) or anytime))
    task("Buy groceries", personal, **anytime, duration_min=30)
    task("Reply to the hostel office", personal, **anytime, duration_min=15)
    if near(75, 60):
        event("Project meeting", start + timedelta(minutes=75), 60, "Room 204")

    # Needs attention.
    task("Submit lab record", college, priority="high", due_date=day(-1))
    task("Return library books", personal, due_date=day(1), duration_min=30)

    # The days ahead.
    report = task(
        "Project report draft",
        project,
        priority="high",
        due_date=day(6),
        due_time=time(17),
        description="Introduction, survey and design chapters.",
    )
    for title in ("Introduction", "Literature survey", "Design chapter"):
        child = task(title, project, parent_id=report)
        if title == "Introduction":
            tasks.update(session, child, {"status": "done"})
    task(
        "Prepare viva slides",
        project,
        planned_date=day(2),
        start_time=time(15),
        duration_min=90,
        due_date=day(9),
    )
    task("Maths assignment 3", college, due_date=day(4), duration_min=120)
    task("Pay exam fee", inbox, priority="medium", due_date=day(5))
    task("Look into internships", inbox)
    call = task("Call home", personal, planned_date=day(1), start_time=time(19), duration_min=30)
    for offset, title, begin, minutes, room in (
        (-1, "DBMS lecture", time(9), 60, "Room 204"),
        (1, "Operating systems lecture", time(10), 60, "Room 101"),
        (1, "DBMS lab", time(14), 120, "Lab 3"),
        (2, "DBMS lecture", time(9), 60, "Room 204"),
        (3, "Project review", time(11), 60, "Seminar hall"),
        (4, "Operating systems lecture", time(10), 60, "Room 101"),
    ):
        event(title, datetime.combine(day(offset), begin), minutes, room)
    for title, list_id in (("Register for the workshop", college), ("Set up the repo", project)):
        tasks.update(session, task(title, list_id), {"status": "done"})

    # The history starts here, with a few changes to look at and undo.
    session.execute(delete(Change))
    session.execute(delete(ChangeSet))
    session.commit()
    tasks.update(session, call, {"start_time": time(20)})
    tasks.create(session, {"title": "Book train tickets", "due_date": day(8)}, "ai")
    # One pops up within two minutes of the start, the others show under the bell.
    soon = at.replace(second=0, microsecond=0) + timedelta(minutes=2)
    reminders.set_for(session, soon, task_id=current)
    reminders.set_for(session, task_id=call)
    if tasks.get(session, later).start_time:
        reminders.set_for(session, task_id=later, actor="ai")


def main() -> None:
    parser = argparse.ArgumentParser(description="LifeOS with sample data")
    parser.add_argument("--keep", action="store_true", help="go on with the last demo")
    parser.add_argument("--port", type=int, default=8000)
    options = parser.parse_args()

    real = make_url(get_settings().database_url)
    if real.database == NAME:
        parser.error(f"DATABASE_URL already points at {NAME}, which this would empty.")
    url = real.set(database=NAME).render_as_string(hide_password=False)
    admin = create_engine(real, isolation_level="AUTOCOMMIT")
    with admin.connect() as connection:
        found = connection.scalar(
            text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": NAME}
        )
        fresh = not (found and options.keep)
        if fresh:
            connection.execute(text(f"DROP DATABASE IF EXISTS {NAME} WITH (FORCE)"))
            connection.execute(text(f"CREATE DATABASE {NAME}"))
    admin.dispose()

    # From here on the app only knows the demo database.
    os.environ["DATABASE_URL"] = url
    get_settings.cache_clear()
    get_engine.cache_clear()
    migrate(url)
    if fresh:
        with Session(get_engine()) as session:
            assert session.get_bind().url.database == NAME
            seed(session)
        print("Sample data is ready.")
    uvicorn.run("app.main:app", port=options.port)


if __name__ == "__main__":
    main()
