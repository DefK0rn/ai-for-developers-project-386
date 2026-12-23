import { MantineProvider } from '@mantine/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BookingPage from './BookingPage.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type FetchMock = (
  input: RequestInfo | URL,
  init?: RequestInit,
) => Promise<Response>;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderBookingPage() {
  return render(
    <MantineProvider>
      <BookingPage />
    </MantineProvider>,
  );
}

function makeDays(
  slotsByDate: Record<string, Array<{ startAt: string; endAt: string }>>,
) {
  const days = [];
  const start = Date.UTC(2026, 0, 16);
  for (let index = 0; index < 14; index += 1) {
    const date = new Date(start + index * 86400000).toISOString().slice(0, 10);
    days.push({ date, slots: slotsByDate[date] ?? [] });
  }
  return days;
}

function slotsResponse(
  slotsByDate: Record<string, Array<{ startAt: string; endAt: string }>>,
  timezone = 'Europe/Moscow',
) {
  return {
    eventTypeId: 1,
    timezone,
    window: { from: '2026-01-16', to: '2026-01-29' },
    days: makeDays(slotsByDate),
  };
}

function mockBookingFetch(options: {
  eventTypes: Array<Record<string, unknown>>;
  slots?: () => Response | Promise<Response>;
}) {
  const fetchMock = vi.fn<FetchMock>((input) => {
    const url =
      input instanceof Request
        ? input.url
        : typeof input === 'string'
          ? input
          : input.toString();
    const path = new URL(url).pathname;
    if (path === '/api/event-types') {
      return Promise.resolve(jsonResponse(options.eventTypes));
    }
    if (path.endsWith('/slots')) {
      if (options.slots) {
        return Promise.resolve(options.slots());
      }
      return Promise.resolve(jsonResponse(slotsResponse({})));
    }
    return Promise.resolve(jsonResponse({}, 404));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function mockGuestTimezone(timeZone: string) {
  const original = Intl.DateTimeFormat.prototype.resolvedOptions;
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(
    function (this: Intl.DateTimeFormat) {
      return { ...original.call(this), timeZone };
    },
  );
}

const singleEventType = {
  id: 1,
  name: 'Знакомство',
  description: 'Короткая встреча',
  durationMinutes: 60,
};

describe('Страница записи', () => {
  it('shows a loading indicator and then renders the event types list', async () => {
    let resolveFetch: (response: Response) => void = () => {};
    const pendingResponse = new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });
    const fetchMock = vi.fn<FetchMock>().mockReturnValue(pendingResponse);
    vi.stubGlobal('fetch', fetchMock);

    renderBookingPage();

    expect(screen.getByRole('status', { name: 'Загрузка' })).toBeTruthy();
    expect(screen.queryByText('Знакомство')).toBeNull();

    resolveFetch(
      jsonResponse([
        {
          id: 1,
          name: 'Знакомство',
          description: 'Короткая встреча',
          durationMinutes: 60,
        },
        {
          id: 2,
          name: 'Обсуждение проекта',
          description: '',
          durationMinutes: 120,
        },
      ]),
    );

    expect(await screen.findByText('Знакомство')).toBeTruthy();
    expect(screen.getByText('Короткая встреча')).toBeTruthy();
    expect(screen.getByText('60 минут')).toBeTruthy();
    expect(screen.getByText('Обсуждение проекта')).toBeTruthy();
    expect(screen.getByText('120 минут')).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'Загрузка' })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('shows the empty state when there are no event types', async () => {
    const fetchMock = vi.fn<FetchMock>().mockResolvedValue(jsonResponse([]));
    vi.stubGlobal('fetch', fetchMock);

    renderBookingPage();

    expect(
      await screen.findByText('Пока нет доступных типов событий'),
    ).toBeTruthy();
    expect(screen.queryByRole('status', { name: 'Загрузка' })).toBeNull();
  });

  it('shows the error state and retries loading after clicking Повторить', async () => {
    const fetchMock = vi
      .fn<FetchMock>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        jsonResponse([
          {
            id: 1,
            name: 'Тестовый звонок',
            description: '',
            durationMinutes: 60,
          },
        ]),
      )
      .mockResolvedValueOnce(jsonResponse(slotsResponse({})));
    vi.stubGlobal('fetch', fetchMock);

    renderBookingPage();

    expect(
      await screen.findByText('Не удалось загрузить данные'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));

    expect(await screen.findByText('Тестовый звонок')).toBeTruthy();
    expect(screen.queryByText('Не удалось загрузить данные')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('shows the error state when the server responds with an error', async () => {
    const fetchMock = vi.fn<FetchMock>().mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: 'internal_error',
            message: 'Внутренняя ошибка',
          },
        },
        500,
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderBookingPage();

    expect(
      await screen.findByText('Не удалось загрузить данные'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeTruthy();
  });
});

describe('Слоты на Странице записи', () => {
  it('auto-selects a single event type and the first date with slots, showing guest timezone and local date', async () => {
    mockGuestTimezone('America/New_York');
    const fetchMock = mockBookingFetch({
      eventTypes: [singleEventType],
      slots: () =>
        jsonResponse(
          slotsResponse({
            '2026-01-16': [
              {
                startAt: '2026-01-16T06:00:00Z',
                endAt: '2026-01-16T07:00:00Z',
              },
            ],
            '2026-01-17': [
              {
                startAt: '2026-01-17T04:00:00Z',
                endAt: '2026-01-17T05:00:00Z',
              },
            ],
          }),
        ),
    });

    renderBookingPage();

    expect(await screen.findByText('Знакомство')).toBeTruthy();
    expect(
      await screen.findByText(
        'Время указано в вашем часовом поясе: America/New_York (UTC-05:00)',
      ),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const dateGroup = screen.getByRole('group', { name: 'Даты окна записи' });
    expect(dateGroup.querySelectorAll('button')).toHaveLength(14);
    expect(
      screen.getByRole('button', { name: 'пт, 16 янв' }).getAttribute(
        'aria-pressed',
      ),
    ).toBe('true');
    expect(screen.getByRole('button', { name: '01:00' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'сб, 17 янв' }));
    expect(
      screen.getByRole('button', { name: '16 янв, 23:00' }),
    ).toBeTruthy();
  });

  it('requires explicit choice for multiple event types and shows slots loading indicator', async () => {
    let resolveSlots: (response: Response) => void = () => {};
    const pendingSlots = new Promise<Response>((resolve) => {
      resolveSlots = resolve;
    });
    const fetchMock = mockBookingFetch({
      eventTypes: [
        singleEventType,
        {
          id: 2,
          name: 'Обсуждение проекта',
          description: '',
          durationMinutes: 120,
        },
      ],
      slots: () => pendingSlots,
    });

    renderBookingPage();
    expect(await screen.findByText('Знакомство')).toBeTruthy();

    const firstButton = screen.getByRole('button', { name: /Знакомство/ });
    const secondButton = screen.getByRole('button', {
      name: /Обсуждение проекта/,
    });
    expect(firstButton.getAttribute('aria-pressed')).toBe('false');
    expect(secondButton.getAttribute('aria-pressed')).toBe('false');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fireEvent.click(secondButton);
    expect(
      await screen.findByRole('status', { name: 'Загрузка слотов' }),
    ).toBeTruthy();
    expect(secondButton.getAttribute('aria-pressed')).toBe('true');

    resolveSlots(jsonResponse(slotsResponse({})));
    expect(await screen.findByText('Свободных слотов нет')).toBeTruthy();
  });

  it('shows per-day empty state and global empty state keeping the date strip', async () => {
    mockGuestTimezone('Europe/Moscow');
    mockBookingFetch({
      eventTypes: [singleEventType],
      slots: () =>
        jsonResponse(
          slotsResponse({
            '2026-01-16': [
              {
                startAt: '2026-01-16T06:00:00Z',
                endAt: '2026-01-16T07:00:00Z',
              },
            ],
          }),
        ),
    });

    renderBookingPage();
    expect(await screen.findByRole('button', { name: '09:00' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'сб, 17 янв' }));

    expect(
      screen.getByText('На этот день свободного времени нет'),
    ).toBeTruthy();
  });

  it('shows global empty state when there are no slots in the whole window', async () => {
    mockBookingFetch({
      eventTypes: [singleEventType],
      slots: () => jsonResponse(slotsResponse({})),
    });

    renderBookingPage();

    expect(await screen.findByText('Свободных слотов нет')).toBeTruthy();
    const dateGroup = screen.getByRole('group', { name: 'Даты окна записи' });
    expect(dateGroup.querySelectorAll('button')).toHaveLength(14);
    expect(
      screen.getByText(/Время указано в вашем часовом поясе:/),
    ).toBeTruthy();
  });

  it('shows a network error for slots and retries the slots request', async () => {
    mockGuestTimezone('Europe/Moscow');
    let slotCalls = 0;
    const fetchMock = mockBookingFetch({
      eventTypes: [singleEventType],
      slots: () => {
        slotCalls += 1;
        if (slotCalls === 1) {
          throw new TypeError('Failed to fetch');
        }
        return jsonResponse(
          slotsResponse({
            '2026-01-16': [
              {
                startAt: '2026-01-16T06:00:00Z',
                endAt: '2026-01-16T07:00:00Z',
              },
            ],
          }),
        );
      },
    });

    renderBookingPage();

    expect(
      await screen.findByText('Не удалось загрузить данные'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));

    expect(await screen.findByRole('button', { name: '09:00' })).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
