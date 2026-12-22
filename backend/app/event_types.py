from pathlib import Path

from pydantic import BaseModel

from app.db import database


class EventType(BaseModel):
    id: int
    name: str
    description: str
    durationMinutes: int


def list_event_types(database_path: Path) -> list[EventType]:
    with database(database_path) as connection:
        rows = connection.execute(
            "SELECT id, name, description, duration_minutes "
            "FROM event_types ORDER BY id ASC"
        ).fetchall()

    return [
        EventType(
            id=int(row["id"]),
            name=str(row["name"]),
            description=str(row["description"]),
            durationMinutes=int(row["duration_minutes"]),
        )
        for row in rows
    ]
