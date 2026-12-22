import { MantineProvider } from '@mantine/core';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BookingPage from './BookingPage.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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
      );
    vi.stubGlobal('fetch', fetchMock);

    renderBookingPage();

    expect(
      await screen.findByText('Не удалось загрузить данные'),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));

    expect(await screen.findByText('Тестовый звонок')).toBeTruthy();
    expect(screen.queryByText('Не удалось загрузить данные')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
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
