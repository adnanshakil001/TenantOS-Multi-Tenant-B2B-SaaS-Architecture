import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../../context/ThemeContext';
import { RootPortal } from './RootPortal';

function okJson(data: unknown): Response {
  return { ok: true, json: async () => ({ data }) } as unknown as Response;
}

function renderPortal() {
  return render(
    <ThemeProvider>
      <RootPortal />
    </ThemeProvider>,
  );
}

describe('RootPortal', () => {
  afterEach(() => {
    cleanup();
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

    renderPortal();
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

  it('updates the live workspace preview as the visitor types', () => {
    const fetchMock = vi.fn(async () => okJson({ available: true }));
    vi.stubGlobal('fetch', fetchMock);

    renderPortal();
    const preview = screen.getByRole('group', { name: 'Live preview of your workspace' });

    expect(within(preview).getByText('Your workspace')).toBeTruthy();
    expect(within(preview).getByText('you@company.test')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Workspace URL'), { target: { value: 'acme' } });
    fireEvent.change(screen.getByLabelText('Workspace name'), { target: { value: 'Acme Labs' } });
    fireEvent.change(screen.getByLabelText('Work email'), {
      target: { value: 'Ada@Acme.test' },
    });

    expect(within(preview).getByText('Acme Labs')).toBeTruthy();
    expect(within(preview).getByText(/^acme\.lvh\.me(:\d+)?$/)).toBeTruthy();
    expect(within(preview).getByText('ada@acme.test')).toBeTruthy();
  });

  it('posts the provisioning payload and shows the ready state', async () => {
    const provisioned = {
      id: 't1',
      slug: 'acme',
      name: 'Acme Labs',
      url: 'http://acme.lvh.me',
    };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === 'POST' && url.endsWith('/public/tenants')) {
        return okJson(provisioned);
      }
      return okJson({ available: true });
    });
    vi.stubGlobal('fetch', fetchMock);

    renderPortal();
    fireEvent.change(screen.getByLabelText('Workspace URL'), { target: { value: 'acme' } });
    fireEvent.change(screen.getByLabelText('Workspace name'), { target: { value: 'Acme Labs' } });
    fireEvent.change(screen.getByLabelText('Owner name'), { target: { value: 'Ada Lovelace' } });
    fireEvent.change(screen.getByLabelText('Work email'), {
      target: { value: 'Ada@Acme.test' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'DemoPass!234' },
    });

    const submit = screen.getByRole('button', { name: 'Create workspace' });
    fireEvent.submit(submit.closest('form') as HTMLFormElement);

    await waitFor(() => expect(screen.getByText('Workspace ready')).toBeTruthy());

    const postCall = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(postCall).toBeTruthy();
    expect(String(postCall?.[0])).toMatch(/\/public\/tenants$/);
    expect(JSON.parse(String(postCall?.[1]?.body))).toEqual({
      slug: 'acme',
      name: 'Acme Labs',
      ownerName: 'Ada Lovelace',
      ownerEmail: 'ada@acme.test',
      ownerPassword: 'DemoPass!234',
      primaryColor: '#6F5849',
    });

    expect(screen.getByText('http://acme.lvh.me')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open workspace' }).getAttribute('href')).toBe(
      'http://acme.lvh.me',
    );
  });
});
