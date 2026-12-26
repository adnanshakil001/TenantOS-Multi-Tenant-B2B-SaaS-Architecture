import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { ThemeProvider } from './context/ThemeContext';

describe('App host routing', () => {
  it('renders invalid workspace message for jsdom default localhost host', () => {
    render(
      <ThemeProvider>
        <App />
      </ThemeProvider>,
    );
    expect(screen.getByRole('heading', { name: 'Invalid workspace address' })).toBeTruthy();
  });
});
