from datetime import UTC, datetime
from pathlib import Path
from typing import Any, cast

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.schedule import parse_working_hours

AUTH = {"X-Owner-Token": "test-owner-secret"}


def make_client(tmp_path: Path, **overrides: Any) -> TestClient:
    params: dict[str, Any] = {
        "database_path": tmp_path / "calendar.sqlite3",
        "owner_secret": "test-owner-secret",
        "fixed_now": "2026-01-15T10:00:00Z",
    }
    params.update(overrides)
    return TestClient(create_app(Settings(**params)))


def create_event(client: TestClient, duration_minutes: int = 60) -> dict[str, Any]:
    response = client.post(
        "/api/event-types",
        json={"name": "Звонок", "durationMinutes": duration_minutes},
        headers=AUTH,
    )
    assert response.status_code == 201, response.text
    return cast(dict[str, Any], response.json())


def test_slots_return_14_day_window_from_tomorrow_owner_date(
    tmp_path: Path,
) -> None:
    with make_client(tmp_path) as client:
        event_type = create_event(client)
        response = client.get(f"/api/event-types/{event_type['id']}/slots")

    assert response.status_code == 200
    data = response.json()
    assert data["eventTypeId"] == event_type["id"]
    assert data["timezone"] == "Europe/Moscow"
    assert data["window"] == {"from": "2026-01-16", "to": "2026-01-29"}
    assert len(data["days"]) == 14
    assert [day["date"] for day in data["days"][:4]] == [
        "2026-01-16",
        "2026-01-17",
        "2026-01-18",
        "2026-01-19",
    ]
    assert data["days"][-1]["date"] == "2026-01-29"

    friday = data["days"][0]
    assert len(friday["slots"]) == 9
    assert friday["slots"][0] == {
        "startAt": "2026-01-16T06:00:00Z",
        "endAt": "2026-01-16T07:00:00Z",
    }
    assert friday["slots"][-1] == {
        "startAt": "2026-01-16T14:00:00Z",
        "endAt": "2026-01-16T15:00:00Z",
    }
    assert data["days"][1]["slots"] == []
    assert data["days"][2]["slots"] == []


@pytest.mark.parametrize(
    ("duration_minutes", "expected_count", "last_start", "last_end"),
    [
        (120, 8, "2026-01-16T13:00:00Z", "2026-01-16T15:00:00Z"),
        (480, 2, "2026-01-16T07:00:00Z", "2026-01-16T15:00:00Z"),
    ],
)
def test_event_duration_must_fit_into_working_interval(
    tmp_path: Path,
    duration_minutes: int,
    expected_count: int,
    last_start: str,
    last_end: str,
) -> None:
    with make_client(tmp_path) as client:
        event_type = create_event(client, duration_minutes)
        response = client.get(f"/api/event-types/{event_type['id']}/slots")

    assert response.status_code == 200
    slots = response.json()["days"][0]["slots"]
    assert len(slots) == expected_count
    assert slots[-1] == {"startAt": last_start, "endAt": last_end}


def test_multiple_daily_intervals_and_custom_weekend(tmp_path: Path) -> None:
    with make_client(
        tmp_path,
        fixed_now="2026-01-18T10:00:00Z",
        timezone="Europe/Moscow",
        working_hours="Mon 09:00-12:00, 13:00-18:00; Sat 10:00-12:00",
    ) as client:
        event_type = create_event(client, 120)
        response = client.get(f"/api/event-types/{event_type['id']}/slots")

    assert response.status_code == 200
    days = response.json()["days"]
    monday = days[0]
    assert monday["date"] == "2026-01-19"
    starts = [slot["startAt"] for slot in monday["slots"]]
    assert starts == [
        "2026-01-19T06:00:00Z",
        "2026-01-19T07:00:00Z",
        "2026-01-19T10:00:00Z",
        "2026-01-19T11:00:00Z",
        "2026-01-19T12:00:00Z",
        "2026-01-19T13:00:00Z",
    ]
    saturday = next(day for day in days if day["date"] == "2026-01-24")
    assert [slot["startAt"] for slot in saturday["slots"]] == [
        "2026-01-24T07:00:00Z"
    ]


def test_slots_unknown_event_type_returns_404(tmp_path: Path) -> None:
    with make_client(tmp_path) as client:
        response = client.get("/api/event-types/999/slots")

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "event_type_not_found"


def test_dst_spring_forward_skips_nonexistent_local_slot(tmp_path: Path) -> None:
    with make_client(
        tmp_path,
        fixed_now="2026-03-28T10:00:00Z",
        timezone="Europe/Berlin",
        working_hours="Sun 00:00-06:00",
    ) as client:
        event_type = create_event(client, 60)
        response = client.get(f"/api/event-types/{event_type['id']}/slots")

    assert response.status_code == 200
    days = response.json()["days"]
    sunday = next(day for day in days if day["date"] == "2026-03-29")
    assert [slot["startAt"] for slot in sunday["slots"]] == [
        "2026-03-28T23:00:00Z",
        "2026-03-29T00:00:00Z",
        "2026-03-29T01:00:00Z",
        "2026-03-29T02:00:00Z",
        "2026-03-29T03:00:00Z",
    ]


def test_dst_fall_back_uses_first_occurrence_fold_zero(tmp_path: Path) -> None:
    with make_client(
        tmp_path,
        fixed_now="2026-10-24T10:00:00Z",
        timezone="Europe/Berlin",
        working_hours="Sun 00:00-06:00",
    ) as client:
        event_type = create_event(client, 60)
        response = client.get(f"/api/event-types/{event_type['id']}/slots")

    assert response.status_code == 200
    days = response.json()["days"]
    sunday = next(day for day in days if day["date"] == "2026-10-25")
    starts = [slot["startAt"] for slot in sunday["slots"]]
    assert len(starts) == 6
    assert starts[0] == "2026-10-24T22:00:00Z"
    assert starts[1] == "2026-10-24T23:00:00Z"
    assert starts[2] == "2026-10-25T00:00:00Z"
    assert starts[3] == "2026-10-25T02:00:00Z"


@pytest.mark.parametrize(
    ("timezone_name", "working_hours"),
    [
        ("Mars/Phobos", "Mon-Fri 09:00-18:00"),
        ("Europe/Moscow", "not a schedule"),
        ("Europe/Moscow", "Mon 15:00-12:00"),
        ("Europe/Moscow", "Mon 09:00-12:00, 11:00-13:00"),
        ("Europe/Moscow", "Mon 09:30-18:00"),
        ("Europe/Moscow", "Mon-Fri off"),
    ],
)
def test_invalid_owner_configuration_fails_fast(
    tmp_path: Path,
    timezone_name: str,
    working_hours: str,
) -> None:
    with pytest.raises(ValueError):
        Settings(
            database_path=tmp_path / "calendar.sqlite3",
            owner_secret="test-owner-secret",  # noqa: S106
            timezone=timezone_name,
            working_hours=working_hours,
        )


def test_working_hours_parser_merges_adjacent_intervals() -> None:
    days = parse_working_hours("Mon 09:00-12:00, 12:00-18:00")
    assert [(iv.start_hour, iv.end_hour) for iv in days[0]] == [(9, 18)]
    assert all(days[index] == () for index in range(1, 7))


def test_owner_config_returns_custom_working_hours(tmp_path: Path) -> None:
    with make_client(
        tmp_path,
        timezone="Europe/Berlin",
        working_hours="Mon-Fri 10:00-16:00",
    ) as client:
        response = client.get("/api/owner-config", headers=AUTH)

    assert response.status_code == 200
    assert response.json() == {
        "timezone": "Europe/Berlin",
        "workingHours": "Mon-Fri 10:00-16:00",
    }


def test_settings_now_utc_uses_timezone_utc() -> None:
    settings = Settings(
        owner_secret="test-owner-secret",  # noqa: S106
        fixed_now="2026-01-15T13:00:00+03:00",
    )
    assert settings.now_utc() == datetime(2026, 1, 15, 10, tzinfo=UTC)
