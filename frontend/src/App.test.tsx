import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from './App.tsx';
import type { GetHealthResponse } from './client';

const expectedHealth: GetHealthResponse = { status: 'ok' };

describe('App', () => {
  it('renders the project title', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Календарь звонков' }),
    ).toBeTruthy();
    expect(screen.getByText(`Статус API: ${expectedHealth.status}`)).toBeTruthy();
  });
});
