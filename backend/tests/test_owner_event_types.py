from pathlib import Path
from typing import Any, cast

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app

AUTH = {"X-Owner-Token": "test-owner-secret"}


def create_event_type(
    client: TestClient,
    name: str = "Знакомство",
    description: str | None = "Короткая встреча",
    duration_minutes: int = 60,
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "name": name,
        "durationMinutes": duration_minutes,
    }
    if description is not None:
        body["description"] = description
    response = client.post("/api/event-types", json=body, headers=AUTH)
    assert response.status_code == 201, response.text
    return cast(dict[str, Any], response.json())


def test_admin_endpoints_require_valid_owner_token(client: TestClient) -> None:
    create_response = client.post(
        "/api/event-types",
        json={"name": "Без токена", "durationMinutes": 60},
    )
    assert create_response.status_code == 401
    assert create_response.json()["error"]["code"] == "unauthorized"

    wrong_token_response = client.post(
        "/api/event-types",
        json={"name": "Неверный токен", "durationMinutes": 60},
        headers={"X-Owner-Token": "wrong"},
    )
    assert wrong_token_response.status_code == 401
    assert wrong_token_response.json()["error"]["code"] == "unauthorized"
    assert "details" not in wrong_token_response.json()["error"]

    assert client.patch("/api/event-types/1", json={}).status_code == 401
    assert client.delete("/api/event-types/1").status_code == 401
    assert client.get("/api/bookings").status_code == 401
    assert client.delete("/api/bookings/1").status_code == 401
    assert client.get("/api/owner-config").status_code == 401


def test_create_get_update_and_delete_event_type(client: TestClient) -> None:
    created = create_event_type(
        client,
        name="  Знакомство  ",
        description="  Короткая встреча  ",
        duration_minutes=120,
    )
    assert created["name"] == "Знакомство"
    assert created["description"] == "Короткая встреча"
    assert created["durationMinutes"] == 120
    event_type_id = int(created["id"])

    get_response = client.get(f"/api/event-types/{event_type_id}")
    assert get_response.status_code == 200
    assert get_response.json() == created

    list_response = client.get("/api/event-types")
    assert list_response.status_code == 200
    assert list_response.json() == [created]

    patch_response = client.patch(
        f"/api/event-types/{event_type_id}",
        json={"description": "  Обновлено  ", "durationMinutes": 180},
        headers=AUTH,
    )
    assert patch_response.status_code == 200
    assert patch_response.json() == {
        "id": event_type_id,
        "name": "Знакомство",
        "description": "Обновлено",
        "durationMinutes": 180,
    }

    delete_response = client.delete(
        f"/api/event-types/{event_type_id}",
        headers=AUTH,
    )
    assert delete_response.status_code == 204
    assert client.get(f"/api/event-types/{event_type_id}").status_code == 404
    assert client.get("/api/event-types").json() == []


def test_event_type_name_is_unique_case_insensitively(client: TestClient) -> None:
    create_event_type(client, name="Знакомство")

    duplicate = client.post(
        "/api/event-types",
        json={"name": "  " + "знакомство".upper() + " ", "durationMinutes": 60},
        headers=AUTH,
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "event_type_name_taken"

    other = create_event_type(client, name="Обсуждение")
    rename = client.patch(
        f"/api/event-types/{int(other['id'])}",
        json={"name": "знакомство"},
        headers=AUTH,
    )
    assert rename.status_code == 409
    assert rename.json()["error"]["code"] == "event_type_name_taken"


def test_update_event_type_allows_keeping_own_name(client: TestClient) -> None:
    created = create_event_type(client, name="Знакомство")
    response = client.patch(
        f"/api/event-types/{int(created['id'])}",
        json={"name": "Знакомство", "durationMinutes": 60},
        headers=AUTH,
    )
    assert response.status_code == 200
    assert response.json()["name"] == "Знакомство"


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"name": "   ", "durationMinutes": 60}, "name"),
        ({"name": "x" * 101, "durationMinutes": 60}, "name"),
        ({"name": "Ок", "durationMinutes": 59}, "durationMinutes"),
        ({"name": "Ок", "durationMinutes": 61}, "durationMinutes"),
        ({"name": "Ок", "durationMinutes": 540}, "durationMinutes"),
        (
            {"name": "Ок", "durationMinutes": 60, "description": "x" * 1001},
            "description",
        ),
        ({"name": "Ок", "durationMinutes": 60, "extra": True}, "extra"),
    ],
)
def test_create_event_type_validation_errors(
    client: TestClient,
    body: dict[str, object],
    field: str,
) -> None:
    response = client.post("/api/event-types", json=body, headers=AUTH)
    assert response.status_code == 422
    payload = response.json()["error"]
    assert payload["code"] == "validation_error"
    assert any(detail["field"] == field for detail in payload["details"])


def test_patch_event_type_rejects_null_and_extra_fields(client: TestClient) -> None:
    created = create_event_type(client)
    url = f"/api/event-types/{int(created['id'])}"

    null_name = client.patch(url, json={"name": None}, headers=AUTH)
    assert null_name.status_code == 422
    assert null_name.json()["error"]["code"] == "validation_error"

    extra = client.patch(url, json={"unknown": 1}, headers=AUTH)
    assert extra.status_code == 422
    assert extra.json()["error"]["code"] == "validation_error"


def test_unknown_event_type_returns_not_found(client: TestClient) -> None:
    get_response = client.get("/api/event-types/999")
    assert get_response.status_code == 404
    assert get_response.json()["error"]["code"] == "event_type_not_found"

    patch_response = client.patch(
        "/api/event-types/999",
        json={"name": "Нет"},
        headers=AUTH,
    )
    assert patch_response.status_code == 404
    assert patch_response.json()["error"]["code"] == "event_type_not_found"

    delete_response = client.delete("/api/event-types/999", headers=AUTH)
    assert delete_response.status_code == 404
    assert delete_response.json()["error"]["code"] == "event_type_not_found"


def test_owner_config_returns_effective_config(client: TestClient) -> None:
    response = client.get("/api/owner-config", headers=AUTH)
    assert response.status_code == 200
    assert response.json() == {
        "timezone": "Europe/Moscow",
        "workingHours": "Mon-Fri 09:00-18:00",
    }


def test_startup_fails_without_owner_secret(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    monkeypatch.delenv("OWNER_SECRET", raising=False)
    with pytest.raises(ValueError):
        Settings.from_env()

    monkeypatch.setenv("OWNER_SECRET", "   ")
    with pytest.raises(ValueError):
        Settings.from_env()

    with pytest.raises(ValueError):
        create_app(Settings(database_path=tmp_path / "db.sqlite3", owner_secret=""))


def test_request_validation_handles_malformed_json_and_bad_path(
    client: TestClient,
) -> None:
    malformed = client.post(
        "/api/event-types",
        content="{",
        headers={**AUTH, "Content-Type": "application/json"},
    )
    assert malformed.status_code == 400
    assert malformed.json()["error"]["code"] == "bad_request"

    bad_path = client.get("/api/event-types/not-an-int")
    assert bad_path.status_code == 400
    assert bad_path.json()["error"]["code"] == "bad_request"
