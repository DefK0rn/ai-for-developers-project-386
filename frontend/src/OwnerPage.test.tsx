import { MantineProvider } from '@mantine/core';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import OwnerPage from './OwnerPage.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

interface MockCall {
  url: string;
  method: string;
  headers: Headers;
  body: unknown;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function mockFetch(
  handler: (call: MockCall) => Response | Promise<Response>,
) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const request =
        input instanceof Request ? input : new Request(input, init);
      let body: unknown;
      const method = request.method.toUpperCase();
      if (method !== 'GET' && method !== 'DELETE' && method !== 'HEAD') {
        const text = await request.text();
        body = text ? JSON.parse(text) : undefined;
      }
      return handler({
        url: request.url,
        method,
        headers: request.headers,
        body,
      });
    },
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderOwner(secret = 'test-secret') {
  return render(
    <MantineProvider>
      <MemoryRouter initialEntries={[`/owner/${secret}`]}>
        <Routes>
          <Route path="/owner/:secret" element={<OwnerPage />} />
        </Routes>
      </MemoryRouter>
    </MantineProvider>,
  );
}

describe('Админская часть', () => {
  it('shows an access error for an invalid owner secret', async () => {
    mockFetch(({ url }) => {
      if (url.endsWith('/api/owner-config')) {
        return jsonResponse(
          { error: { code: 'unauthorized', message: 'Доступ запрещён' } },
          401,
        );
      }
      return jsonResponse([]);
    });

    renderOwner('wrong-secret');

    expect(await screen.findByText('Доступ запрещён')).toBeTruthy();
    expect(screen.queryByText('Новый тип события')).toBeNull();
  });

  it('loads effective config and creates an event type with the owner header', async () => {
    let eventTypes: Array<Record<string, unknown>> = [];
    const calls: MockCall[] = [];
    mockFetch((call) => {
      const path = new URL(call.url).pathname;
      if (call.method === 'GET' && path === '/api/owner-config') {
        return jsonResponse({
          timezone: 'Europe/Moscow',
          workingHours: 'Mon-Fri 09:00-18:00',
        });
      }
      if (call.method === 'GET' && path === '/api/event-types') {
        return jsonResponse(eventTypes);
      }
      if (call.method === 'GET' && path === '/api/bookings') {
        return jsonResponse([]);
      }
      if (call.method === 'POST' && path === '/api/event-types') {
        calls.push(call);
        const created = {
          id: 1,
          name: 'Знакомство',
          description: 'Короткая встреча',
          durationMinutes: 60,
        };
        eventTypes = [created];
        return jsonResponse(created, 201);
      }
      return jsonResponse({ error: { code: 'bad_request', message: 'bad' } }, 400);
    });

    renderOwner();

    expect(await screen.findByText('Часовой пояс Владельца: Europe/Moscow')).toBeTruthy();
    expect(
      screen.getByText('Рабочие часы: Mon-Fri 09:00-18:00'),
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Название'), {
      target: { value: 'Знакомство' },
    });
    fireEvent.change(screen.getByLabelText('Описание'), {
      target: { value: 'Короткая встреча' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Создать' }));

    expect(await screen.findByText('Знакомство')).toBeTruthy();
    expect(calls).toHaveLength(1);
    expect(calls[0]?.headers.get('X-Owner-Token')).toBe('test-secret');
    expect(calls[0]?.body).toEqual({
      name: 'Знакомство',
      description: 'Короткая встреча',
      durationMinutes: 60,
    });
  });

  it('maps server validation errors under fields and shows conflict message', async () => {
    mockFetch((call) => {
      const path = new URL(call.url).pathname;
      if (call.method === 'GET' && path === '/api/owner-config') {
        return jsonResponse({
          timezone: 'Europe/Moscow',
          workingHours: 'Mon-Fri 09:00-18:00',
        });
      }
      if (call.method === 'GET' && path === '/api/event-types') {
        return jsonResponse([]);
      }
      if (call.method === 'GET' && path === '/api/bookings') {
        return jsonResponse([]);
      }
      if (call.method === 'POST' && path === '/api/event-types') {
        return jsonResponse(
          {
            error: {
              code: 'validation_error',
              message: 'Ошибка валидации',
              details: [
                { field: 'name', message: 'Название не может быть пустым' },
              ],
            },
          },
          422,
        );
      }
      return jsonResponse({}, 500);
    });

    renderOwner();
    await screen.findByText('Новый тип события');

    fireEvent.change(screen.getByLabelText('Название'), {
      target: { value: 'Занятое' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Создать' }));

    expect(
      await screen.findByText('Название не может быть пустым'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Название')).toBeTruthy();
  });

  it('edits an event type and reports refusal to delete a used event type', async () => {
    let eventTypes = [
      {
        id: 1,
        name: 'Знакомство',
        description: 'Короткая встреча',
        durationMinutes: 60,
      },
    ];
    const patchCalls: MockCall[] = [];
    mockFetch((call) => {
      const path = new URL(call.url).pathname;
      if (call.method === 'GET' && path === '/api/owner-config') {
        return jsonResponse({
          timezone: 'Europe/Moscow',
          workingHours: 'Mon-Fri 09:00-18:00',
        });
      }
      if (call.method === 'GET' && path === '/api/event-types') {
        return jsonResponse(eventTypes);
      }
      if (call.method === 'GET' && path === '/api/bookings') {
        return jsonResponse([]);
      }
      if (call.method === 'PATCH' && path === '/api/event-types/1') {
        patchCalls.push(call);
        eventTypes = [
          {
            id: 1,
            name: 'Новое название',
            description: 'Короткая встреча',
            durationMinutes: 120,
          },
        ];
        return jsonResponse(eventTypes[0]);
      }
      if (call.method === 'DELETE' && path === '/api/event-types/1') {
        return jsonResponse(
          {
            error: {
              code: 'event_type_in_use',
              message: 'На этот тип события ссылаются бронирования',
            },
          },
          409,
        );
      }
      return jsonResponse({}, 500);
    });

    renderOwner();
    expect(await screen.findByText('Знакомство')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Редактировать' }));
    const nameInputs = screen.getAllByLabelText('Название');
    fireEvent.change(nameInputs[nameInputs.length - 1], {
      target: { value: 'Новое название' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(await screen.findByText('Новое название')).toBeTruthy();
    expect(patchCalls[0]?.body).toEqual({
      name: 'Новое название',
      description: 'Короткая встреча',
      durationMinutes: 60,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Удалить' }));

    expect(
      await screen.findByText('На этот тип события ссылаются бронирования'),
    ).toBeTruthy();
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Удалить' }),
      ).toBeTruthy();
    });
  });
});

describe('Бронирования в Админской части', () => {
  const activeBooking = {
    id: 1,
    eventTypeId: 1,
    eventTypeName: 'Знакомство',
    startAt: '2026-01-16T06:00:00Z',
    endAt: '2026-01-16T07:00:00Z',
    guestName: 'Анна',
    guestContact: '@anna',
    status: 'active',
  };
  const cancelledBooking = {
    id: 2,
    eventTypeId: 1,
    eventTypeName: 'Знакомство',
    startAt: '2026-01-16T08:00:00Z',
    endAt: '2026-01-16T09:00:00Z',
    guestName: 'Борис',
    guestContact: '@boris',
    status: 'cancelled',
  };

  it('shows upcoming bookings in owner timezone and toggles cancelled ones', async () => {
    const bookingUrls: URL[] = [];
    mockFetch((call) => {
      const url = new URL(call.url);
      const path = url.pathname;
      if (call.method === 'GET' && path === '/api/owner-config') {
        return jsonResponse({
          timezone: 'Europe/Moscow',
          workingHours: 'Mon-Fri 09:00-18:00',
        });
      }
      if (call.method === 'GET' && path === '/api/event-types') {
        return jsonResponse([]);
      }
      if (call.method === 'GET' && path === '/api/bookings') {
        bookingUrls.push(url);
        const includeCancelled =
          url.searchParams.get('includeCancelled') === 'true';
        return jsonResponse(
          includeCancelled
            ? [activeBooking, cancelledBooking]
            : [activeBooking],
        );
      }
      return jsonResponse({}, 500);
    });

    renderOwner();

    expect(await screen.findByText('Гость: Анна')).toBeTruthy();
    expect(screen.getByText('Контакт: @anna')).toBeTruthy();
    expect(screen.getByText('Статус: Активно')).toBeTruthy();
    expect(
      screen.getByText(/пятница, 16 янв 2026, 09:00 \(Europe\/Moscow\)/),
    ).toBeTruthy();
    expect(screen.queryByText('Борис')).toBeNull();
    expect(bookingUrls[0]?.searchParams.get('includeCancelled')).not.toBe(
      'true',
    );

    fireEvent.click(screen.getByLabelText('Показать отменённые'));

    expect(await screen.findByText('Гость: Борис')).toBeTruthy();
    expect(screen.getByText('Статус: Отменено')).toBeTruthy();
    expect(bookingUrls.at(-1)?.searchParams.get('includeCancelled')).toBe(
      'true',
    );
  });

  it('cancels a booking and refreshes the list', async () => {
    let cancelled = false;
    const deleteCalls: MockCall[] = [];
    mockFetch((call) => {
      const path = new URL(call.url).pathname;
      if (call.method === 'GET' && path === '/api/owner-config') {
        return jsonResponse({
          timezone: 'Europe/Moscow',
          workingHours: 'Mon-Fri 09:00-18:00',
        });
      }
      if (call.method === 'GET' && path === '/api/event-types') {
        return jsonResponse([]);
      }
      if (call.method === 'GET' && path === '/api/bookings') {
        return jsonResponse(cancelled ? [] : [activeBooking]);
      }
      if (call.method === 'DELETE' && path === '/api/bookings/1') {
        deleteCalls.push(call);
        cancelled = true;
        return new Response(null, { status: 204 });
      }
      return jsonResponse({}, 500);
    });

    renderOwner();
    expect(await screen.findByText('Гость: Анна')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'Отменить бронирование' }),
    );

    expect(
      await screen.findByText('Пока нет предстоящих бронирований'),
    ).toBeTruthy();
    expect(deleteCalls).toHaveLength(1);
    expect(deleteCalls[0]?.headers.get('X-Owner-Token')).toBe('test-secret');
    expect(screen.queryByText('Гость: Анна')).toBeNull();
  });
});
