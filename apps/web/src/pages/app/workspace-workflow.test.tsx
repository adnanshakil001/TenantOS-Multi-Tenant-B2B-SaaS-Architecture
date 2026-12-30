import type {
  AuthMeResponse,
  ProjectDto,
  PublicTenantConfig,
  TaskDto,
} from '@tenantos/shared';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RequireAuth } from '../../components/guards/RequireAuth';
import { AppShell } from '../../components/layout/AppShell';
import { AuthProvider } from '../../context/AuthProvider';
import { BrandingProvider } from '../../context/BrandingProvider';
import { ThemeProvider } from '../../context/ThemeContext';
import { clearAccessToken, setAuthLostHandler } from '../../lib/apiClient';

const TENANT: PublicTenantConfig = {
  slug: 'northwind',
  name: 'Northwind Labs',
  branding: {
    primaryColor: '#6F5849',
    secondaryColor: '#2B2119',
    accentColor: '#A78B71',
    logoUrl: '',
    tagline: 'Build together',
    borderRadius: 10,
  },
};

const MEMBER_ID = 'c'.repeat(24);
const PROJECT_ID = 'a'.repeat(24);
const OTHER_PROJECT_ID = 'b'.repeat(24);

function makeMe(overrides: Partial<AuthMeResponse> = {}): AuthMeResponse {
  return {
    user: { id: 'u1', email: 'ada@northwind.test', name: 'Ada Lovelace' },
    tenant: { slug: 'northwind', name: 'Northwind Labs' },
    member: { id: MEMBER_ID, status: 'active' },
    roles: [{ id: 'r1', key: 'manager', name: 'Manager' }],
    permissions: [
      'project:read',
      'project:create',
      'project:update',
      'project:delete',
      'task:read',
      'task:create',
      'task:update',
      'task:delete',
    ],
    featureFlags: { tasks: true, auditLog: false, customBranding: true },
    ...overrides,
  };
}

function makeProject(overrides: Partial<ProjectDto> = {}): ProjectDto {
  return {
    id: PROJECT_ID,
    key: 'NOVA',
    name: 'Nova launch',
    description: 'Launch the new workspace',
    status: 'active',
    createdByMemberId: MEMBER_ID,
    createdAt: '2026-01-05T10:00:00.000Z',
    updatedAt: '2026-01-06T10:00:00.000Z',
    ...overrides,
  };
}

function makeTask(overrides: Partial<TaskDto> = {}): TaskDto {
  return {
    id: '1'.repeat(24),
    projectId: PROJECT_ID,
    number: 1,
    title: 'Write docs',
    description: 'Draft the launch notes',
    status: 'todo',
    priority: 'medium',
    reporterMemberId: MEMBER_ID,
    labels: ['docs'],
    createdAt: '2026-01-05T10:00:00.000Z',
    updatedAt: '2026-01-06T10:00:00.000Z',
    ...overrides,
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function noContentResponse(): Response {
  return {
    ok: true,
    status: 204,
    json: async () => {
      throw new Error('No content');
    },
  } as unknown as Response;
}

function errorEnvelope(code: string, message: string, details?: unknown[]) {
  return { error: { code, message, requestId: 'req-test', ...(details ? { details } : {}) } };
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

interface RecordedCall {
  url: string;
  method: string;
  body?: Record<string, unknown>;
}

type Handler = (call: RecordedCall, url: URL) => Response | Promise<Response> | undefined;

function makeFetch(handler: Handler) {
  const calls: RecordedCall[] = [];
  const fn = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(urlOf(input), 'http://localhost');
    const call: RecordedCall = {
      url: url.toString(),
      method: init?.method ?? 'GET',
      body:
        typeof init?.body === 'string'
          ? (JSON.parse(init.body) as Record<string, unknown>)
          : undefined,
    };
    calls.push(call);
    const handled = handler(call, url);
    if (handled) return Promise.resolve(handled);
    return Promise.resolve(jsonResponse(404, errorEnvelope('NOT_FOUND', 'Not found.')));
  });
  return { fn, calls };
}

function authHandler(me: AuthMeResponse): Handler {
  return (call, url) => {
    if (url.pathname.endsWith('/public/tenant-config')) {
      return jsonResponse(200, { data: TENANT });
    }
    if (url.pathname.endsWith('/auth/refresh')) {
      return jsonResponse(200, { data: { accessToken: 'boot-token' } });
    }
    if (url.pathname.endsWith('/auth/me')) {
      return jsonResponse(200, { data: me });
    }
    return undefined;
  };
}

function renderApp() {
  return render(
    <ThemeProvider>
      <BrandingProvider slug="northwind">
        <AuthProvider>
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        </AuthProvider>
      </BrandingProvider>
    </ThemeProvider>,
  );
}

describe('Workspace P3b flows', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    clearAccessToken();
    setAuthLostHandler(null);
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.history.replaceState({}, '', '/');
    clearAccessToken();
    setAuthLostHandler(null);
    vi.unstubAllGlobals();
  });

  it('shows live project and task KPI counts on the overview', async () => {
    const me = makeMe();
    const projects = [
      makeProject({ id: PROJECT_ID, key: 'NOVA', name: 'Nova launch', status: 'active' }),
      makeProject({
        id: OTHER_PROJECT_ID,
        key: 'ATLAS',
        name: 'Atlas refresh',
        status: 'active',
      }),
      makeProject({
        id: 'd'.repeat(24),
        key: 'OLD',
        name: 'Legacy site',
        status: 'archived',
      }),
    ];
    const tasksByProject: Record<string, TaskDto[]> = {
      [PROJECT_ID]: [
        makeTask({ id: '1'.repeat(24), number: 1, status: 'done', title: 'Done task' }),
        makeTask({ id: '2'.repeat(24), number: 2, status: 'todo', title: 'Todo task' }),
      ],
      [OTHER_PROJECT_ID]: [
        makeTask({
          id: '3'.repeat(24),
          projectId: OTHER_PROJECT_ID,
          number: 1,
          status: 'in_progress',
          title: 'In progress task',
        }),
      ],
    };

    const base = authHandler(me);
    const { fn, calls } = makeFetch((call, url) => {
      const auth = base(call, url);
      if (auth) return auth;
      if (url.pathname.endsWith('/projects') && call.method === 'GET') {
        return jsonResponse(200, {
          data: projects,
          meta: { page: 1, limit: 100, total: projects.length, totalPages: 1 },
        });
      }
      const taskMatch = /\/projects\/([^/]+)\/tasks$/.exec(url.pathname);
      if (taskMatch && call.method === 'GET') {
        const list = tasksByProject[taskMatch[1] ?? ''] ?? [];
        return jsonResponse(200, {
          data: list,
          meta: { page: 1, limit: 100, total: list.length, totalPages: list.length ? 1 : 0 },
        });
      }
      return undefined;
    });
    vi.stubGlobal('fetch', fn);

    renderApp();

    await waitFor(() =>
      expect(screen.getByText('Active projects').closest('article')?.textContent).toContain(
        '1 archived · 3 total',
      ),
    );
    expect(screen.getByText('Active projects').closest('article')?.textContent).toContain('2');
    expect(screen.getByText('Open tasks').closest('article')?.textContent).toContain('2');
    expect(screen.getByText('Completed tasks').closest('article')?.textContent).toContain('1');
    expect(screen.getByRole('heading', { name: 'Welcome back, Ada' })).toBeTruthy();
    expect(calls.some((call) => call.url.includes('/projects?limit=100'))).toBe(true);
  }, 15000);

  it('redirects unauthorized routes to access-denied and filters sidebar navigation', async () => {
    const me = makeMe({ permissions: ['member:read'] });
    const { fn } = makeFetch(authHandler(me));
    vi.stubGlobal('fetch', fn);
    window.history.replaceState({}, '', '/projects');

    renderApp();

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Access denied' })).toBeTruthy(),
    );
    expect(screen.getByText('project:read')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Projects' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Overview' })).toBeTruthy();
    expect(window.location.pathname).toBe('/access-denied');

    fireEvent.click(screen.getByRole('link', { name: 'Back to overview' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Welcome back, Ada' })).toBeTruthy(),
    );
  }, 15000);

  it('lets a permitted user create, edit, archive, filter, and delete projects', async () => {
    const me = makeMe({ permissions: ['*:*'] });
    let projects: ProjectDto[] = [
      makeProject({ id: PROJECT_ID, key: 'ALP', name: 'Alpha project' }),
    ];
    let createdId = '';

    const base = authHandler(me);
    const { fn, calls } = makeFetch((call, url) => {
      const auth = base(call, url);
      if (auth) return auth;

      if (url.pathname.endsWith('/projects') && call.method === 'GET') {
        const status = url.searchParams.get('status');
        const q = url.searchParams.get('q')?.toLowerCase();
        const filtered = projects.filter((project) => {
          if (status && project.status !== status) return false;
          if (
            q &&
            !`${project.name} ${project.key} ${project.description}`
              .toLowerCase()
              .includes(q)
          ) {
            return false;
          }
          return true;
        });
        return jsonResponse(200, {
          data: filtered,
          meta: { page: 1, limit: 10, total: filtered.length, totalPages: filtered.length ? 1 : 0 },
        });
      }

      if (url.pathname.endsWith('/projects') && call.method === 'POST') {
        if (!call.body) return jsonResponse(422, errorEnvelope('VALIDATION_ERROR', 'Invalid.'));
        createdId = 'e'.repeat(24);
        const created = makeProject({
          id: createdId,
          key: String(call.body.key),
          name: String(call.body.name),
          description: String(call.body.description ?? ''),
          status: 'active',
        });
        projects = [...projects, created];
        return jsonResponse(201, { data: created });
      }

      const projectMatch = /\/projects\/([^/]+)$/.exec(url.pathname);
      if (projectMatch && call.method === 'PATCH') {
        const id = projectMatch[1];
        const existing = projects.find((project) => project.id === id);
        if (!existing) return jsonResponse(404, errorEnvelope('NOT_FOUND', 'Not found.'));
        const updated = { ...existing, ...(call.body ?? {}) } as ProjectDto;
        projects = projects.map((project) => (project.id === id ? updated : project));
        return jsonResponse(200, { data: updated });
      }

      if (projectMatch && call.method === 'DELETE') {
        const id = projectMatch[1];
        projects = projects.filter((project) => project.id !== id);
        return noContentResponse();
      }

      return undefined;
    });
    vi.stubGlobal('fetch', fn);
    window.history.replaceState({}, '', '/projects');

    renderApp();

    await screen.findByRole('link', { name: 'Alpha project' });
    expect(screen.getByRole('link', { name: 'Projects' }).getAttribute('aria-current')).toBe(
      'page',
    );

    fireEvent.click(screen.getByRole('button', { name: 'New project' }));
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }));
    expect(await screen.findByText('Project key is required.')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Key'), { target: { value: 'nova' } });
    fireEvent.change(screen.getByLabelText('Project name'), {
      target: { value: 'Nova launch' },
    });
    fireEvent.change(screen.getByLabelText('Description'), {
      target: { value: 'New work' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create project' }));

    await waitFor(() =>
      expect(calls.find((call) => call.method === 'POST' && call.url.endsWith('/projects'))?.body).toEqual({
        key: 'NOVA',
        name: 'Nova launch',
        description: 'New work',
      }),
    );
    await screen.findByRole('link', { name: 'Nova launch' });
    expect(await screen.findByText('Project NOVA created.')).toBeTruthy();

    fireEvent.click(await screen.findByRole('button', { name: 'Edit Nova launch' }));
    fireEvent.change(screen.getByLabelText('Project name'), {
      target: { value: 'Nova relaunch' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(
        calls.find(
          (call) => call.method === 'PATCH' && call.url.includes(`/projects/${createdId}`),
        )?.body,
      ).toMatchObject({ name: 'Nova relaunch', status: 'active' }),
    );
    await screen.findByRole('link', { name: 'Nova relaunch' });
    expect(await screen.findByText('NOVA updated.')).toBeTruthy();

    const novaRow = screen.getByText('Nova relaunch').closest('tr');
    expect(novaRow).toBeTruthy();
    fireEvent.click(within(novaRow as HTMLElement).getByRole('button', { name: 'Archive' }));

    await waitFor(() =>
      expect(
        calls.some(
          (call) =>
            call.method === 'PATCH' &&
            call.url.includes(`/projects/${createdId}`) &&
            call.body?.status === 'archived',
        ),
      ).toBe(true),
    );
    expect(await screen.findByText('NOVA was archived.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Archived' }));
    await waitFor(() =>
      expect(
        calls.some(
          (call) =>
            call.method === 'GET' &&
            call.url.includes('/projects?') &&
            call.url.includes('status=archived'),
        ),
      ).toBe(true),
    );
    expect(await screen.findByText('Nova relaunch')).toBeTruthy();
    expect(screen.queryByText('Alpha project')).toBeNull();

    fireEvent.change(screen.getByLabelText('Search projects'), {
      target: { value: 'alpha' },
    });
    await waitFor(
      () =>
        expect(
          calls.some(
            (call) =>
              call.method === 'GET' &&
              call.url.includes('/projects?') &&
              call.url.includes('q=alpha') &&
              call.url.includes('status=archived'),
          ),
        ).toBe(true),
      { timeout: 2000 },
    );
    expect(await screen.findByText('No projects match those filters')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await screen.findByText('Alpha project');
    await screen.findByText('Nova relaunch');

    fireEvent.click(screen.getByRole('button', { name: 'Delete Alpha project' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Delete project' }));

    await waitFor(() =>
      expect(
        calls.some(
          (call) => call.method === 'DELETE' && call.url.includes(`/projects/${PROJECT_ID}`),
        ),
      ).toBe(true),
    );
    expect(await screen.findByText('ALP deleted.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Alpha project')).toBeNull());
  }, 20000);

  it('runs the project board/list, task creation, move menu, filters, and task drawer', async () => {
    const me = makeMe();
    const project = makeProject();
    let tasks: TaskDto[] = [
      makeTask({ id: '1'.repeat(24), number: 1, title: 'Write docs', status: 'todo' }),
      makeTask({
        id: '2'.repeat(24),
        number: 2,
        title: 'Ship build',
        status: 'in_progress',
        priority: 'high',
        dueDate: '2026-02-01',
        labels: ['launch'],
      }),
    ];

    const base = authHandler(me);
    const { fn, calls } = makeFetch((call, url) => {
      const auth = base(call, url);
      if (auth) return auth;

      if (url.pathname.endsWith(`/projects/${PROJECT_ID}`) && call.method === 'GET') {
        return jsonResponse(200, { data: project });
      }

      if (url.pathname.endsWith(`/projects/${PROJECT_ID}/tasks`)) {
        if (call.method === 'GET') {
          return jsonResponse(200, {
            data: tasks,
            meta: { page: 1, limit: 100, total: tasks.length, totalPages: 1 },
          });
        }
        if (call.method === 'POST') {
          const created = makeTask({
            id: '3'.repeat(24),
            projectId: PROJECT_ID,
            number: Math.max(0, ...tasks.map((task) => task.number)) + 1,
            title: String(call.body?.title ?? ''),
            description: String(call.body?.description ?? ''),
            status: (call.body?.status as TaskDto['status']) ?? 'todo',
            priority: (call.body?.priority as TaskDto['priority']) ?? 'medium',
            dueDate: call.body?.dueDate ? String(call.body.dueDate) : undefined,
            assigneeMemberId: call.body?.assigneeMemberId
              ? String(call.body.assigneeMemberId)
              : undefined,
            labels: Array.isArray(call.body?.labels) ? (call.body.labels as string[]) : [],
            reporterMemberId: MEMBER_ID,
          });
          tasks = [...tasks, created];
          return jsonResponse(201, { data: created });
        }
      }

      const taskMatch = /\/tasks\/([^/]+)$/.exec(url.pathname);
      if (taskMatch) {
        const id = taskMatch[1];
        if (call.method === 'PATCH') {
          const existing = tasks.find((task) => task.id === id);
          if (!existing) return jsonResponse(404, errorEnvelope('NOT_FOUND', 'Not found.'));
          const next: TaskDto = { ...existing };
          if (typeof call.body?.title === 'string') next.title = call.body.title;
          if (typeof call.body?.description === 'string') next.description = call.body.description;
          if (typeof call.body?.status === 'string') next.status = call.body.status as TaskDto['status'];
          if (typeof call.body?.priority === 'string') {
            next.priority = call.body.priority as TaskDto['priority'];
          }
          if (call.body?.dueDate === null) delete next.dueDate;
          else if (typeof call.body?.dueDate === 'string') next.dueDate = call.body.dueDate;
          if (call.body?.assigneeMemberId === null) delete next.assigneeMemberId;
          else if (typeof call.body?.assigneeMemberId === 'string') {
            next.assigneeMemberId = call.body.assigneeMemberId;
          }
          if (Array.isArray(call.body?.labels)) next.labels = call.body.labels as string[];
          next.updatedAt = '2026-01-07T10:00:00.000Z';
          tasks = tasks.map((task) => (task.id === id ? next : task));
          return jsonResponse(200, { data: next });
        }
        if (call.method === 'DELETE') {
          tasks = tasks.filter((task) => task.id !== id);
          return noContentResponse();
        }
      }

      return undefined;
    });
    vi.stubGlobal('fetch', fn);
    window.history.replaceState({}, '', `/projects/${PROJECT_ID}`);

    renderApp();

    expect(await screen.findByRole('heading', { name: 'Nova launch' })).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'To do' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'In progress' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'In review' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Done' })).toBeTruthy();
    expect(screen.getByText('Write docs')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Move NOVA-1' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByRole('table', { name: 'Tasks' })).toBeTruthy();
    expect(screen.getByText('Ship build')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Board' }));
    expect(screen.getByLabelText('Task board')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Filter by status'), { target: { value: 'done' } });
    expect(screen.getByText('No tasks match those filters')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText('Write docs')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Filter by priority'), {
      target: { value: 'high' },
    });
    expect(screen.queryByText('Write docs')).toBeNull();
    expect(screen.getByText('Ship build')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));

    fireEvent.click(screen.getByRole('button', { name: 'Move NOVA-1' }));
    const moveMenu = screen.getByRole('menu', { name: 'Move NOVA-1' });
    fireEvent.click(within(moveMenu).getByRole('menuitemradio', { name: 'Done' }));

    await waitFor(() =>
      expect(
        calls.find(
          (call) => call.method === 'PATCH' && call.url.includes(`/tasks/${'1'.repeat(24)}`),
        )?.body,
      ).toEqual({ status: 'done' }),
    );
    expect(await screen.findByText('NOVA-1 moved to Done.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Write docs' }));
    const drawer = await screen.findByRole('dialog', { name: 'Write docs' });
    fireEvent.change(within(drawer).getByLabelText('Title'), {
      target: { value: 'Write launch docs' },
    });
    fireEvent.change(within(drawer).getByLabelText('Priority'), {
      target: { value: 'urgent' },
    });
    fireEvent.change(within(drawer).getByLabelText('Due date'), {
      target: { value: '2027-01-15' },
    });
    fireEvent.change(within(drawer).getByLabelText('Labels'), {
      target: { value: 'docs, launch' },
    });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      const patch = calls
        .filter(
          (call) => call.method === 'PATCH' && call.url.includes(`/tasks/${'1'.repeat(24)}`),
        )
        .at(-1);
      expect(patch?.body).toMatchObject({
        title: 'Write launch docs',
        priority: 'urgent',
        dueDate: '2027-01-15',
        labels: ['docs', 'launch'],
      });
    });
    expect(await within(drawer).findByText('Changes saved.')).toBeTruthy();

    fireEvent.click(within(drawer).getByRole('button', { name: 'Delete task' }));
    fireEvent.click(within(drawer).getByRole('button', { name: 'Delete permanently' }));

    await waitFor(() =>
      expect(
        calls.some(
          (call) =>
            call.method === 'DELETE' && call.url.includes(`/tasks/${'1'.repeat(24)}`),
        ),
      ).toBe(true),
    );
    expect(await screen.findByText('NOVA-1 deleted.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'New task' }));
    const createDialog = await screen.findByRole('dialog', { name: 'New task' });
    fireEvent.click(within(createDialog).getByRole('button', { name: 'Create task' }));
    expect(await within(createDialog).findByText('Task title is required.')).toBeTruthy();
    fireEvent.change(within(createDialog).getByLabelText('Title'), {
      target: { value: 'Publish release notes' },
    });
    fireEvent.change(within(createDialog).getByLabelText('Priority'), {
      target: { value: 'high' },
    });
    fireEvent.change(within(createDialog).getByLabelText('Assignee'), {
      target: { value: MEMBER_ID },
    });
    fireEvent.change(within(createDialog).getByLabelText('Labels'), {
      target: { value: 'release' },
    });
    fireEvent.click(within(createDialog).getByRole('button', { name: 'Create task' }));

    await waitFor(() =>
      expect(
        calls.find(
          (call) =>
            call.method === 'POST' &&
            call.url.endsWith(`/projects/${PROJECT_ID}/tasks`),
        )?.body,
      ).toMatchObject({
        title: 'Publish release notes',
        priority: 'high',
        assigneeMemberId: MEMBER_ID,
        labels: ['release'],
      }),
    );
    expect(await screen.findByText('NOVA-3 created.')).toBeTruthy();
    expect(await screen.findByText('Publish release notes')).toBeTruthy();
  }, 25000);

  it('renders read-only task and project UI for viewers', async () => {
    const me = makeMe({ permissions: ['project:read', 'task:read'] });
    const project = makeProject();
    const tasks = [makeTask({ title: 'Viewer reads this' })];
    const base = authHandler(me);
    const { fn } = makeFetch((call, url) => {
      const auth = base(call, url);
      if (auth) return auth;
      if (url.pathname.endsWith(`/projects/${PROJECT_ID}`) && call.method === 'GET') {
        return jsonResponse(200, { data: project });
      }
      if (url.pathname.endsWith(`/projects/${PROJECT_ID}/tasks`) && call.method === 'GET') {
        return jsonResponse(200, {
          data: tasks,
          meta: { page: 1, limit: 100, total: tasks.length, totalPages: 1 },
        });
      }
      return undefined;
    });
    vi.stubGlobal('fetch', fn);
    window.history.replaceState({}, '', `/projects/${PROJECT_ID}`);

    renderApp();

    expect(await screen.findByRole('heading', { name: 'Nova launch' })).toBeTruthy();
    await screen.findByText('Viewer reads this');
    expect(screen.queryByRole('button', { name: 'New task' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Move NOVA-1' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Viewer reads this' }));
    const drawer = await screen.findByRole('dialog', { name: 'Viewer reads this' });
    expect(within(drawer).getByText(/allow editing it/i)).toBeTruthy();
    expect(within(drawer).queryByRole('button', { name: 'Save changes' })).toBeNull();
    expect(within(drawer).queryByRole('button', { name: 'Delete task' })).toBeNull();
    expect((within(drawer).getByLabelText('Title') as HTMLInputElement).disabled).toBe(true);
  }, 15000);

  it('hides task UI and skips task requests when the tasks flag is disabled', async () => {
    const me = makeMe({
      permissions: ['*:*'],
      featureFlags: { tasks: false, auditLog: false, customBranding: true },
    });
    const project = makeProject();
    const base = authHandler(me);
    const { fn, calls } = makeFetch((call, url) => {
      const auth = base(call, url);
      if (auth) return auth;
      if (url.pathname.endsWith(`/projects/${PROJECT_ID}`) && call.method === 'GET') {
        return jsonResponse(200, { data: project });
      }
      return undefined;
    });
    vi.stubGlobal('fetch', fn);
    window.history.replaceState({}, '', `/projects/${PROJECT_ID}`);

    renderApp();

    expect(await screen.findByRole('heading', { name: 'Nova launch' })).toBeTruthy();
    expect(screen.getByText('Tasks are turned off')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New task' })).toBeNull();
    expect(screen.queryByLabelText('Task board')).toBeNull();
    expect(calls.some((call) => call.url.includes(`/projects/${PROJECT_ID}/tasks`))).toBe(false);
  }, 15000);
});
