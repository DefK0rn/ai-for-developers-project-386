import sqlite3
from pathlib import Path
from typing import cast

from pydantic import BaseModel, ConfigDict, StrictInt, field_validator

from app.db import database, transaction
from app.errors import ApiError

MAX_NAME_LENGTH = 100
MAX_DESCRIPTION_LENGTH = 1000
MIN_DURATION_MINUTES = 60
MAX_DURATION_MINUTES = 480
DURATION_STEP_MINUTES = 60


def _validate_name(value: str) -> str:
    stripped = value.strip()
    if not stripped:
        raise ValueError("Название не может быть пустым")
    if len(stripped) > MAX_NAME_LENGTH:
        raise ValueError(f"Название не должно превышать {MAX_NAME_LENGTH} символов")
    return stripped


def _validate_description(value: str | None) -> str:
    if value is None:
        return ""
    stripped = value.strip()
    if len(stripped) > MAX_DESCRIPTION_LENGTH:
        raise ValueError(
            f"Описание не должно превышать {MAX_DESCRIPTION_LENGTH} символов"
        )
    return stripped


def _validate_duration(value: int) -> int:
    if value < MIN_DURATION_MINUTES or value > MAX_DURATION_MINUTES:
        raise ValueError(
            "Длительность должна быть от 60 до 480 минут включительно"
        )
    if value % DURATION_STEP_MINUTES != 0:
        raise ValueError("Длительность должна быть кратна 60 минутам")
    return value


class EventType(BaseModel):
    id: int
    name: str
    description: str
    durationMinutes: int


class CreateEventTypeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    description: str | None = None
    durationMinutes: StrictInt

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _validate_name(value)

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str | None) -> str:
        return _validate_description(value)

    @field_validator("durationMinutes")
    @classmethod
    def validate_duration(cls, value: int) -> int:
        return _validate_duration(value)


class UpdateEventTypeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = None
    description: str | None = None
    durationMinutes: StrictInt | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("Название не может быть пустым")
        return _validate_name(value)

    @field_validator("description")
    @classmethod
    def validate_description(cls, value: str | None) -> str:
        return _validate_description(value)

    @field_validator("durationMinutes")
    @classmethod
    def validate_duration(cls, value: int | None) -> int:
        if value is None:
            raise ValueError("Длительность обязательна")
        return _validate_duration(value)


def _row_to_event_type(row: sqlite3.Row) -> EventType:
    return EventType(
        id=int(row["id"]),
        name=str(row["name"]),
        description=str(row["description"]),
        durationMinutes=int(row["duration_minutes"]),
    )


def _get_row(connection: sqlite3.Connection, event_type_id: int) -> sqlite3.Row:
    row = connection.execute(
        "SELECT id, name, description, duration_minutes "
        "FROM event_types WHERE id = ?",
        (event_type_id,),
    ).fetchone()
    if row is None:
        raise ApiError(404, "event_type_not_found", "Тип события не найден")
    return cast(sqlite3.Row, row)


def _name_is_taken(
    connection: sqlite3.Connection,
    name: str,
    exclude_id: int | None = None,
) -> bool:
    folded = name.casefold()
    rows = connection.execute("SELECT id, name FROM event_types").fetchall()
    for row in rows:
        if exclude_id is not None and int(row["id"]) == exclude_id:
            continue
        if str(row["name"]).strip().casefold() == folded:
            return True
    return False


def list_event_types(database_path: Path) -> list[EventType]:
    with database(database_path) as connection:
        rows = connection.execute(
            "SELECT id, name, description, duration_minutes "
            "FROM event_types ORDER BY id ASC"
        ).fetchall()

    return [_row_to_event_type(row) for row in rows]


def get_event_type(database_path: Path, event_type_id: int) -> EventType:
    with database(database_path) as connection:
        return _row_to_event_type(_get_row(connection, event_type_id))


def create_event_type(
    database_path: Path,
    payload: CreateEventTypeRequest,
) -> EventType:
    with transaction(database_path) as connection:
        if _name_is_taken(connection, payload.name):
            raise ApiError(
                409,
                "event_type_name_taken",
                "Такое название типа события уже используется",
            )
        cursor = connection.execute(
            "INSERT INTO event_types (name, description, duration_minutes) "
            "VALUES (?, ?, ?)",
            (
                payload.name,
                payload.description or "",
                payload.durationMinutes,
            ),
        )
        row = _get_row(connection, int(cursor.lastrowid or 0))
        return _row_to_event_type(row)


def update_event_type(
    database_path: Path,
    event_type_id: int,
    payload: UpdateEventTypeRequest,
) -> EventType:
    with transaction(database_path) as connection:
        row = _get_row(connection, event_type_id)
        name = str(row["name"])
        description = str(row["description"])
        duration_minutes = int(row["duration_minutes"])

        provided = payload.model_fields_set
        if "name" in provided:
            provided_name = cast(str, payload.name)
            if _name_is_taken(connection, provided_name, exclude_id=event_type_id):
                raise ApiError(
                    409,
                    "event_type_name_taken",
                    "Такое название типа события уже используется",
                )
            name = provided_name
        if "description" in provided:
            description = payload.description or ""
        if "durationMinutes" in provided:
            duration_minutes = cast(int, payload.durationMinutes)

        connection.execute(
            "UPDATE event_types SET name = ?, description = ?, duration_minutes = ? "
            "WHERE id = ?",
            (name, description, duration_minutes, event_type_id),
        )
        updated = _get_row(connection, event_type_id)
        return _row_to_event_type(updated)


def delete_event_type(database_path: Path, event_type_id: int) -> None:
    with transaction(database_path) as connection:
        _get_row(connection, event_type_id)
        linked_booking = connection.execute(
            "SELECT id FROM bookings WHERE event_type_id = ? LIMIT 1",
            (event_type_id,),
        ).fetchone()
        if linked_booking is not None:
            raise ApiError(
                409,
                "event_type_in_use",
                "Тип события используется в бронированиях",
            )
        connection.execute("DELETE FROM event_types WHERE id = ?", (event_type_id,))
