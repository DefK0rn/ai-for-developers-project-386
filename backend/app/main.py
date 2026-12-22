from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Annotated, cast

from fastapi import Depends, FastAPI, Request

from app.config import Settings
from app.db import init_db
from app.event_types import EventType, list_event_types


@asynccontextmanager
async def lifespan(application: FastAPI) -> AsyncIterator[None]:
    settings = cast(Settings, application.state.settings)
    init_db(settings.database_path)
    yield


def get_settings(request: Request) -> Settings:
    return cast(Settings, request.app.state.settings)


def create_app(settings: Settings | None = None) -> FastAPI:
    resolved_settings = settings or Settings.from_env()
    application = FastAPI(lifespan=lifespan)
    application.state.settings = resolved_settings

    @application.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @application.get("/api/event-types", response_model=list[EventType])
    def get_event_types(
        settings: Annotated[Settings, Depends(get_settings)],
    ) -> list[EventType]:
        return list_event_types(settings.database_path)

    return application


app = create_app()
