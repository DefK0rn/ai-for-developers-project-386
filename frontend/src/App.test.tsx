import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import App from './App.tsx';

afterEach(cleanup);

describe('Главная страница', () => {
  it('renders the service title and description', () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Календарь звонков' }),
    ).toBeTruthy();
    expect(
      screen.getByText('Планирование встреч без регистрации и лишних интеграций'),
    ).toBeTruthy();
  });

  it('shows advantages for Владелец and Гость and a link to Страница записи', () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    expect(
      screen.getByRole('heading', { level: 2, name: 'Владелец' }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Гость' })).toBeTruthy();
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(4);

    const cta = screen.getByRole('link', { name: 'Перейти к записи' });
    expect(cta.getAttribute('href')).toBe('/book');
  });
});

describe('Переход на Страницу записи', () => {
  it('shows the placeholder after clicking the main button', () => {
    window.history.pushState({}, '', '/');
    render(<App />);

    fireEvent.click(screen.getByRole('link', { name: 'Перейти к записи' }));

    expect(window.location.pathname).toBe('/book');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Страница записи' }),
    ).toBeTruthy();
    expect(
      screen.getByText(/Форма бронирования будет добавлена на следующем этапе/),
    ).toBeTruthy();
  });
});
