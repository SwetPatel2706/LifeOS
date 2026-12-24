from contextlib import asynccontextmanager

from ag_ui_langgraph import LangGraphAgent, add_langgraph_fastapi_endpoint
from fastapi import FastAPI
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.agent.graph.spike import build_agent
from app.api.spike import router
from app.config import get_settings
from app.models.base import Base


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    engine = create_engine(settings.database_url, pool_pre_ping=True)
    Base.metadata.create_all(engine)
    app.state.sessions = sessionmaker(engine, expire_on_commit=False)
    async with AsyncPostgresSaver.from_conn_string(settings.checkpoint_url) as checkpointer:
        await checkpointer.setup()
        graph = build_agent(settings, app.state.sessions, checkpointer)
        # Registered here because the checkpointer needs a running event loop.
        add_langgraph_fastapi_endpoint(
            app, LangGraphAgent(name="default", graph=graph), "/api/agent"
        )
        yield
    engine.dispose()


app = FastAPI(title="LifeOS", lifespan=lifespan)
app.include_router(router)
