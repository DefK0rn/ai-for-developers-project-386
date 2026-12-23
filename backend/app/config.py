import os
from dataclasses import dataclass
from pathlib import Path
from typing import Self

DEFAULT_DATABASE_PATH = "data/calendar.sqlite3"
DEFAULT_TIMEZONE = "Europe/Moscow"
DEFAULT_WORKING_HOURS = "Mon-Fri 09:00-18:00"


@dataclass(frozen=True)
class Settings:
    database_path: Path = Path(DEFAULT_DATABASE_PATH)
    owner_secret: str = ""
    timezone: str = DEFAULT_TIMEZONE
    working_hours: str = DEFAULT_WORKING_HOURS

    @classmethod
    def from_env(cls) -> Self:
        owner_secret = os.environ.get("OWNER_SECRET", "")
        if not owner_secret.strip():
            raise ValueError("OWNER_SECRET is required and must not be empty")

        raw_path = os.environ.get("DATABASE_PATH", "").strip()
        database_path = Path(raw_path) if raw_path else Path(DEFAULT_DATABASE_PATH)
        timezone = os.environ.get("OWNER_TIMEZONE", "").strip() or DEFAULT_TIMEZONE
        working_hours = (
            os.environ.get("OWNER_WORKING_HOURS", "").strip() or DEFAULT_WORKING_HOURS
        )
        return cls(
            database_path=database_path,
            owner_secret=owner_secret,
            timezone=timezone,
            working_hours=working_hours,
        )
