from collections.abc import AsyncIterator
from uuid import UUID

from ag_ui.core import RunAgentInput
from ag_ui.encoder import EventEncoder
from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse

from app.agent.run import Assistant
from app.db import SessionDep
from app.errors import DomainError
from app.schemas import ConversationOut
from app.services import conversations

router = APIRouter(prefix="/api/assistant")


@router.get("/conversations")
def index(session: SessionDep) -> list[ConversationOut]:
    return [ConversationOut.model_validate(row) for row in conversations.recent(session)]


@router.get("/conversations/{conversation_id}")
async def show(conversation_id: UUID, session: SessionDep, request: Request) -> dict:
    """The messages, and the question that is still open, in the form the AG-UI client uses."""
    row = await run_in_threadpool(conversations.get, session, conversation_id)
    assistant: Assistant = request.app.state.assistant
    messages, interrupts = await assistant.history(conversation_id)
    return {
        "id": str(row.id),
        "title": row.title,
        "messages": [m.model_dump(by_alias=True, exclude_none=True) for m in messages],
        "interrupts": [i.model_dump(by_alias=True, exclude_none=True) for i in interrupts],
    }


@router.post("/run")
async def run(body: RunAgentInput, request: Request) -> StreamingResponse:
    try:
        conversation_id = UUID(body.thread_id)
    except ValueError:
        raise DomainError("The chat id is not valid.") from None
    encoder = EventEncoder()
    assistant: Assistant = request.app.state.assistant

    async def stream() -> AsyncIterator[str]:
        async for event in assistant.run(conversation_id, body):
            yield encoder.encode(event)

    return StreamingResponse(stream(), media_type=encoder.get_content_type())
