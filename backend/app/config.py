"""Settings loaded from environment / .env (pydantic-settings v2)."""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    environment: str = "local"
    project_name: str = "ROOIEE API"
    api_v1_prefix: str = "/api/v1"

    # SQLite for the Sprint1 skeleton; PostgreSQL+PostGIS in production.
    database_url: str = "sqlite:///./questly_local.db"

    # HS256 is used in this skeleton. The frozen contract specifies RS256 for
    # production access tokens (private key in Secrets Manager); see README TODO.
    jwt_secret: str = "dev-only-secret-replace-with-32-bytes-minimum"
    jwt_algorithm: str = "HS256"
    access_token_ttl_seconds: int = 900
    refresh_token_ttl_seconds: int = 30 * 24 * 3600
    bcrypt_rounds: int = Field(default=12, ge=4, le=16)

    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:8080"]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
