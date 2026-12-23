from datetime import UTC, datetime, timedelta
from pathlib import Path

from pydantic import BaseModel

from app.config import Settings
from app.db import database
from app.event_types import get_event_type
from app.schedule import (
    BusyInterval,
    available_slots,
    booking_window,
    format_utc,
    load_owner_schedule,
)


class Slot(BaseModel):
    startAt: str
    endAt: str


class SlotDay(BaseModel):
    date: str
    slots: list[Slot]


class EventTypeSlots(BaseModel):
    eventTypeId: int
    timezone: str
    window: dict[str, str]
    days: list[SlotDay]


def _parse_utc(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(
        UTC
    )


def _active_busy_intervals(database_path: Path) -> list[BusyInterval]:
    with database(database_path) as connection:
        rows = connection.execute(
            "SELECT start_at, end_at FROM bookings WHERE status = 'active'"
        ).fetchall()
    return [
        BusyInterval(
            start_utc=_parse_utc(str(row["start_at"])),
            end_utc=_parse_utc(str(row["end_at"])),
        )
        for row in rows
    ]


def get_event_type_slots(
    database_path: Path,
    event_type_id: int,
    settings: Settings,
) -> EventTypeSlots:
    event_type = get_event_type(database_path, event_type_id)
    schedule = load_owner_schedule(settings.timezone, settings.working_hours)
    now_utc = settings.now_utc()
    first_day, last_day = booking_window(now_utc, schedule.zone)
    busy = _active_busy_intervals(database_path)

    days: list[SlotDay] = []
    day = first_day
    while day <= last_day:
        generated = available_slots(day, event_type.durationMinutes, schedule, busy)
        days.append(
            SlotDay(
                date=day.isoformat(),
                slots=[
                    Slot(
                        startAt=format_utc(slot.start_utc),
                        endAt=format_utc(slot.end_utc),
                    )
                    for slot in generated
                ],
            )
        )
        day += timedelta(days=1)

    return EventTypeSlots(
        eventTypeId=event_type.id,
        timezone=settings.timezone,
        window={"from": first_day.isoformat(), "to": last_day.isoformat()},
        days=days,
    )
