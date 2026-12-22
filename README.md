# Календарь звонков


[![hexlet-check](https://github.com/DefK0rn/ai-for-developers-project-386/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/DefK0rn/ai-for-developers-project-386/actions)

Разработайте совместно с ИИ сервис для бронирования календаря

Учебный проект Хекслета: https://ru.hexlet.io/programs/ai-for-developers
Как это должно работать: https://files.hexlet.app/a/2ipc5m

## Стек

- Разное

## Установка

<!-- Опишите установку: клонирование, зависимости, переменные окружения -->

```bash
git clone https://github.com/DefK0rn/ai-for-developers-project-386.git
cd ai-for-developers-project-386
mise run install
```

## Использование

Запуск backend (`:8000`) и frontend (`:5173`): `mise daemons start`, остановка — `mise daemons stop`.

- Backend использует SQLite в режиме WAL и таблицу `event_types`. Путь к базе задаётся переменной окружения `DATABASE_PATH` (по умолчанию `backend/data/calendar.sqlite3`).
- Frontend в dev-режиме проксирует `/api` на `http://localhost:8000`; адрес API можно переопределить переменной `VITE_API_BASE_URL`.
- Проверка API: `curl -i http://localhost:8000/api/event-types`.
- Проверки и тесты: `mise run check`.

<!-- Добавьте примеры запуска и запись asciinema — именно это смотрит работодатель -->

---

<details>
<summary>Автоматические тесты Хекслета</summary>

Тесты запускаются на каждый коммит. За запуск отвечает файл `.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его, ни репозиторий.

</details>

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы обучения с практикой, поддержкой наставников и реальными проектами, которые остаются в резюме. Этот репозиторий — один из таких проектов.
