import os
import socket
import sqlite3
import subprocess
import sys
import time
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from threading import Barrier
from typing import Any, cast

import httpx
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
OWNER_SECRET = "http-test-secret"  # noqa: S105
AUTH = {"X-Owner-Token": OWNER_SECRET}
FIXED_NOW = "2026-01-15T10:00:00Z"


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _wait_for_health(
    base_url: str,
    process: subprocess.Popen[bytes],
) -> None:
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        if process.poll() is not None:
            stdout, stderr = process.communicate()
            raise RuntimeError(
                "Backend exited during startup: "
                f"{stdout.decode()} {stderr.decode()}"
            )
        try:
            response = httpx.get(f"{base_url}/api/health", timeout=0.5)
        except httpx.HTTPError:
            time.sleep(0.1)
            continue
        if response.status_code == 200:
            return
        time.sleep(0.1)
    raise RuntimeError("Backend did not become healthy in time")


@contextmanager
def run_backend(
    tmp_path: Path,
) -> Iterator[tuple[str, Path]]:
    database_path = tmp_path / "calendar.sqlite3"
    port = _free_port()
    environment = {
        **os.environ,
        "OWNER_SECRET": OWNER_SECRET,
        "DATABASE_PATH": str(database_path),
        "OWNER_TIMEZONE": "Europe/Moscow",
        "OWNER_WORKING_HOURS": "Mon-Fri 09:00-18:00",
        "FIXED_NOW": FIXED_NOW,
    }
    process = subprocess.Popen(  # noqa: S603
        [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
            "--log-level",
            "warning",
        ],
        cwd=BACKEND_DIR,
        env=environment,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    base_url = f"http://127.0.0.1:{port}"
    try:
        _wait_for_health(base_url, process)
        yield base_url, database_path
    finally:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)


@pytest.fixture
def backend(tmp_path: Path) -> Iterator[tuple[str, Path]]:
    with run_backend(tmp_path) as started:
        yield started


def create_event_type(
    client: httpx.Client,
    name: str,
    duration_minutes: int = 60,
) -> dict[str, Any]:
    response = client.post(
        "/api/event-types",
        headers=AUTH,
        json={"name": name, "durationMinutes": duration_minutes},
    )
    assert response.status_code == 201, response.text
    return cast(dict[str, Any], response.json())


def book(
    client: httpx.Client,
    event_type_id: int,
    start_at: str,
    guest_name: str = "Анна",
    guest_contact: str = "@anna",
) -> httpx.Response:
    return client.post(
        "/api/bookings",
        json={
            "eventTypeId": event_type_id,
            "startAt": start_at,
            "guestName": guest_name,
            "guestContact": guest_contact,
        },
    )


def test_http_overlapping_bookings_across_event_types_are_rejected(
    backend: tuple[str, Path],
) -> None:
    base_url, _ = backend
    with httpx.Client(base_url=base_url) as client:
        short_type = create_event_type(client, "Короткий", 60)
        long_type = create_event_type(client, "Длинный", 120)

        first = book(
            client,
            short_type["id"],
            "2026-01-16T07:00:00Z",
            guest_name="Секретный Гость",
            guest_contact="secret@example.com",
        )
        assert first.status_code == 201

        overlapping = book(
            client,
            long_type["id"],
            "2026-01-16T06:00:00Z",
            guest_name="Другой",
            guest_contact="other@example.com",
        )

    assert overlapping.status_code == 409
    assert overlapping.json() == {
        "error": {
            "code": "slot_conflict",
            "message": "Это время уже занято. Выберите другой слот.",
        }
    }
    assert "Секретный Гость" not in overlapping.text
    assert "secret@example.com" not in overlapping.text


def test_http_partial_overlap_across_different_durations_is_rejected(
    backend: tuple[str, Path],
) -> None:
    base_url, _ = backend
    with httpx.Client(base_url=base_url) as client:
        first_type = create_event_type(client, "Два часа", 120)
        second_type = create_event_type(client, "Три часа", 180)

        first = book(client, first_type["id"], "2026-01-16T07:00:00Z")
        assert first.status_code == 201

        overlapping = book(
            client,
            second_type["id"],
            "2026-01-16T08:00:00Z",
            guest_name="Другой",
            guest_contact="other@example.com",
        )

    assert overlapping.status_code == 409
    assert overlapping.json() == {
        "error": {
            "code": "slot_conflict",
            "message": "Это время уже занято. Выберите другой слот.",
        }
    }


def test_http_touching_bookings_are_allowed_and_half_open_interval_is_enforced(
    backend: tuple[str, Path],
) -> None:
    base_url, _ = backend
    with httpx.Client(base_url=base_url) as client:
        event_type = create_event_type(client, "Знакомство", 60)

        first = book(client, event_type["id"], "2026-01-16T07:00:00Z")
        before = book(client, event_type["id"], "2026-01-16T06:00:00Z")
        after = book(client, event_type["id"], "2026-01-16T08:00:00Z")
        repeated = book(client, event_type["id"], "2026-01-16T07:00:00Z")
        slots = client.get(f"/api/event-types/{event_type['id']}/slots")

        assert first.status_code == 201
        assert before.status_code == 201
        assert after.status_code == 201
        assert repeated.status_code == 409
        assert repeated.json()["error"]["code"] == "slot_conflict"

        starts = [
            slot["startAt"]
            for slot in slots.json()["days"][0]["slots"]
        ]
        assert "2026-01-16T06:00:00Z" not in starts
        assert "2026-01-16T07:00:00Z" not in starts
        assert "2026-01-16T08:00:00Z" not in starts
        assert "2026-01-16T09:00:00Z" in starts


def test_http_overlapping_long_booking_blocks_contained_starts(
    backend: tuple[str, Path],
) -> None:
    base_url, _ = backend
    with httpx.Client(base_url=base_url) as client:
        event_type = create_event_type(client, "Два часа", 120)
        first = book(client, event_type["id"], "2026-01-16T06:00:00Z")
        assert first.status_code == 201

        inside = book(client, event_type["id"], "2026-01-16T07:00:00Z")
        after = book(client, event_type["id"], "2026-01-16T08:00:00Z")
        slots = client.get(f"/api/event-types/{event_type['id']}/slots")

    assert inside.status_code == 409
    assert after.status_code == 201
    starts = [slot["startAt"] for slot in slots.json()["days"][0]["slots"]]
    assert "2026-01-16T06:00:00Z" not in starts
    assert "2026-01-16T07:00:00Z" not in starts
    assert "2026-01-16T08:00:00Z" not in starts
    assert "2026-01-16T09:00:00Z" not in starts
    assert "2026-01-16T10:00:00Z" in starts


def test_http_parallel_race_creates_exactly_one_active_booking(
    backend: tuple[str, Path],
) -> None:
    base_url, database_path = backend
    with httpx.Client(base_url=base_url) as client:
        event_type = create_event_type(client, "Гонка", 60)

    worker_count = 6
    barrier = Barrier(worker_count)

    def attempt(index: int) -> int:
        barrier.wait(timeout=10)
        with httpx.Client(base_url=base_url, timeout=15) as client:
            response = book(
                client,
                event_type["id"],
                "2026-01-16T06:00:00Z",
                guest_name=f"Гость {index}",
                guest_contact=f"guest-{index}@example.com",
            )
            return response.status_code

    with ThreadPoolExecutor(max_workers=worker_count) as executor:
        statuses = list(executor.map(attempt, range(worker_count)))

    assert statuses.count(201) == 1, statuses
    assert statuses.count(409) == worker_count - 1, statuses

    with sqlite3.connect(database_path) as connection:
        active_count = connection.execute(
            "SELECT COUNT(*) FROM bookings WHERE status = 'active'"
        ).fetchone()
    assert active_count == (1,)
