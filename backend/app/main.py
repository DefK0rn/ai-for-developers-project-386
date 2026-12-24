import os
import secrets
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Any, cast

from fastapi import Depends, FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.responses import Response

from app.bookings import (
    AdminBooking,
    Booking,
    CreateBookingRequest,
    cancel_booking,
    create_booking,
    list_bookings,
)
from app.config import Settings
from app.db import init_db
from app.errors import ApiError
from app.event_types import (
    CreateEventTypeRequest,
    EventType,
    UpdateEventTypeRequest,
    create_event_type,
    delete_event_type,
    get_event_type,
    list_event_types,
    update_event_type,
)
from app.slots import EventTypeSlots, get_event_type_slots

DEFAULT_FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


def _frontend_dist_path() -> Path:
    raw_path = os.environ.get("FRONTEND_DIST_PATH", "").strip()
    return Path(raw_path) if raw_path else DEFAULT_FRONTEND_DIST


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    settings = cast(Settings, application.state.settings)
    init_db(settings.database_path)
    yield


def get_settings(request: Request) -> Settings:
    return cast(Settings, request.app.state.settings)


def _is_admin_request(method: str, path: str) -> bool:
    if method == "POST" and path == "/api/event-types":
        return True
    if method in {"PATCH", "DELETE"} and path.startswith("/api/event-types/"):
        return True
    if method == "GET" and path == "/api/bookings":
        return True
    if method == "DELETE" and path.startswith("/api/bookings/"):
        return True
    return method == "GET" and path == "/api/owner-config"


def _validation_response(exc: RequestValidationError) -> JSONResponse:
    raw_errors = exc.errors()
    for error in raw_errors:
        error_type = str(error.get("type", ""))
        loc = error.get("loc", ())
        if error_type == "json_invalid":
            return JSONResponse(
                status_code=400,
                content=ApiError(
                    400,
                    "bad_request",
                    "Некорректный JSON в теле запроса",
                ).to_payload(),
            )
        if loc and loc[0] in {"path", "query"}:
            return JSONResponse(
                status_code=400,
                content=ApiError(
                    400,
                    "bad_request",
                    "Некорректные параметры запроса",
                ).to_payload(),
            )

    details: list[dict[str, str]] = []
    for error in raw_errors:
        loc = [part for part in error.get("loc", ()) if part != "body"]
        field = ".".join(str(part) for part in loc) or "body"
        message = str(error.get("msg", "Некорректное значение"))
        if message.startswith("Value error, "):
            message = message[len("Value error, ") :]
        if error.get("type") == "missing":
            message = "Обязательное поле"
        elif error.get("type") == "extra_forbidden":
            message = "Лишнее поле"
        details.append({"field": field, "message": message})

    return JSONResponse(
        status_code=422,
        content=ApiError(
            422,
            "validation_error",
            "Ошибка валидации",
            details,
        ).to_payload(),
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    resolved_settings = settings or Settings.from_env()
    if not resolved_settings.owner_secret.strip():
        raise ValueError("OWNER_SECRET is required and must not be empty")

    application = FastAPI(lifespan=lifespan)
    application.state.settings = resolved_settings

    @application.exception_handler(ApiError)
    async def handle_api_error(request: Request, exc: ApiError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content=exc.to_payload())

    @application.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request,
        exc: RequestValidationError,
    ) -> JSONResponse:
        return _validation_response(exc)

    @application.exception_handler(Exception)
    async def handle_unexpected_error(
        request: Request,
        exc: Exception,
    ) -> JSONResponse:
        return JSONResponse(
            status_code=500,
            content=ApiError(
                500,
                "internal_error",
                "Внутренняя ошибка сервера",
            ).to_payload(),
        )

    class OwnerAuthMiddleware(BaseHTTPMiddleware):
        async def dispatch(
            self,
            request: Request,
            call_next: RequestResponseEndpoint,
        ) -> Response:
            if _is_admin_request(request.method, request.url.path):
                app_settings = cast(Settings, request.app.state.settings)
                token = request.headers.get("X-Owner-Token")
                if token is None or not secrets.compare_digest(
                    token, app_settings.owner_secret
                ):
                    error = ApiError(401, "unauthorized", "Доступ запрещён")
                    return JSONResponse(
                        status_code=error.status_code,
                        content=error.to_payload(),
                    )
            return await call_next(request)

    application.add_middleware(OwnerAuthMiddleware)

    @application.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @application.get("/api/event-types", response_model=list[EventType])
    def get_event_types(
        app_settings: Annotated[Settings, Depends(get_settings)],
    ) -> list[EventType]:
        return list_event_types(app_settings.database_path)

    @application.get("/api/event-types/{event_type_id}", response_model=EventType)
    def get_single_event_type(
        event_type_id: int,
        app_settings: Annotated[Settings, Depends(get_settings)],
    ) -> EventType:
        return get_event_type(app_settings.database_path, event_type_id)

    @application.get(
        "/api/event-types/{event_type_id}/slots",
        response_model=EventTypeSlots,
    )
    def get_slots(
        event_type_id: int,
        app_settings: Annotated[Settings, Depends(get_settings)],
    ) -> EventTypeSlots:
        return get_event_type_slots(
            app_settings.database_path,
            event_type_id,
            app_settings,
        )

    @application.post(
        "/api/event-types",
        response_model=EventType,
        status_code=201,
    )
    def post_event_type(
        payload: CreateEventTypeRequest,
        app_settings: Annotated[Settings, Depends(get_settings)],
    ) -> EventType:
        return create_event_type(app_settings.database_path, payload)

    @application.patch(
        "/api/event-types/{event_type_id}",
        response_model=EventType,
    )
    def patch_event_type(
        event_type_id: int,
        payload: UpdateEventTypeRequest,
        app_settings: Annotated[Settings, Depends(get_settings)],
    ) -> EventType:
        return update_event_type(app_settings.database_path, event_type_id, payload)

    @application.delete("/api/event-types/{event_type_id}", status_code=204)
    def remove_event_type(
        event_type_id: int,
        app_settings: Annotated[Settings, Depends(get_settings)],
    ) -> Response:
        delete_event_type(app_settings.database_path, event_type_id)
        return Response(status_code=204)

    @application.post("/api/bookings", response_model=Booking, status_code=201)
    def post_booking(
        payload: CreateBookingRequest,
        app_settings: Annotated[Settings, Depends(get_settings)],
    ) -> Booking:
        return create_booking(
            app_settings.database_path,
            payload,
            app_settings,
        )

    @application.get("/api/bookings", response_model=list[AdminBooking])
    def get_bookings(
        app_settings: Annotated[Settings, Depends(get_settings)],
        include_cancelled: Annotated[
            bool,
            Query(alias="includeCancelled"),
        ] = False,
    ) -> list[AdminBooking]:
        return list_bookings(
            app_settings.database_path,
            app_settings,
            include_cancelled=include_cancelled,
        )

    @application.delete("/api/bookings/{booking_id}", status_code=204)
    def remove_booking(
        booking_id: int,
        app_settings: Annotated[Settings, Depends(get_settings)],
    ) -> Response:
        cancel_booking(app_settings.database_path, booking_id)
        return Response(status_code=204)

    @application.get("/api/owner-config")
    def owner_config(
        app_settings: Annotated[Settings, Depends(get_settings)],
    ) -> dict[str, Any]:
        return {
            "timezone": app_settings.timezone,
            "workingHours": app_settings.working_hours,
        }

    frontend_dist = _frontend_dist_path()
    if frontend_dist.is_dir() and (frontend_dist / "index.html").is_file():
        application.frontend("/", directory=frontend_dist, check_dir=False)

    return application


app = create_app()
