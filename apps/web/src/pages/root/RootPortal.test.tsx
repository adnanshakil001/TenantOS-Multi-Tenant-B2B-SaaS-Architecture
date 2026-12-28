import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../context/ThemeContext';
import { RootPortal } from './RootPortal';

function okJson(data: unknown): Response {
  return { ok: true, json: async () => ({ data }) } as unknown as Response;
}

describe('RootPortal slug check', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('ignores an out-of-date check-slug response after the slug changes', async () => {
    vi.useFakeTimers();

    let resolveFirst: (value: Response) => void = () => undefined;
    const firstPending = new Promise<Response>((resolve) => {
      resolveFirst = resolve;
    });

    const fetchMock = vi
      .fn()
      .mockImplementationOnce(() => firstPending)
      .mockImplementationOnce(() => Promise.resolve(okJson({ available: false, reason: 'taken' })));
    vi.stubGlobal('fetch', fetchMock);

    render(
      <ThemeProvider>
        <RootPortal />
      </ThemeProvider>,
    );
    const input = screen.getByLabelText('Workspace URL');

    fireEvent.change(input, { target: { value: 'abc' } });
    await act(async () => {
      vi.advanceTimersByTime(300);
      await Promise.resolve();
    });

    fireEvent.change(input, { target: { value: 'abcd' } });
    await act(async () => {
      vi.advanceTimersByTime(300);
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByText('taken')).toBeTruthy();

    // The slow first response arrives late — it must be dropped.
    await act(async () => {
      resolveFirst(okJson({ available: true }));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.queryByText('available')).toBeNull();
    expect(screen.getByText('taken')).toBeTruthy();
  });
});
