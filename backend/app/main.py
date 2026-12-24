from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from app.agent.run import Assistant
from app.api import activity, assistant, calendar, events, lists, meta, plans, reminders, tasks
from app.api import settings as settings_api
from app.config import get_settings
from app.db import migrate
from app.errors import DomainError


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    migrate(settings.database_url)
    options = {"autocommit": True, "prepare_threshold": 0, "row_factory": dict_row}
    async with AsyncConnectionPool(
        settings.checkpoint_url, min_size=1, max_size=5, kwargs=options
    ) as pool:
        checkpointer = AsyncPostgresSaver(pool)
        await checkpointer.setup()
        app.state.assistant = Assistant(settings, checkpointer)
        yield


app = FastAPI(title="LifeOS", lifespan=lifespan)
for module in (
    meta,
    lists,
    tasks,
    events,
    calendar,
    plans,
    reminders,
    settings_api,
    activity,
    assistant,
):
    app.include_router(module.router)


@app.exception_handler(DomainError)
def domain_error(request: Request, error: DomainError) -> JSONResponse:
    body = {"code": error.code, "message": error.message, **error.details}
    return JSONResponse(body, status_code=error.status)
