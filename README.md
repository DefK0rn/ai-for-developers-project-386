# Календарь звонков


[![hexlet-check](https://github.com/DefK0rn/ai-for-developers-project-386/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/DefK0rn/ai-for-developers-project-386/actions/workflows/hexlet-check.yml)

Разработайте совместно с ИИ сервис для бронирования календаря

Учебный проект Хекслета: https://ru.hexlet.io/programs/ai-for-developers
Как это должно работать: https://files.hexlet.app/a/2ipc5m

## Публичное приложение

Работающее приложение задеплоено на Render: **https://calendar-booking-386-t5vf.onrender.com**

- **Страница гостя:** https://calendar-booking-386-t5vf.onrender.com/book (также открывается кнопкой «Перейти к записи» на главной странице `/`). Гость выбирает тип события, свободный слот и бронирует встречу без регистрации.
- **Панель владельца:** https://calendar-booking-386-t5vf.onrender.com/owner/local-owner-secret. В продакшен-контейнере используется `OWNER_SECRET=local-owner-secret` из `Dockerfile`; приватная ссылка владельца имеет вид `/owner/<OWNER_SECRET>`.

> ⚠️ На бесплатном тарифе Render инстанс засыпает после 15 минут неактивности. Первый запрос после простоя может занять до 30–50 секунд — просто подождите, пока сервис проснётся.

## Подключение Render MCP

1. Получите API-ключ в настройках аккаунта Render: **Account Settings → API Keys** (https://dashboard.render.com/u/settings#api-keys). Создайте ключ и скопируйте его значение.
2. Задайте ключ как переменную окружения в текущей оболочке (не сохраняйте его в файлах репозитория):

```bash
export RENDER_API_KEY=...
```

3. Используйте проектный шаблон `opencode.json` — он уже настроен на удалённый MCP-сервер Render и подставляет ключ из окружения через `{env:RENDER_API_KEY}`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "render": {
      "type": "remote",
      "url": "https://mcp.render.com/mcp",
      "enabled": true,
      "oauth": false,
      "headers": {
        "Authorization": "Bearer {env:RENDER_API_KEY}"
      }
    }
  }
}
```

Сам ключ в `opencode.json` не хранится и не должен попадать в Git — не коммитьте `.env`-файлы и не вписывайте значение ключа в конфиги.

## Ограничения хранения данных

В контейнере используется локальная файловая БД SQLite (`DATABASE_PATH=/tmp/app.db` в `Dockerfile`) внутри эфемерной файловой системы контейнера. Внешние базы данных не подключены. Поэтому при перезапуске или повторном деплое контейнера все созданные типы событий и бронирования сбрасываются. На бесплатном тарифе Render инстанс также может усыпляться и перезапускаться — считайте данные продакшен-стенда временными.

## Стек

- Backend: Python 3.12, FastAPI, SQLite
- Frontend: React, TypeScript, Vite, Mantine
- Контракт API: TypeSpec → OpenAPI → TypeScript SDK
- Контейнеризация и деплой: Docker, Render

## Установка

```bash
git clone https://github.com/DefK0rn/ai-for-developers-project-386.git
cd ai-for-developers-project-386
mise run install
```

## Использование

Запуск backend (`:8000`) и frontend (`:5173`): `mise daemons start`, остановка — `mise daemons stop`.

- Backend использует SQLite в режиме WAL и таблицы `event_types` и `bookings`. Путь к базе задаётся переменной окружения `DATABASE_PATH` (по умолчанию `backend/data/calendar.sqlite3`).
- Обязательная переменная окружения `OWNER_SECRET` задаёт секрет приватной ссылки Владельца `/owner/:secret`.
- Расписание задаётся переменными `OWNER_TIMEZONE` (по умолчанию `Europe/Moscow`) и `OWNER_WORKING_HOURS` (по умолчанию `Mon-Fri 09:00-18:00`); некорректные значения приводят к ошибке запуска.
- Для детерминированных E2E-тестов можно зафиксировать текущее UTC-время переменной `FIXED_NOW` в формате ISO 8601.
- Frontend в dev-режиме проксирует `/api` на `http://localhost:8000`; адрес API можно переопределить переменной `VITE_API_BASE_URL`.
- Проверка API: `curl -i http://localhost:8000/api/event-types`.

## Локальный запуск и проверки

### Backend и frontend через mise

```bash
mise run install
export OWNER_SECRET=local-owner-secret
mise daemons start
# backend: http://localhost:8000, frontend: http://localhost:5173
# панель владельца: http://localhost:5173/owner/local-owner-secret
mise daemons stop
```

### Генерация API-клиента

После изменения контракта в `api-spec/main.tsp` перегенерируйте OpenAPI и TypeScript SDK:

```bash
mise run generate-api
```

Сгенерированные файлы в `api-spec/tsp-output/` и `frontend/src/client/` коммитятся вместе со спецификацией; редактировать их вручную нельзя.

### Полная проверка

```bash
mise run check
```

Команда проверяет актуальность сгенерированного SDK, запускает линтеры и тесты backend/frontend, а также Playwright E2E. Для браузерных E2E один раз установите Chromium: `mise run install-e2e`.

### Запуск Docker-контейнера

```bash
docker build -t calendar-booking .
docker run --rm -p 8000:8000 -e PORT=8000 calendar-booking
```

После запуска приложение доступно на http://localhost:8000 (страница гостя — `/book`, панель владельца — `/owner/local-owner-secret`). В контейнере `OWNER_SECRET=local-owner-secret` и `DATABASE_PATH=/tmp/app.db` заданы в `Dockerfile`; данные внутри контейнера эфемерны.

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
