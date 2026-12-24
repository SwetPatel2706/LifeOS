from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from app.models.base import SpikeNote


def create_note(sessions: sessionmaker[Session], title: str) -> SpikeNote:
    with sessions.begin() as session:
        note = SpikeNote(title=title)
        session.add(note)
    return note


def list_notes(sessions: sessionmaker[Session]) -> list[SpikeNote]:
    with sessions() as session:
        return list(session.scalars(select(SpikeNote).order_by(SpikeNote.id.desc())))
