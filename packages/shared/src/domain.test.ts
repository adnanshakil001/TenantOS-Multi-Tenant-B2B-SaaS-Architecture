import { describe, expect, it } from 'vitest';
import {
  createProjectSchema,
  createTaskSchema,
  idParamSchema,
  listProjectsQuerySchema,
  listTasksQuerySchema,
  updateProjectSchema,
  updateTaskSchema,
} from './domain.js';

describe('project and task validation schemas', () => {
  it('normalizes project keys to uppercase and rejects invalid keys or extra fields', () => {
    const parsed = createProjectSchema.parse({
      key: '  ops ',
      name: '  Operations Hub ',
      description: ' Dispatch planning ',
    });
    expect(parsed).toEqual({
      key: 'OPS',
      name: 'Operations Hub',
      description: 'Dispatch planning',
    });

    for (const key of ['A', '1ABC', 'ABC DEF', 'ABCDEFG', 'A_B']) {
      expect(createProjectSchema.safeParse({ key, name: 'Valid name' }).success).toBe(false);
    }
    expect(
      createProjectSchema.safeParse({ key: 'OPS', name: 'x' }).success,
    ).toBe(false);
    expect(
      createProjectSchema.safeParse({ key: 'OPS', name: 'Valid name', taskSeq: 99 }).success,
    ).toBe(false);
  });

  it('requires at least one allowlisted field on project updates', () => {
    expect(updateProjectSchema.safeParse({}).success).toBe(false);
    expect(updateProjectSchema.safeParse({ status: 'archived' }).success).toBe(true);
    expect(updateProjectSchema.safeParse({ key: 'NEWKEY' }).success).toBe(false);
    expect(updateProjectSchema.safeParse({ status: 'deleted' }).success).toBe(false);
  });

  it('parses paginated list queries with defaults, bounds, and strict keys', () => {
    expect(listProjectsQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    expect(
      listProjectsQuerySchema.parse({
        status: '',
        q: '',
        page: '2',
        limit: '100',
      }),
    ).toEqual({ status: undefined, q: undefined, page: 2, limit: 100 });

    expect(listProjectsQuerySchema.safeParse({ status: 'paused' }).success).toBe(false);
    expect(listProjectsQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(listProjectsQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(listProjectsQuerySchema.safeParse({ limit: '1.5' }).success).toBe(false);
    expect(listProjectsQuerySchema.safeParse({ sort: 'name' }).success).toBe(false);

    expect(listTasksQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
    const taskQuery = listTasksQuerySchema.parse({
      status: 'todo',
      priority: 'high',
      assignee: '0123456789abcdef01234567',
    });
    expect(taskQuery).toMatchObject({
      status: 'todo',
      priority: 'high',
      assignee: '0123456789abcdef01234567',
      page: 1,
      limit: 20,
    });
    expect(listTasksQuerySchema.safeParse({ priority: 'critical' }).success).toBe(false);
    expect(listTasksQuerySchema.safeParse({ assignee: 'not-an-id' }).success).toBe(false);
    expect(listTasksQuerySchema.safeParse({ status: 'todo', extra: 'x' }).success).toBe(false);
  });

  it('validates task create/update payloads including nullable clears and field limits', () => {
    const memberId = '0123456789abcdef01234567';
    const created = createTaskSchema.parse({
      title: '  First task ',
      description: ' Details ',
      status: 'in_progress',
      priority: 'high',
      assigneeMemberId: memberId,
      dueDate: '2026-12-30',
      labels: ['api', 'billing'],
    });
    expect(created.title).toBe('First task');
    expect(created.dueDate).toBe('2026-12-30');

    expect(createTaskSchema.safeParse({ title: '' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'x'.repeat(141) }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Task', description: 'x'.repeat(5001) }).success).toBe(
      false,
    );
    expect(
      createTaskSchema.safeParse({ title: 'Task', labels: Array.from({ length: 11 }, (_, i) => `l${i}`) })
        .success,
    ).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Task', labels: ['x'.repeat(25)] }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Task', assigneeMemberId: 'bad' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Task', dueDate: 'tomorrow' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Task', status: 'blocked' }).success).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Task', number: 5 }).success).toBe(false);

    expect(updateTaskSchema.safeParse({}).success).toBe(false);
    expect(
      updateTaskSchema.safeParse({ assigneeMemberId: null, dueDate: null, status: 'done' }).success,
    ).toBe(true);
    expect(
      updateTaskSchema.parse({ dueDate: '2026-12-30T12:00:00.000Z' }).dueDate,
    ).toBe('2026-12-30T12:00:00.000Z');
    expect(updateTaskSchema.safeParse({ projectId: memberId }).success).toBe(false);
    expect(updateTaskSchema.safeParse({ reporterMemberId: memberId }).success).toBe(false);
  });

  it('requires lowercase 24-hex route ids', () => {
    expect(idParamSchema.safeParse({ id: '0123456789abcdef01234567' }).success).toBe(true);
    expect(idParamSchema.safeParse({ id: '0123456789ABCDEF01234567' }).success).toBe(false);
    expect(idParamSchema.safeParse({ id: '1234' }).success).toBe(false);
    expect(idParamSchema.safeParse({ id: '0123456789abcdef01234567', extra: '1' }).success).toBe(false);
  });
});
