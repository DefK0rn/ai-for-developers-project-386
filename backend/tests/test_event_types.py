from fastapi.testclient import TestClient

from app.config import Settings
from app.db import database


def test_list_event_types_returns_empty_list_for_empty_database(
    client: TestClient,
) -> None:
    response = client.get("/api/event-types")

    assert response.status_code == 200
    assert response.json() == []


def test_list_event_types_returns_items_sorted_by_id(
    settings: Settings,
    client: TestClient,
) -> None:
    with database(settings.database_path) as connection:
        connection.execute(
            "INSERT INTO event_types (id, name, description, duration_minutes) "
            "VALUES (?, ?, ?, ?)",
            (10, "Длинный звонок", "Обсуждение проекта", 120),
        )
        connection.execute(
            "INSERT INTO event_types (id, name, description, duration_minutes) "
            "VALUES (?, ?, ?, ?)",
            (2, "Знакомство", "Короткая встреча", 60),
        )
        connection.commit()

    response = client.get("/api/event-types")

    assert response.status_code == 200
    assert response.json() == [
        {
            "id": 2,
            "name": "Знакомство",
            "description": "Короткая встреча",
            "durationMinutes": 60,
        },
        {
            "id": 10,
            "name": "Длинный звонок",
            "description": "Обсуждение проекта",
            "durationMinutes": 120,
        },
    ]
