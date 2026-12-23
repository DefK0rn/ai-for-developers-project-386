import os
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Self

from app.schedule import load_owner_schedule

DEFAULT_DATABASE_PATH = "data/calendar.sqlite3"
DEFAULT_TIMEZONE = "Europe/Moscow"
DEFAULT_WORKING_HOURS = "Mon-Fri 09:00-18:00"


def _parse_fixed_now(raw: str) -> datetime:
    try:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError as error:
        raise ValueError("FIXED_NOW must be an ISO 8601 timestamp") from error
    if parsed.tzinfo is None:
        raise ValueError("FIXED_NOW must include a timezone")
    return parsed.astimezone(UTC)


@dataclass(frozen=True)
class Settings:
    database_path: Path = Path(DEFAULT_DATABASE_PATH)
    owner_secret: str = ""
    timezone: str = DEFAULT_TIMEZONE
    working_hours: str = DEFAULT_WORKING_HOURS
    fixed_now: str | None = None

    def __post_init__(self) -> None:
        if not self.owner_secret.strip():
            raise ValueError("OWNER_SECRET is required and must not be empty")
        load_owner_schedule(self.timezone, self.working_hours)
        if self.fixed_now is not None:
            _parse_fixed_now(self.fixed_now)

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
        fixed_now = os.environ.get("FIXED_NOW", "").strip() or None
        return cls(
            database_path=database_path,
            owner_secret=owner_secret,
            timezone=timezone,
            working_hours=working_hours,
            fixed_now=fixed_now,
        )

    def now_utc(self) -> datetime:
        if self.fixed_now is not None:
            return _parse_fixed_now(self.fixed_now)
        return datetime.now(UTC)
