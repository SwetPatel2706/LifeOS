from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://lifeos:lifeos@127.0.0.1:5432/lifeos"
    model: str = "google_genai:gemini-3.5-flash-lite"
    fallback_model: str = ""
    fallback_api_key: str = ""

    @property
    def checkpoint_url(self) -> str:
        """The same database as a plain libpq URL, which the checkpointer expects."""
        return self.database_url.replace("postgresql+psycopg://", "postgresql://", 1)


@lru_cache
def get_settings() -> Settings:
    # Provider SDKs and LangSmith read their keys from the process environment.
    load_dotenv(ENV_FILE)
    return Settings()
