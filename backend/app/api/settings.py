from fastapi import APIRouter

from app.db import SessionDep
from app.schemas import SettingsOut, SettingsPatch, Written
from app.services import preferences

router = APIRouter(prefix="/api/settings")


@router.get("")
def show(session: SessionDep) -> SettingsOut:
    return SettingsOut.model_validate(preferences.get(session))


@router.patch("")
def update(body: SettingsPatch, session: SessionDep) -> Written:
    return Written(
        id=1, change_set_id=preferences.update(session, body.model_dump(exclude_unset=True))
    )
