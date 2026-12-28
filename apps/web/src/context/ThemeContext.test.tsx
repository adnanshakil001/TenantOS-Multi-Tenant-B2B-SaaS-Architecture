import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider, useThemeMode } from './ThemeContext';

function Consumer() {
  const { mode, toggleTheme } = useThemeMode();
  return <button onClick={toggleTheme}>{mode}</button>;
}

describe('ThemeProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  it('applies and persists data-theme when toggling light/dark', () => {
    render(
      <ThemeProvider>
        <Consumer />
      </ThemeProvider>,
    );

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem('tenantos_theme')).toBe('light');

    fireEvent.click(screen.getByRole('button', { name: 'light' }));

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('tenantos_theme')).toBe('dark');
    expect(screen.getByRole('button', { name: 'dark' })).toBeTruthy();
  });
});
