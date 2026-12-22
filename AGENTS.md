# AGENTS.md

## Директории
- `backend/` — API.
- `frontend/` — UI.
- `api-spec/` — контракт TypeSpec.

## Команды (mise)
- `mise run check` — актуальность SDK + линтеры + тесты.
- `mise run generate-api` — TypeSpec → OpenAPI → `frontend/src/client/`.
- `mise daemons start` / `mise daemons stop` — backend :8000, frontend :5173.

## Правила
- Контракт сначала описывается в `api-spec/main.tsp`, затем `mise run generate-api`; коммитить `api-spec/tsp-output/` и `frontend/src/client/`.
- `frontend/src/client/` — сгенерированный SDK, не редактировать вручную.
- Все коммиты строго по Conventional Commits: `feat:`, `fix:`, `chore:`, `ci:`, `docs:`, `refactor:`, `test:`.
