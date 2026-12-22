import os
from dataclasses import dataclass
from pathlib import Path
from typing import Self

DEFAULT_DATABASE_PATH = "data/calendar.sqlite3"


@dataclass(frozen=True)
class Settings:
    database_path: Path = Path(DEFAULT_DATABASE_PATH)

    @classmethod
    def from_env(cls) -> Self:
        raw_path = os.environ.get("DATABASE_PATH", "").strip()
        database_path = Path(raw_path) if raw_path else Path(DEFAULT_DATABASE_PATH)
        return cls(database_path=database_path)
