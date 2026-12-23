import sqlite3
from datetime import UTC, datetime
from pathlib import Path

from pydantic import BaseModel, ConfigDict, StrictInt, field_validator

from app.config import Settings
from app.db import transaction
from app.errors import ApiError
from app.event_types import EventType, _get_row, _row_to_event_type
from app.schedule import (
    booking_window,
    format_utc,
    generate_candidate_slots,
    load_owner_schedule,
)

MAX_GUEST_NAME_LENGTH = 100
MAX_GUEST_CONTACT_LENGTH = 200


def _parse_start_at(value: str) -> datetime:
    if not value.strip():
        raise ValueError("Укажите время начала")
    try:
        parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError as error:
        raise ValueError("Некорректная дата и время") from error
    if parsed.tzinfo is None:
        raise ValueError("Укажите часовой пояс времени начала")
    return parsed.astimezone(UTC)


def _validate_guest_name(value: str) -> str:
    stripped = value.strip()
    if not stripped:
        raise ValueError("Введите имя")
    if len(stripped) > MAX_GUEST_NAME_LENGTH:
        raise ValueError(
            f"Имя не должно превышать {MAX_GUEST_NAME_LENGTH} символов"
        )
    return stripped


def _validate_guest_contact(value: str) -> str:
    stripped = value.strip()
    if not stripped:
        raise ValueError("Укажите контакт для связи")
    if len(stripped) > MAX_GUEST_CONTACT_LENGTH:
        raise ValueError(
            f"Контакт не должен превышать {MAX_GUEST_CONTACT_LENGTH} символов"
        )
    return stripped


class Booking(BaseModel):
    id: int
    eventTypeId: int
    startAt: str
    endAt: str


class CreateBookingRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    eventTypeId: StrictInt
    startAt: str
    guestName: str
    guestContact: str

    @field_validator("startAt")
    @classmethod
    def validate_start_at(cls, value: str) -> str:
        return format_utc(_parse_start_at(value))

    @field_validator("guestName")
    @classmethod
    def validate_guest_name(cls, value: str) -> str:
        return _validate_guest_name(value)

    @field_validator("guestContact")
    @classmethod
    def validate_guest_contact(cls, value: str) -> str:
        return _validate_guest_contact(value)


def _ensure_slot_is_bookable(
    event_type: EventType,
    start_utc: datetime,
    settings: Settings,
) -> datetime:
    schedule = load_owner_schedule(settings.timezone, settings.working_hours)
    now_utc = settings.now_utc()
    first_day, last_day = booking_window(now_utc, schedule.zone)
    local_start = start_utc.astimezone(schedule.zone)

    if local_start.date() < first_day or local_start.date() > last_day:
        raise ApiError(
            422,
            "validation_error",
            "Ошибка валидации",
            [
                {
                    "field": "startAt",
                    "message": "Время вне окна записи",
                }
            ],
        )

    candidates = generate_candidate_slots(
        local_start.date(),
        event_type.durationMinutes,
        schedule,
    )
    candidate = next(
        (slot for slot in candidates if slot.start_utc == start_utc),
        None,
    )
    if candidate is None:
        raise ApiError(
            422,
            "validation_error",
            "Ошибка валидации",
            [
                {
                    "field": "startAt",
                    "message": "Слот недоступен для записи",
                }
            ],
        )
    return candidate.end_utc


def _event_type_in_transaction(
    connection: sqlite3.Connection,
    event_type_id: int,
) -> EventType:
    return _row_to_event_type(_get_row(connection, event_type_id))


def create_booking(
    database_path: Path,
    payload: CreateBookingRequest,
    settings: Settings,
) -> Booking:
    start_utc = _parse_start_at(payload.startAt)
    with transaction(database_path) as connection:
        event_type = _event_type_in_transaction(
            connection,
            payload.eventTypeId,
        )
        end_utc = _ensure_slot_is_bookable(event_type, start_utc, settings)
        start_at = format_utc(start_utc)
        end_at = format_utc(end_utc)

        conflict = connection.execute(
            "SELECT id FROM bookings "
            "WHERE status = 'active' AND start_at < ? AND end_at > ? "
            "LIMIT 1",
            (end_at, start_at),
        ).fetchone()
        if conflict is not None:
            raise ApiError(
                409,
                "slot_conflict",
                "Это время уже занято. Выберите другой слот.",
            )

        cursor = connection.execute(
            "INSERT INTO bookings "
            "(event_type_id, start_at, end_at, guest_name, guest_contact, status) "
            "VALUES (?, ?, ?, ?, ?, 'active')",
            (
                event_type.id,
                start_at,
                end_at,
                payload.guestName,
                payload.guestContact,
            ),
        )
        return Booking(
            id=int(cursor.lastrowid or 0),
            eventTypeId=event_type.id,
            startAt=start_at,
            endAt=end_at,
        )
