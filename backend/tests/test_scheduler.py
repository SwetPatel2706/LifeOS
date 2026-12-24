import random
from datetime import date, datetime, time, timedelta

import pytest

from app.scheduler import PlanTask, Slot, WorkHours, find_free_slots, overlap, plan

EVERY_DAY = WorkHours(frozenset(range(1, 8)), time(9), time(21))
WEEKDAYS = WorkHours(frozenset(range(1, 6)), time(9), time(17))
HOUR = timedelta(hours=1)


def at(day, hour, minute=0):
    """5 January 2026 is a Monday."""
    return datetime(2026, 1, day, hour, minute)


def slot(day, start, end):
    return Slot(at(day, start), at(day, end))


def free(start, end, busy=(), hours=WEEKDAYS, duration=HOUR):
    return find_free_slots(start, end, duration, busy, hours)


def test_an_empty_day_is_one_slot():
    assert free(at(5, 0), at(6, 0)) == [slot(5, 9, 17)]


def test_gaps_around_busy_time():
    busy = [slot(5, 13, 14), slot(5, 10, 11)]
    assert free(at(5, 0), at(6, 0), busy) == [slot(5, 9, 10), slot(5, 11, 13), slot(5, 14, 17)]


def test_overlapping_and_nested_busy_time():
    busy = [slot(5, 9, 15), slot(5, 10, 11), slot(5, 14, 16)]
    assert free(at(5, 0), at(6, 0), busy) == [slot(5, 16, 17)]


def test_short_gaps_are_left_out():
    busy = [Slot(at(5, 9, 30), at(5, 16, 1))]
    assert free(at(5, 0), at(6, 0), busy) == []


def test_a_full_day_has_no_slot():
    assert free(at(5, 0), at(6, 0), [slot(5, 8, 18)]) == []


def test_busy_time_across_midnight():
    busy = [Slot(at(5, 16), at(6, 10))]
    assert free(at(5, 0), at(7, 0), busy) == [slot(5, 9, 16), slot(6, 10, 17)]


def test_no_working_hours_left_today():
    assert free(at(5, 16, 30), at(6, 0)) == []
    assert free(at(5, 18), at(7, 0)) == [slot(6, 9, 17)]


def test_non_working_days_are_skipped():
    # Friday evening to Tuesday: the weekend is not offered.
    assert free(at(9, 18), at(13, 0)) == [slot(12, 9, 17)]
    assert free(at(10, 0), at(12, 0)) == []


def test_the_range_ends_inside_a_day():
    assert free(at(5, 10), at(5, 12)) == [slot(5, 10, 12)]


def test_duration_must_be_positive():
    with pytest.raises(ValueError):
        free(at(5, 0), at(6, 0), duration=timedelta())


def test_plan_order():
    day = date(2026, 1, 5)
    tasks = [
        PlanTask(1),
        PlanTask(2, priority="high"),
        PlanTask(3, minutes=30, priority="high"),
        PlanTask(4, due_date=day + timedelta(days=1)),
        PlanTask(5, due_date=day),
        PlanTask(6, due_date=day, due_time=time(20)),
        PlanTask(7, due_date=day - timedelta(days=1)),
    ]
    result = plan(tasks, at(5, 9), at(6, 0), [], EVERY_DAY)
    assert list(result.placed) == [7, 6, 5, 4, 3, 2, 1]
    assert result.at_risk == [7]
    assert result.placed[7] == slot(5, 9, 10)


def test_plan_fills_a_gap_a_longer_task_left():
    tasks = [PlanTask(1, minutes=120, priority="high"), PlanTask(2, minutes=60)]
    result = plan(tasks, at(5, 9), at(6, 0), [slot(5, 10, 11)], WEEKDAYS)
    assert result.placed == {1: slot(5, 11, 13), 2: slot(5, 9, 10)}


def test_plan_reports_what_does_not_fit():
    tasks = [
        PlanTask(1, minutes=480, due_date=date(2026, 1, 5), priority="high"),
        PlanTask(2, due_date=date(2026, 1, 5)),
        PlanTask(3, due_date=date(2026, 1, 9)),
        PlanTask(4),
    ]
    result = plan(tasks, at(5, 0), at(6, 0), [], WEEKDAYS)
    assert result.placed == {1: slot(5, 9, 17)}
    assert result.unplaced == [2, 3, 4]
    # Task 3 can still be done on a later day.
    assert result.at_risk == [2]


def test_plan_warns_when_a_task_ends_after_its_deadline():
    tasks = [PlanTask(1, due_date=date(2026, 1, 5), due_time=time(11))]
    on_time = plan(tasks, at(5, 9), at(6, 0), [slot(5, 9, 10)], WEEKDAYS)
    late = plan(tasks, at(5, 9), at(6, 0), [Slot(at(5, 9), at(5, 10, 1))], WEEKDAYS)
    assert (on_time.at_risk, late.at_risk) == ([], [1])


def test_plan_skips_non_working_days():
    result = plan([PlanTask(1)], at(9, 16, 30), at(13, 0), [], WEEKDAYS)
    assert result.placed == {1: slot(12, 9, 10)}


@pytest.mark.parametrize("seed", range(100))
def test_plan_never_overlaps(seed):
    rng = random.Random(seed)
    start = at(5, 0) + timedelta(minutes=rng.randrange(2880))
    end = start + timedelta(days=rng.randint(1, 5))
    busy = []
    for _ in range(rng.randint(0, 15)):
        begin = start + timedelta(minutes=rng.randrange(-300, 7200))
        busy.append(Slot(begin, begin + timedelta(minutes=rng.randint(5, 600))))
    tasks = [
        PlanTask(
            n,
            minutes=rng.randint(5, 300),
            due_date=rng.choice([None, date(2026, 1, rng.randint(3, 12))]),
            priority=rng.choice(["none", "low", "medium", "high"]),
        )
        for n in range(rng.randint(1, 20))
    ]
    result = plan(tasks, start, end, busy, WEEKDAYS)
    assert sorted([*result.placed, *result.unplaced]) == [task.id for task in tasks]
    slots = list(result.placed.values())
    for index, placed in enumerate(slots):
        assert not any(overlap(placed, other) for other in [*busy, *slots[index + 1 :]])
        assert start <= placed.start and placed.end <= end
        assert placed.start.isoweekday() <= 5
        assert time(9) <= placed.start.time() and placed.end.time() <= time(17)
        assert placed.start.date() == placed.end.date()
