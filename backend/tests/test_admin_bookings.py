import sqlite3
from pathlib import Path
from typing import Any, cast

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

AUTH = {"X-Owner-Token": "test-owner-secret"}
FIXED_NOW = "2026-01-15T10:00:00Z"


def make_client(tmp_path: Path) -> TestClient:
    settings = Settings(
        database_path=tmp_path / "calendar.sqlite3",
        owner_secret="test-owner-secret",  # noqa: S106
        fixed_now=FIXED_NOW,
    )
    return TestClient(create_app(settings))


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


def book(
    client: TestClient,
    event_type_id: int,
    start_at: str,
    guest_name: str = "Анна",
    guest_contact: str = "@anna",
) -> dict[str, Any]:
    response = client.post(
        "/api/bookings",
        json={
            "eventTypeId": event_type_id,
            "startAt": start_at,
            "guestName": guest_name,
            "guestContact": guest_contact,
        },
    )
    assert response.status_code == 201, response.text
    return cast(dict[str, Any], response.json())


def insert_booking(
    database_path: Path,
    event_type_id: int,
    start_at: str,
    end_at: str,
    status: str,
) -> None:
    with sqlite3.connect(database_path) as connection:
        connection.execute(
            "INSERT INTO bookings "
            "(event_type_id, start_at, end_at, guest_name, guest_contact, status) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (
                event_type_id,
                start_at,
                end_at,
                "Прошлый Гость",
                "old@example.com",
                status,
            ),
        )


def test_admin_bookings_list_filters_future_sorts_and_handles_cancelled(
    tmp_path: Path,
) -> None:
    with make_client(tmp_path) as client:
        event_type = create_event_type(client, "Знакомство")
        first = book(
            client,
            event_type["id"],
            "2026-01-16T06:00:00Z",
            guest_name="Первый",
        )
        second = book(
            client,
            event_type["id"],
            "2026-01-16T08:00:00Z",
            guest_name="Второй",
        )
        to_cancel = book(
            client,
            event_type["id"],
            "2026-01-16T07:00:00Z",
            guest_name="Отменённый",
        )
        assert (
            client.delete(
                f"/api/bookings/{to_cancel['id']}",
                headers=AUTH,
            ).status_code
            == 204
        )
        replacement = book(
            client,
            event_type["id"],
            "2026-01-16T07:00:00Z",
            guest_name="Замена",
        )

        database_path = tmp_path / "calendar.sqlite3"
        insert_booking(
            database_path,
            event_type["id"],
            "2026-01-15T05:00:00Z",
            "2026-01-15T06:00:00Z",
            "active",
        )
        insert_booking(
            database_path,
            event_type["id"],
            "2026-01-15T06:00:00Z",
            "2026-01-15T07:00:00Z",
            "cancelled",
        )

        active_response = client.get("/api/bookings", headers=AUTH)
        all_response = client.get(
            "/api/bookings",
            params={"includeCancelled": "true"},
            headers=AUTH,
        )

    assert active_response.status_code == 200
    active_items = active_response.json()
    assert [item["id"] for item in active_items] == [
        first["id"],
        replacement["id"],
        second["id"],
    ]
    assert active_items[0] == {
        "id": first["id"],
        "eventTypeId": event_type["id"],
        "eventTypeName": "Знакомство",
        "startAt": "2026-01-16T06:00:00Z",
        "endAt": "2026-01-16T07:00:00Z",
        "guestName": "Первый",
        "guestContact": "@anna",
        "status": "active",
    }
    assert all(item["status"] == "active" for item in active_items)

    assert all_response.status_code == 200
    all_items = all_response.json()
    assert [item["id"] for item in all_items] == [
        first["id"],
        to_cancel["id"],
        replacement["id"],
        second["id"],
    ]
    assert all_items[1]["status"] == "cancelled"
    assert all_items[1]["guestName"] == "Отменённый"
    assert all(item["startAt"] > FIXED_NOW for item in all_items)


def test_admin_bookings_rejects_invalid_include_cancelled(tmp_path: Path) -> None:
    with make_client(tmp_path) as client:
        response = client.get(
            "/api/bookings",
            params={"includeCancelled": "not-a-bool"},
            headers=AUTH,
        )

    assert response.status_code == 400
    assert response.json()["error"]["code"] == "bad_request"


def test_cancel_booking_is_idempotent_frees_slot_and_unknown_is_404(
    tmp_path: Path,
) -> None:
    with make_client(tmp_path) as client:
        event_type = create_event_type(client)
        booking = book(client, event_type["id"], "2026-01-16T06:00:00Z")
        before_slots = client.get(
            f"/api/event-types/{event_type['id']}/slots"
        ).json()
        first_cancel = client.delete(
            f"/api/bookings/{booking['id']}",
            headers=AUTH,
        )
        second_cancel = client.delete(
            f"/api/bookings/{booking['id']}",
            headers=AUTH,
        )
        after_slots = client.get(
            f"/api/event-types/{event_type['id']}/slots"
        ).json()
        new_booking = client.post(
            "/api/bookings",
            json={
                "eventTypeId": event_type["id"],
                "startAt": "2026-01-16T06:00:00Z",
                "guestName": "Новый Гость",
                "guestContact": "@new",
            },
        )
        unknown = client.delete("/api/bookings/999", headers=AUTH)

    assert "2026-01-16T06:00:00Z" not in [
        slot["startAt"] for slot in before_slots["days"][0]["slots"]
    ]
    assert first_cancel.status_code == 204
    assert second_cancel.status_code == 204
    assert "2026-01-16T06:00:00Z" in [
        slot["startAt"] for slot in after_slots["days"][0]["slots"]
    ]
    assert new_booking.status_code == 201
    assert unknown.status_code == 404
    assert unknown.json()["error"]["code"] == "booking_not_found"


def test_delete_event_type_with_any_booking_returns_409(tmp_path: Path) -> None:
    with make_client(tmp_path) as client:
        used_event_type = create_event_type(client, "Занятый")
        unused_event_type = create_event_type(client, "Свободный")
        booking = book(client, used_event_type["id"], "2026-01-16T06:00:00Z")
        assert (
            client.delete(
                f"/api/bookings/{booking['id']}",
                headers=AUTH,
            ).status_code
            == 204
        )

        blocked = client.delete(
            f"/api/event-types/{used_event_type['id']}",
            headers=AUTH,
        )
        still_there = client.get(f"/api/event-types/{used_event_type['id']}")
        allowed = client.delete(
            f"/api/event-types/{unused_event_type['id']}",
            headers=AUTH,
        )

    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "event_type_in_use"
    assert still_there.status_code == 200
    assert allowed.status_code == 204
