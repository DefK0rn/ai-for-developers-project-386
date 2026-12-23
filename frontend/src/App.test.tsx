import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderAt(path: string) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

describe('Главная страница', () => {
  it('renders the service title and description', () => {
    renderAt('/');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Календарь звонков' }),
    ).toBeTruthy();
    expect(
      screen.getByText('Планирование встреч без регистрации и лишних интеграций'),
    ).toBeTruthy();
  });

  it('shows advantages for Владелец and Гость and a link to Страница записи', () => {
    renderAt('/');

    expect(
      screen.getByRole('heading', { level: 2, name: 'Владелец' }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Гость' })).toBeTruthy();

    expect(screen.getByText('Создаёт расписание без регистрации')).toBeTruthy();
    expect(
      screen.getByText('Получает Публичную ссылку и Приватную ссылку'),
    ).toBeTruthy();
    expect(screen.getByText('Делится Публичной ссылкой с Гостем')).toBeTruthy();
    expect(screen.getByText('Открывает Публичную ссылку')).toBeTruthy();
    expect(screen.getByText('Видит свободное время встреч')).toBeTruthy();
    expect(
      screen.getByText('Бронирует время встречи без регистрации'),
    ).toBeTruthy();

    const cta = screen.getByRole('link', { name: 'Перейти к записи' });
    expect(cta.getAttribute('href')).toBe('/book');
  });
});

describe('Переход на Страницу записи', () => {
  it('shows not found page for an unknown route with a link home', () => {
    renderAt('/unknown');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Страница не найдена' }),
    ).toBeTruthy();
    const homeLink = screen.getByRole('link', { name: 'На главную' });
    expect(homeLink.getAttribute('href')).toBe('/');
  });

  it('opens Страница записи after clicking the main button', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('[]', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );

    renderAt('/');

    fireEvent.click(screen.getByRole('link', { name: 'Перейти к записи' }));

    expect(window.location.pathname).toBe('/book');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Страница записи' }),
    ).toBeTruthy();
    expect(
      await screen.findByText('Пока нет доступных типов событий'),
    ).toBeTruthy();
  });
});
