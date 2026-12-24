from fastapi import APIRouter

from app.db import SessionDep
from app.schemas import PlanApply, PlanIn, PlanOut, Written
from app.services import planning

router = APIRouter(prefix="/api/plans")


@router.post("")
def propose(body: PlanIn, session: SessionDep) -> PlanOut:
    """Suggests a plan. Nothing in the calendar changes until it is applied."""
    return planning.propose(session, **body.model_dump())


@router.post("/{plan_id}/apply")
def apply(plan_id: int, body: PlanApply, session: SessionDep) -> Written:
    return Written(id=plan_id, change_set_id=planning.apply(session, plan_id, body.tomorrow))
