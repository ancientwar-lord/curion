import os
from functools import lru_cache
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent
ROOT_DIR = BACKEND_DIR.parent

load_dotenv(BACKEND_DIR / ".env")
load_dotenv(ROOT_DIR / ".env")

IS_RENDER = bool(os.getenv("RENDER"))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(ROOT_DIR / ".env"), str(BACKEND_DIR / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    openai_api_key: SecretStr
    llm_model: str = "gpt-6-luna"
    embedding_model: str = "text-embedding-3-small"
    llm_temperature: float = Field(default=1, ge=0.0, le=2.0)
    llm_timeout_sec: float = Field(default=45.0, gt=0.0)
    llm_max_retries: int = Field(default=2, ge=0, le=5)

    relate_db_path: Path = Field(default=ROOT_DIR / "data" / "curion.rl")
    mindsets_dir: Path = Field(default=ROOT_DIR / "mindsets")
    logs_dir: Path = Field(default=BACKEND_DIR / "logs")

    frontend_url: str = "http://localhost:3000"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] = "INFO"
    log_format: Literal["text", "json"] = "json" if IS_RENDER else "text"

    @field_validator("openai_api_key")
    @classmethod
    def validate_api_key(cls, value: SecretStr) -> SecretStr:
        raw = value.get_secret_value().strip()
        if not raw or raw == "your_openai_api_key_here":
            raise ValueError("OPENAI_API_KEY is missing in .env")
        return SecretStr(raw)

    @field_validator("frontend_url")
    @classmethod
    def normalize_frontend_url(cls, value: str) -> str:
        return value.strip().rstrip("/")

    @property
    def cors_origin_list(self) -> list[str]:
        origins: list[str] = []
        for candidate in [self.frontend_url, *self.cors_origins.split(",")]:
            cleaned = candidate.strip().rstrip("/")
            if cleaned and cleaned not in origins:
                origins.append(cleaned)
        return origins

    def resolved_db_path(self) -> Path:
        path = self.relate_db_path
        if not path.is_absolute():
            path = ROOT_DIR / path
        path.parent.mkdir(parents=True, exist_ok=True)
        return path

    def resolved_mindsets_dir(self) -> Path:
        path = self.mindsets_dir
        if not path.is_absolute():
            path = ROOT_DIR / path
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def load_settings() -> Settings:
    settings = Settings()
    settings.resolved_db_path()
    settings.resolved_mindsets_dir()
    settings.logs_dir.mkdir(parents=True, exist_ok=True)
    return settings


def get_cors_origins() -> list[str]:
    try:
        return load_settings().cors_origin_list
    except (ValueError, OSError):
        raw_frontend = os.getenv("FRONTEND_URL", "http://localhost:3000")
        raw_cors = os.getenv(
            "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
        )
        origins: list[str] = []
        for candidate in [raw_frontend, *raw_cors.split(",")]:
            cleaned = candidate.strip().rstrip("/")
            if cleaned and cleaned not in origins:
                origins.append(cleaned)
        return origins
