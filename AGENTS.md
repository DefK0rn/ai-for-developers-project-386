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

## Agent skills

### Issue tracker

Задачи и спецификации хранятся в GitHub Issues (`DefK0rn/ai-for-developers-project-386`), через `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Пять канонических меток: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` и `docs/adr/` в корне репозитория. See `docs/agents/domain.md`.
