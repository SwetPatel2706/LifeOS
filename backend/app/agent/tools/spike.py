from langchain_core.tools import BaseTool, tool
from langgraph.types import interrupt
from sqlalchemy.orm import Session, sessionmaker

from app.services import spike_notes


def make_add_note(sessions: sessionmaker[Session]) -> BaseTool:
    @tool
    def add_note(title: str) -> str:
        """Save a note with the given title. The user must approve it first."""
        # Nothing may be written before interrupt(): the tool runs again on resume.
        decision = interrupt({"action": "add_note", "title": title})
        if not (isinstance(decision, dict) and decision.get("approved") is True):
            return "The user rejected the note. Nothing was saved."
        note = spike_notes.create_note(sessions, title)
        return f"Saved note {note.id}: {note.title}"

    return add_note
