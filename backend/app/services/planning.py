"""Plans the day. `propose` only suggests; `apply` writes what was approved, as one change.

The scheduler does the placing. Events never move, and a task that has a time moves only when it
is in the way of the one that needs more.
"""

from collections.abc import Collection
from datetime import date, datetime, time, timedelta

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.errors import Conflict, DomainError, NotFound
from app.models import Plan, Task
from app.scheduler import DEFAULT_MINUTES, PlanTask, Slot, find_free_slots, plan
from app.schemas import Placement, PlanBlock, PlanLeft, PlanMove, PlanOut, SlotOut
from app.services import attached, calendar, clock, tasks
from app.services.changes import Writer

Busy = list[calendar.Block]


def propose(
    session: Session,
    *,
    task_id: int | None = None,
    more_minutes: int | None = None,
    tomorrow: bool = False,
) -> PlanOut:
    """Without a task: a plan for the day. With one: give it more time, or move it to tomorrow."""
    at = clock.local_now(session)
    if task_id is None:
        if more_minutes or tomorrow:
            raise DomainError("Say which task this is for.")
        result = _plan_day(session, at)
    else:
        if bool(more_minutes) == tomorrow:
            raise DomainError("Choose how much more time the task needs, or move it to tomorrow.")
        task = tasks.get(session, task_id)
        if task.status == "done" or task.planned_date != at.date() or task.start_time is None:
            raise DomainError("Only an unfinished task with a time today can be replanned.")
        result = (
            _postpone(session, task, at) if tomorrow else _extend(session, task, more_minutes, at)
        )
    session.execute(delete(Plan).where(Plan.day < at.date()))
    if result.moves or result.left:
        row = Plan(day=at.date(), payload=result.model_dump(mode="json"))
        session.add(row)
        session.flush()
        result.id = row.id
    session.commit()
    return result


def get(session: Session, plan_id: int) -> PlanOut:
    row = session.get(Plan, plan_id)
    if row is None:
        raise NotFound("That plan does not exist any more. Make a new one.")
    return PlanOut.model_validate(row.payload | {"id": row.id})


def check(session: Session, found: PlanOut) -> None:
    """Refuses a plan that no longer fits the day it was made for."""
    at = clock.local_now(session)
    row = session.get_one(Plan, found.id)
    changing = {item.task_id for item in (*found.moves, *found.left)}
    fits = row.day == at.date()
    for item in (*found.moves, *found.left):
        task = session.get(Task, item.task_id, populate_existing=True)
        fits = fits and task is not None and task.deleted_at is None and task.status == "todo"
        fits = fits and _placement(task) == item.before
    for move in found.moves:
        if not fits or move.after_slot is None:
            continue
        slot = Slot(move.after_slot.start, move.after_slot.end)
        others = {
            _key(block)
            for block, _ in calendar.overlaps(session, slot)
            if not (block.kind == "task" and block.id in changing)
        }
        # What it overlapped before was the user's choice.
        fits = slot.end > at and others <= set(move.overlaps)
    if not fits:
        raise Conflict("plan_changed", "Your day changed since this plan was made. Make a new one.")


def apply(
    session: Session, plan_id: int, tomorrow: Collection[int] = (), actor: str = "user"
) -> int | None:
    """`tomorrow` names the tasks without a place that move to the next day."""
    found = get(session, plan_id)
    if set(tomorrow) - {item.task_id for item in found.left}:
        raise DomainError("Only a task that does not fit can be moved to tomorrow.")
    check(session, found)
    writer = Writer(session, actor)
    placed = [(move.task_id, move.after) for move in found.moves]
    for item in found.left:
        after = item.tomorrow if item.task_id in tomorrow else item.after
        placed.append((item.task_id, after))
    for task_id, after in placed:
        task, values = session.get_one(Task, task_id), after.model_dump()
        attached.move_with_task(writer, task, values)
        writer.update(task, **values)
    return writer.commit(found.summary)


def _plan_day(session: Session, at: datetime) -> PlanOut:
    """Places today's untimed tasks and those that need attention. Timed ones stay."""
    planned = tasks.find(session, view="today")
    chosen = [task for task in planned if task.start_time is None]
    chosen += tasks.find(session, view="attention")
    # The time for a task already covers its subtasks.
    covered = {task.id for task in (*planned, *chosen)}
    chosen = [task for task in chosen if task.parent_id not in covered]
    result = PlanOut(title="Plan for today", summary="Planned the day", reason="")
    if not chosen:
        result.reason = "There is nothing to plan: no task is waiting for a time today."
        return result
    busy = _busy(session, at)
    _place(session, chosen, busy, at, result)
    if not result.moves:
        result.reason = "No free working time is left today that is long enough."
    else:
        number = len(result.moves)
        result.reason = (
            f"{number} task{'s go' if number > 1 else ' goes'} into free time, most urgent first. "
            "Everything that already has a time stays."
        )
    _draw(busy, result)
    return result


def _extend(session: Session, task: Task, minutes: int, at: datetime) -> PlanOut:
    busy = _busy(session, at)
    others = [block for block in busy if (block.kind, block.id) != ("task", task.id)]
    old = _slot(task)
    more = timedelta(minutes=minutes)
    start = calendar.next_quarter(at)
    # Running or still to come: it gets longer. Already over: it goes on from now.
    new = Slot(old.start, old.end + more) if old.end > at else Slot(start, start + more)
    added = Slot(old.end, new.end) if old.end > at else new
    length = _length(minutes)
    result = PlanOut(
        title=f"{length} more for {task.title}",
        summary=f'Gave "{task.title}" {length} more',
        reason="",
    )
    fixed = [b for b in others if b.kind == "event" and _meet(b.slot, added)]
    if fixed or new.end > _midnight(at) or new.end - new.start > timedelta(days=1):
        # It cannot go on here, so what is left of it moves to the next free time.
        rest = more + max(old.end - max(old.start, start), timedelta())
        length = int(rest.total_seconds() // 60)
        why = f"{fixed[0].title} is fixed" if fixed else "The day ends"
        gaps = find_free_slots(
            start, _midnight(at), rest, [b.slot for b in others], calendar.work_hours(session)
        )
        if gaps:
            slot = Slot(gaps[0].start, gaps[0].start + rest)
            result.moves.append(_move(task, slot, "moved", at, others, length))
            result.reason = f"{why}, so the rest of this task moves to {slot.start:%H:%M}."
        else:
            result.left.append(_left(session, task, at, length))
            result.reason = f"{why}, and no free working time today is long enough for the rest."
        _draw(busy, result, task)
        return result

    in_way = [b for b in others if b.kind == "task" and _meet(b.slot, added)]
    ids = {block.id for block in in_way}
    staying = [block for block in others if not (block.kind == "task" and block.id in ids)]
    total = int((new.end - new.start).total_seconds() // 60)
    kind = "extended" if old.end > at else "moved"
    result.moves.append(_move(task, new, kind, at, staying, total))
    taken = [*staying, calendar.Block("task", task.id, task.title, new)]
    _place(session, [tasks.get(session, block.id) for block in in_way], taken, at, result)
    if not in_way:
        result.reason = "Nothing else has to move."
    elif result.left:
        result.reason = "Events stay fixed, and not every task in the way fits later today."
    else:
        verb = (
            "tasks were in the way and move" if len(in_way) > 1 else "task was in the way and moves"
        )
        result.reason = f"{len(in_way)} {verb} to free time. Events stay fixed."
    _draw(busy, result, task)
    return result


def _postpone(session: Session, task: Task, at: datetime) -> PlanOut:
    before = _placement(task)
    after = _tomorrow(at, task.duration_min)
    result = PlanOut(
        title=f"{task.title} moves to tomorrow",
        summary=f'Moved "{task.title}" to tomorrow',
        reason="It has no time tomorrow yet. Nothing else moves.",
        moves=[
            PlanMove(
                task_id=task.id,
                title=task.title,
                change="postponed",
                before=before,
                after=after,
                before_slot=_out(_slot(task)),
                due_date=task.due_date,
                due_time=task.due_time,
                late=_late_tomorrow(session, task, at),
            )
        ],
    )
    _draw(_busy(session, at), result, task)
    return result


def _place(session: Session, chosen: list[Task], busy: Busy, at: datetime, result: PlanOut) -> None:
    """Runs the scheduler on these tasks, from now until the day ends."""
    found = plan(
        [
            PlanTask(
                task.id,
                task.duration_min or DEFAULT_MINUTES,
                task.due_date,
                task.due_time,
                task.priority,
            )
            for task in chosen
        ],
        calendar.next_quarter(at),
        _midnight(at),
        [block.slot for block in busy],
        calendar.work_hours(session),
    )
    by_id = {task.id: task for task in chosen}
    for task_id, slot in sorted(found.placed.items(), key=lambda item: item[1]):
        task = by_id[task_id]
        timed = task.planned_date == at.date() and task.start_time is not None
        result.moves.append(
            _move(task, slot, "moved" if timed else "placed", at, [], task.duration_min)
        )
    result.left += [_left(session, by_id[i], at, by_id[i].duration_min) for i in found.unplaced]


def _move(
    task: Task, slot: Slot, change: str, at: datetime, others: Busy, minutes: int | None
) -> PlanMove:
    deadline = _deadline(task)
    return PlanMove(
        task_id=task.id,
        title=task.title,
        change=change,
        before=_placement(task),
        after=Placement(
            planned_date=slot.start.date(), start_time=slot.start.time(), duration_min=minutes
        ),
        before_slot=_out(_slot(task)) if task.start_time else None,
        after_slot=_out(slot),
        due_date=task.due_date,
        due_time=task.due_time,
        # One that is overdue already is shown as such, so it is not a new warning.
        late=deadline is not None and at < deadline < slot.end,
        overlaps=[_key(block) for block in others if _meet(block.slot, slot)],
    )


def _left(session: Session, task: Task, at: datetime, minutes: int | None) -> PlanLeft:
    """Without a place today. One that had a time today loses it; others stay as they are."""
    before = _placement(task)
    timed = task.planned_date == at.date() and task.start_time is not None
    deadline = _deadline(task)
    return PlanLeft(
        task_id=task.id,
        title=task.title,
        before=before,
        after=Placement(planned_date=at.date(), start_time=None, duration_min=minutes)
        if timed
        else before,
        tomorrow=_tomorrow(at, minutes),
        due_date=task.due_date,
        due_time=task.due_time,
        late=deadline is not None and at < deadline <= _midnight(at),
        late_tomorrow=_late_tomorrow(session, task, at),
    )


def _draw(busy: Busy, result: PlanOut, task: Task | None = None) -> None:
    """The rest of the day as it is and as it would be, to show side by side."""
    blocks = list(busy)
    if task and not any((b.kind, b.id) == ("task", task.id) for b in blocks):
        blocks.append(calendar.Block("task", task.id, task.title, _slot(task)))
    changing = {item.task_id for item in (*result.moves, *result.left)}

    def drawn(block: calendar.Block) -> PlanBlock:
        return PlanBlock(
            kind=block.kind,
            id=block.id,
            title=block.title,
            start=block.slot.start,
            end=block.slot.end,
        )

    result.current = [drawn(block) for block in sorted(blocks, key=lambda b: b.slot)]
    result.proposed = [b for b in result.current if b.kind == "event" or b.id not in changing]
    result.proposed += [
        PlanBlock(
            kind="task",
            id=move.task_id,
            title=move.title,
            start=move.after_slot.start,
            end=move.after_slot.end,
            change=move.change,
        )
        for move in result.moves
        if move.after_slot
    ]
    result.proposed.sort(key=lambda block: (block.start, block.end))


def _busy(session: Session, at: datetime) -> Busy:
    return calendar.busy(session, at, _midnight(at))


def _slot(task: Task) -> Slot:
    return calendar.task_slot(task)


def _placement(task: Task) -> Placement:
    return Placement(
        planned_date=task.planned_date, start_time=task.start_time, duration_min=task.duration_min
    )


def _tomorrow(at: datetime, minutes: int | None) -> Placement:
    return Placement(
        planned_date=at.date() + timedelta(days=1), start_time=None, duration_min=minutes
    )


def _late_tomorrow(session: Session, task: Task, at: datetime) -> bool:
    """Whether the deadline passes before work starts tomorrow."""
    deadline = _deadline(task)
    opening = datetime.combine(at.date() + timedelta(days=1), calendar.work_hours(session).start)
    return deadline is not None and at < deadline <= opening


def _deadline(task: Task) -> datetime | None:
    return PlanTask(task.id, due_date=task.due_date, due_time=task.due_time).deadline


def _midnight(at: datetime) -> datetime:
    day: date = at.date() + timedelta(days=1)
    return datetime.combine(day, time())


def _meet(a: Slot, b: Slot) -> bool:
    return a.start < b.end and b.start < a.end


def _key(block: calendar.Block) -> str:
    return f"{block.kind}-{block.id}"


def _out(slot: Slot) -> SlotOut:
    return SlotOut(start=slot.start, end=slot.end)


def _length(minutes: int) -> str:
    hours, rest = divmod(minutes, 60)
    parts = [f"{hours} hour{'s' if hours > 1 else ''}"] if hours else []
    return " ".join(parts + ([f"{rest} min"] if rest else []))
