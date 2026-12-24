from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.api import activity, calendar, events, lists, meta, tasks
from app.config import get_settings
from app.db import migrate
from app.errors import DomainError


@asynccontextmanager
async def lifespan(app: FastAPI):
    migrate(get_settings().database_url)
    yield


app = FastAPI(title="LifeOS", lifespan=lifespan)
for module in (meta, lists, tasks, events, calendar, activity):
    app.include_router(module.router)


@app.exception_handler(DomainError)
def domain_error(request: Request, error: DomainError) -> JSONResponse:
    body = {"code": error.code, "message": error.message, **error.details}
    return JSONResponse(body, status_code=error.status)
