from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import NotFound
from app.models import Conversation
from app.services.changes import now

TITLE_LENGTH = 60


def recent(session: Session, limit: int = 100) -> list[Conversation]:
    query = select(Conversation).order_by(Conversation.updated_at.desc()).limit(limit)
    return list(session.scalars(query))


def get(session: Session, conversation_id: UUID) -> Conversation:
    conversation = session.get(Conversation, conversation_id)
    if conversation is None:
        raise NotFound("That chat does not exist.")
    return conversation


def touch(session: Session, conversation_id: UUID, message: str) -> None:
    """Starts the chat with its first message, or moves it to the top of the list."""
    conversation = session.get(Conversation, conversation_id)
    if conversation is None:
        words = " ".join(message.split())
        title = words if len(words) <= TITLE_LENGTH else words[: TITLE_LENGTH - 1].rstrip() + "…"
        conversation = Conversation(id=conversation_id, title=title or "New chat")
        session.add(conversation)
    conversation.updated_at = now()
    session.commit()
