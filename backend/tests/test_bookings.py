from pathlib import Path
from typing import Any, cast

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

AUTH = {"X-Owner-Token": "test-owner-secret"}
FIXED_NOW = "2026-01-15T10:00:00Z"


def make_client(tmp_path: Path, **overrides: Any) -> TestClient:
    params: dict[str, Any] = {
        "database_path": tmp_path / "calendar.sqlite3",
        "owner_secret": "test-owner-secret",
        "fixed_now": FIXED_NOW,
    }
    params.update(overrides)
    return TestClient(create_app(Settings(**params)))


def create_event_type(
    client: TestClient,
    name: str = "Знакомство",
    duration_minutes: int = 60,
) -> dict[str, Any]:
    response = client.post(
        "/api/event-types",
        json={"name": name, "durationMinutes": duration_minutes},
        headers=AUTH,
    )
    assert response.status_code == 201, response.text
    return cast(dict[str, Any], response.json())


def booking_body(
    event_type_id: int,
    start_at: str = "2026-01-16T06:00:00Z",
    guest_name: str = "  Анна  ",
    guest_contact: str = "  @anna  ",
) -> dict[str, Any]:
    return {
        "eventTypeId": event_type_id,
        "startAt": start_at,
        "guestName": guest_name,
        "guestContact": guest_contact,
    }


def test_create_booking_trims_fields_and_returns_utc_bounds(tmp_path: Path) -> None:
    with make_client(tmp_path) as client:
        event_type = create_event_type(client)
        response = client.post(
            "/api/bookings",
            json=booking_body(event_type["id"]),
        )

    assert response.status_code == 201, response.text
    payload = response.json()
    assert payload == {
        "id": 1,
        "eventTypeId": event_type["id"],
        "startAt": "2026-01-16T06:00:00Z",
        "endAt": "2026-01-16T07:00:00Z",
    }


def test_create_booking_accepts_non_utc_start_and_stores_utc(tmp_path: Path) -> None:
    with make_client(tmp_path) as client:
        event_type = create_event_type(client)
        response = client.post(
            "/api/bookings",
            json=booking_body(event_type["id"], "2026-01-16T09:00:00+03:00"),
        )

    assert response.status_code == 201
    assert response.json()["startAt"] == "2026-01-16T06:00:00Z"
    assert response.json()["endAt"] == "2026-01-16T07:00:00Z"


def test_create_booking_unknown_event_type_returns_404(tmp_path: Path) -> None:
    with make_client(tmp_path) as client:
        response = client.post(
            "/api/bookings",
            json=booking_body(999),
        )

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "event_type_not_found"


@pytest.mark.parametrize(
    ("overrides", "field"),
    [
        ({"guestName": "   "}, "guestName"),
        ({"guestName": "x" * 101}, "guestName"),
        ({"guestContact": "   "}, "guestContact"),
        ({"guestContact": "x" * 201}, "guestContact"),
        ({"startAt": "not-a-date"}, "startAt"),
        ({"startAt": "2026-01-16T09:00:00"}, "startAt"),
        ({"startAt": "2026-01-15T06:00:00Z"}, "startAt"),
        ({"startAt": "2026-01-30T06:00:00Z"}, "startAt"),
        ({"startAt": "2026-01-16T05:00:00Z"}, "startAt"),
        ({"startAt": "2026-01-16T06:30:00Z"}, "startAt"),
        ({"startAt": "2026-01-16T21:00:00Z"}, "startAt"),
        ({"extra": "x"}, "extra"),
    ],
)
def test_create_booking_validation_errors(
    tmp_path: Path,
    overrides: dict[str, Any],
    field: str,
) -> None:
    with make_client(tmp_path) as client:
        event_type = create_event_type(client)
        body = {**booking_body(event_type["id"]), **overrides}
        response = client.post("/api/bookings", json=body)

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "validation_error"
    assert any(detail["field"] == field for detail in error["details"])


def test_duration_must_fit_before_working_interval_end(tmp_path: Path) -> None:
    with make_client(tmp_path) as client:
        event_type = create_event_type(client, duration_minutes=120)
        response = client.post(
            "/api/bookings",
            json=booking_body(event_type["id"], "2026-01-16T14:00:00Z"),
        )

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["details"] == [
        {"field": "startAt", "message": "Слот недоступен для записи"}
    ]


def test_overlapping_active_booking_returns_409_without_foreign_data(
    tmp_path: Path,
) -> None:
    with make_client(tmp_path) as client:
        first_type = create_event_type(
            client,
            name="Первый",
            duration_minutes=120,
        )
        second_type = create_event_type(client, name="Второй")
        first = client.post(
            "/api/bookings",
            json=booking_body(
                first_type["id"],
                "2026-01-16T06:00:00Z",
                guest_name="Секретное Имя",
                guest_contact="secret@example.com",
            ),
        )
        assert first.status_code == 201

        conflict = client.post(
            "/api/bookings",
            json=booking_body(
                second_type["id"],
                "2026-01-16T07:00:00Z",
                guest_name="Другой Гость",
                guest_contact="other@example.com",
            ),
        )

    assert conflict.status_code == 409
    assert conflict.json() == {
        "error": {
            "code": "slot_conflict",
            "message": "Это время уже занято. Выберите другой слот.",
        }
    }
    assert "Секретное Имя" not in conflict.text
    assert "secret@example.com" not in conflict.text


def test_partially_overlapping_booking_of_different_duration_returns_409(
    tmp_path: Path,
) -> None:
    with make_client(tmp_path) as client:
        first_type = create_event_type(client, name="Два часа", duration_minutes=120)
        second_type = create_event_type(client, name="Три часа", duration_minutes=180)
        first = client.post(
            "/api/bookings",
            json=booking_body(first_type["id"], "2026-01-16T07:00:00Z"),
        )
        conflict = client.post(
            "/api/bookings",
            json=booking_body(second_type["id"], "2026-01-16T08:00:00Z"),
        )

    assert first.status_code == 201
    assert conflict.status_code == 409
    assert conflict.json()["error"]["code"] == "slot_conflict"


def test_adjacent_bookings_are_allowed_and_overlaps_are_excluded_from_slots(
    tmp_path: Path,
) -> None:
    with make_client(tmp_path) as client:
        event_type = create_event_type(client)
        first = client.post(
            "/api/bookings",
            json=booking_body(event_type["id"], "2026-01-16T06:00:00Z"),
        )
        adjacent = client.post(
            "/api/bookings",
            json=booking_body(event_type["id"], "2026-01-16T07:00:00Z"),
        )
        slots_response = client.get(f"/api/event-types/{event_type['id']}/slots")

    assert first.status_code == 201
    assert adjacent.status_code == 201
    friday_slots = slots_response.json()["days"][0]["slots"]
    starts = [slot["startAt"] for slot in friday_slots]
    assert "2026-01-16T06:00:00Z" not in starts
    assert "2026-01-16T07:00:00Z" not in starts
    assert "2026-01-16T08:00:00Z" in starts


def test_repeated_request_with_same_data_gets_409(tmp_path: Path) -> None:
    with make_client(tmp_path) as client:
        event_type = create_event_type(client)
        body = booking_body(event_type["id"])
        first = client.post("/api/bookings", json=body)
        second = client.post("/api/bookings", json=body)

    assert first.status_code == 201
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "slot_conflict"
