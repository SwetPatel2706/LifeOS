"""An API with an empty database, for the browser tests. Each port has its own database."""

import os
from datetime import datetime, time

import uvicorn
from sqlalchemy import create_engine, text

SERVER = os.environ.get("TEST_SERVER_URL", "postgresql+psycopg://lifeos:lifeos@127.0.0.1:5432")
PORT = int(os.environ.get("E2E_API_PORT", "8010"))
DATABASE = f"lifeos_e2e_{PORT}"
os.environ["DATABASE_URL"] = f"{SERVER}/{DATABASE}"
os.environ["MODEL"] = os.environ.get("E2E_MODEL", "fake:echo")
os.environ["FALLBACK_MODEL"] = ""

admin = create_engine(f"{SERVER}/lifeos", isolation_level="AUTOCOMMIT")
with admin.connect() as connection:
    connection.execute(text(f"DROP DATABASE IF EXISTS {DATABASE} WITH (FORCE)"))
    connection.execute(text(f"CREATE DATABASE {DATABASE}"))
admin.dispose()

# Planning depends on the time of day, so for the tests it is always 13:40 today.
from app.services import clock  # noqa: E402

real_now = clock.local_now
clock.local_now = lambda session: datetime.combine(real_now(session).date(), time(13, 40))

uvicorn.run("app.main:app", port=PORT, log_level="warning")
