"""An API on port 8010 with an empty database, for the browser tests."""

import os

import uvicorn
from sqlalchemy import create_engine, text

SERVER = os.environ.get("TEST_SERVER_URL", "postgresql+psycopg://lifeos:lifeos@127.0.0.1:5432")
os.environ["DATABASE_URL"] = f"{SERVER}/lifeos_e2e"

admin = create_engine(f"{SERVER}/lifeos", isolation_level="AUTOCOMMIT")
with admin.connect() as connection:
    connection.execute(text("DROP DATABASE IF EXISTS lifeos_e2e WITH (FORCE)"))
    connection.execute(text("CREATE DATABASE lifeos_e2e"))
admin.dispose()

uvicorn.run("app.main:app", port=8010, log_level="warning")
