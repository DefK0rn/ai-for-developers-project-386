import re
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

_DAY_ALIASES = {
    "mon": 0,
    "monday": 0,
    "tue": 1,
    "tues": 1,
    "tuesday": 1,
    "wed": 2,
    "wednesday": 2,
    "thu": 3,
    "thur": 3,
    "thurs": 3,
    "thursday": 3,
    "fri": 4,
    "friday": 4,
    "sat": 5,
    "saturday": 5,
    "sun": 6,
    "sunday": 6,
}

_DAY_PATTERN = (
    r"mon(?:day)?|tue(?:sday|s)?|wed(?:nesday)?|"
    r"thu(?:rsday|rs|r)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?"
)
_DAYS_RE = re.compile(
    rf"^(?P<days>{_DAY_PATTERN})(?:\s*-\s*(?P<end>{_DAY_PATTERN}))?\s*(?P<rest>.*)$",
    re.IGNORECASE,
)
_INTERVAL_RE = re.compile(
    r"^(?P<start_h>\d{1,2}):(?P<start_m>\d{2})\s*-\s*"
    r"(?P<end_h>\d{1,2}):(?P<end_m>\d{2})$"
)


@dataclass(frozen=True)
class WorkingInterval:
    start_hour: int
    end_hour: int


@dataclass(frozen=True)
class OwnerSchedule:
    timezone_name: str
    zone: ZoneInfo
    days: tuple[tuple[WorkingInterval, ...], ...]


@dataclass(frozen=True)
class BusyInterval:
    start_utc: datetime
    end_utc: datetime


@dataclass(frozen=True)
class GeneratedSlot:
    start_utc: datetime
    end_utc: datetime


def _parse_intervals(raw: str) -> list[WorkingInterval]:
    parts = [part.strip() for part in re.split(r"[|]", raw) if part.strip()]
    if not parts:
        raise ValueError("Не указаны рабочие интервалы")  # noqa: RUF001
    intervals: list[WorkingInterval] = []
    for part in parts:
        match = _INTERVAL_RE.match(part)
        if match is None:
            raise ValueError(f"Нераспознаваемый рабочий интервал: {part}")
        if int(match.group("start_m")) != 0 or int(match.group("end_m")) != 0:
            raise ValueError("Границы рабочих интервалов должны быть в целые часы")
        start_hour = int(match.group("start_h"))
        end_hour = int(match.group("end_h"))
        if not 0 <= start_hour <= 23 or not 1 <= end_hour <= 24:
            raise ValueError("Недопустимые часы рабочего интервала")
        if start_hour >= end_hour:
            raise ValueError("Начало интервала должно быть меньше конца")
        intervals.append(WorkingInterval(start_hour=start_hour, end_hour=end_hour))
    return intervals


def _expand_days(start_token: str, end_token: str | None) -> list[int]:
    try:
        start_day = _DAY_ALIASES[start_token.lower()]
        if end_token is None:
            return [start_day]
        end_day = _DAY_ALIASES[end_token.lower()]
    except KeyError as error:
        raise ValueError(f"Неизвестный день недели: {error.args[0]}") from error
    if end_day < start_day:
        raise ValueError("Диапазон дней недели не должен переходить через воскресенье")
    return list(range(start_day, end_day + 1))


def normalize_working_hours(raw: str) -> str:
    return (
        raw.replace("\u2013", "-")
        .replace("\u2014", "-")
        .replace("\u2212", "-")
        .strip()
    )


def parse_working_hours(raw: str) -> tuple[tuple[WorkingInterval, ...], ...]:
    normalized = normalize_working_hours(raw)
    if not normalized:
        raise ValueError("Расписание рабочих часов не может быть пустым")

    raw_days: list[list[WorkingInterval]] = [[] for _ in range(7)]
    current_days: list[int] | None = None

    groups = [group for group in re.split(r"[;\n]+", normalized) if group.strip()]
    if not groups:
        raise ValueError("Расписание рабочих часов не может быть пустым")

    for group in groups:
        parts = [part.strip() for part in group.split(",")]
        for part in parts:
            if not part:
                raise ValueError("Пустой элемент в расписании рабочих часов")
            match = _DAYS_RE.match(part)
            if match is not None:
                days = _expand_days(match.group("days"), match.group("end"))
                rest = match.group("rest").strip()
                if rest.startswith((":", "=")):
                    rest = rest[1:].strip()
                lowered = rest.lower()
                if not rest or lowered in {"off", "closed", "-"}:
                    intervals: list[WorkingInterval] = []
                else:
                    intervals = _parse_intervals(rest)
                for day in days:
                    raw_days[day].extend(intervals)
                current_days = days
            else:
                if current_days is None:
                    raise ValueError(
                        f"Интервал без указания дня недели: {part}"
                    )
                intervals = _parse_intervals(part)
                for day in current_days:
                    raw_days[day].extend(intervals)

    schedule_days: list[tuple[WorkingInterval, ...]] = []
    for intervals in raw_days:
        ordered = sorted(intervals, key=lambda item: (item.start_hour, item.end_hour))
        merged: list[WorkingInterval] = []
        for interval in ordered:
            if merged and interval.start_hour < merged[-1].end_hour:
                raise ValueError("Рабочие интервалы не должны пересекаться")
            if merged and interval.start_hour == merged[-1].end_hour:
                previous = merged[-1]
                merged[-1] = WorkingInterval(
                    start_hour=previous.start_hour,
                    end_hour=interval.end_hour,
                )
            else:
                merged.append(interval)
        schedule_days.append(tuple(merged))

    if not any(schedule_days):
        raise ValueError("Должен быть хотя бы один рабочий интервал")
    return tuple(schedule_days)


def load_owner_schedule(timezone_name: str, working_hours: str) -> OwnerSchedule:
    if not timezone_name.strip():
        raise ValueError("Часовой пояс Владельца не задан")
    try:
        zone = ZoneInfo(timezone_name)
    except (ZoneInfoNotFoundError, ValueError) as error:
        raise ValueError(f"Неизвестный часовой пояс: {timezone_name}") from error
    days = parse_working_hours(working_hours)
    return OwnerSchedule(timezone_name=timezone_name, zone=zone, days=days)


def _localize_existing(
    naive: datetime,
    zone: ZoneInfo,
) -> datetime | None:
    candidate = naive.replace(tzinfo=zone, fold=0)
    roundtrip = candidate.astimezone(UTC).astimezone(zone)
    if roundtrip.replace(tzinfo=None) != naive:
        return None
    return candidate


def _local_boundary_utc(naive: datetime, zone: ZoneInfo) -> datetime:
    return naive.replace(tzinfo=zone, fold=0).astimezone(UTC)


def booking_window(now_utc: datetime, zone: ZoneInfo) -> tuple[date, date]:
    local_today = now_utc.astimezone(zone).date()
    first_day = local_today + timedelta(days=1)
    last_day = first_day + timedelta(days=13)
    return first_day, last_day


def generate_candidate_slots(
    day: date,
    duration_minutes: int,
    schedule: OwnerSchedule,
) -> list[GeneratedSlot]:
    day_intervals = schedule.days[day.weekday()]
    slots: list[GeneratedSlot] = []
    midnight = datetime.combine(day, time(0, 0))

    for interval in day_intervals:
        start_boundary_naive = midnight + timedelta(hours=interval.start_hour)
        end_boundary_naive = midnight + timedelta(hours=interval.end_hour)
        end_boundary_utc = _local_boundary_utc(end_boundary_naive, schedule.zone)

        current = start_boundary_naive
        while current < end_boundary_naive:
            localized = _localize_existing(current, schedule.zone)
            if localized is not None:
                start_utc = localized.astimezone(UTC)
                end_utc = start_utc + timedelta(minutes=duration_minutes)
                if end_utc <= end_boundary_utc:
                    slots.append(
                        GeneratedSlot(start_utc=start_utc, end_utc=end_utc)
                    )
            current += timedelta(hours=1)
    return slots


def available_slots(
    day: date,
    duration_minutes: int,
    schedule: OwnerSchedule,
    busy: list[BusyInterval],
) -> list[GeneratedSlot]:
    result: list[GeneratedSlot] = []
    for slot in generate_candidate_slots(day, duration_minutes, schedule):
        if any(
            slot.start_utc < busy_item.end_utc
            and slot.end_utc > busy_item.start_utc
            for busy_item in busy
        ):
            continue
        result.append(slot)
    return result


def format_utc(moment: datetime) -> str:
    return moment.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
