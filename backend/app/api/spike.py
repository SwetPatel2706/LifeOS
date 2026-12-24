from datetime import datetime

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict

from app.services import spike_notes

router = APIRouter(prefix="/api")


class NoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    created_at: datetime


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/spike/notes", response_model=list[NoteOut])
def notes(request: Request):
    return spike_notes.list_notes(request.app.state.sessions)
