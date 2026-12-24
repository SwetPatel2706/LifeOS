"""Tests run against a separate PostgreSQL database, built by the real migrations."""

import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

SERVER = os.environ.get("TEST_SERVER_URL", "postgresql+psycopg://lifeos:lifeos@127.0.0.1:5432")
# Another name lets parts of the tests run side by side.
DATABASE = os.environ.get("TEST_DATABASE", "lifeos_test")
TEST_URL = f"{SERVER}/{DATABASE}"
# Set before the app reads its settings, so no test can reach the real database.
os.environ["DATABASE_URL"] = TEST_URL
os.environ["MODEL"] = "fake:echo"
os.environ["FALLBACK_MODEL"] = ""

from app.db import get_engine, migrate  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def database():
    admin = create_engine(f"{SERVER}/lifeos", isolation_level="AUTOCOMMIT")
    with admin.connect() as connection:
        connection.execute(text(f"DROP DATABASE IF EXISTS {DATABASE} WITH (FORCE)"))
        connection.execute(text(f"CREATE DATABASE {DATABASE}"))
    admin.dispose()
    migrate(TEST_URL)
    assert get_engine().url.database == DATABASE
    yield
    get_engine().dispose()


@pytest.fixture
def client(database):
    with get_engine().begin() as connection:
        connection.execute(
            text(
                "TRUNCATE plan, change, change_set, reminder, conversation, task, event "
                "RESTART IDENTITY CASCADE"
            )
        )
        connection.execute(text("DELETE FROM list WHERE NOT is_inbox"))
        connection.execute(text("UPDATE list SET deleted_at = NULL"))
        connection.execute(
            text(
                "UPDATE settings SET ask_every_change = false, default_reminder_min = 15, "
                "working_days = '[1,2,3,4,5,6,7]', work_start = '09:00', work_end = '21:00'"
            )
        )
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def session(client):
    with Session(get_engine()) as db_session:
        yield db_session
