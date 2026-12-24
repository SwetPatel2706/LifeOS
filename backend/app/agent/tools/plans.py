from typing import Any

from pydantic import Field
from sqlalchemy.orm import Session

from app.agent.tools.base import ACTOR, Action, Args, Preview
from app.errors import DomainError
from app.schemas import PlanMove, PlanOut, SlotOut
from app.services import planning


def _time(slot: SlotOut) -> str:
    return f"{slot.start:%H:%M}–{slot.end:%H:%M}"


def _line(move: PlanMove) -> str:
    before = _time(move.before_slot) if move.before_slot else ""
    if move.after_slot is None:
        after = "tomorrow, without a time"
    else:
        after = _time(move.after_slot)
    late = " (after its deadline)" if move.late else ""
    # An earlier day's time says nothing about today.
    shown = f"{before} → {after}" if before and move.change != "placed" else after
    return f"{move.title}: {shown}{late}"


def lines(plan: PlanOut, left_to_tomorrow: bool) -> list[str]:
    result = [_line(move) for move in plan.moves]
    for item in plan.left:
        if left_to_tomorrow:
            place = "moves to tomorrow"
            place += " (after its deadline)" if item.late_tomorrow else ""
        else:
            place = "does not fit today, so it has no time"
        result.append(f"{item.title}: {place}")
    return result


class ProposePlan(Args):
    task_id: int | None = Field(
        None, description="Only when one task needs more time or moves to tomorrow."
    )
    more_minutes: int | None = Field(
        None,
        ge=5,
        le=480,
        description="Only an amount the user said themselves. Leave it out if they did not.",
    )
    tomorrow: bool = Field(False, description="Move that task to tomorrow instead.")


def propose_plan(session: Session, args: ProposePlan) -> dict[str, Any]:
    if args.task_id is not None and not args.more_minutes and not args.tomorrow:
        raise DomainError(
            "The user did not say how much more time. Call ask_user now, with the choices "
            "30 min, 1 hour, 2 hours and Move to tomorrow."
        )
    plan = planning.propose(session, **args.model_dump())
    shown = {"reason": plan.reason, "plan": lines(plan, False)}
    if plan.id is None:
        return shown
    # First, because small models otherwise stop here and ask for permission in words.
    result: dict[str, Any] = {
        "next": f"Nothing is saved yet. Call apply_plan(plan_id={plan.id}) now, without asking: "
        "the app itself shows the plan and asks the user to approve it.",
        "plan_id": plan.id,
        **shown,
    }
    if plan.left:
        result["does_not_fit"] = [item.title for item in plan.left]
    return result


class ApplyPlan(Args):
    plan_id: int = Field(description="From propose_plan.")
    move_rest_to_tomorrow: bool = Field(
        False, description="Also move the tasks that do not fit today to tomorrow, if asked."
    )


def _rest(plan: PlanOut, args: ApplyPlan) -> list[int]:
    return [item.task_id for item in plan.left] if args.move_rest_to_tomorrow else []


def apply_plan(session: Session, args: ApplyPlan) -> dict[str, Any]:
    plan = planning.get(session, args.plan_id)
    change_set_id = planning.apply(session, args.plan_id, _rest(plan, args), ACTOR)
    return {
        "action": "planned",
        "kind": "plan",
        "item": {"id": args.plan_id, "title": plan.title},
        "lines": lines(plan, args.move_rest_to_tomorrow),
        "change_set_id": change_set_id,
    }


def preview_apply(session: Session, args: ApplyPlan) -> Preview:
    plan = planning.get(session, args.plan_id)
    planning.check(session, plan)
    if not plan.moves and not args.move_rest_to_tomorrow:
        raise DomainError("Nothing fits today. Ask whether to move the tasks to tomorrow.")
    return Preview(
        "edit",
        "plan",
        plan.title,
        note=plan.reason,
        lines=lines(plan, args.move_rest_to_tomorrow),
        touches={("task", item.task_id) for item in (*plan.moves, *plan.left)},
        significant=True,
    )


ACTIONS = [
    Action(
        "propose_plan",
        "Plan the rest of today: with no arguments, put waiting tasks into free time. With a "
        "task_id, give that task more time or move it to tomorrow. Changes nothing by itself.",
        ProposePlan,
        propose_plan,
    ),
    Action(
        "apply_plan",
        "Apply a proposed plan. The app shows it to the user for approval.",
        ApplyPlan,
        apply_plan,
        preview_apply,
    ),
]
