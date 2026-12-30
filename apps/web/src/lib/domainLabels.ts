import type { ProjectStatus, TaskPriority, TaskStatus } from '@tenantos/shared';

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Active',
  archived: 'Archived',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  in_review: 'In review',
  done: 'Done',
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent',
};

export function taskKey(projectKey: string, number: number): string {
  return `${projectKey}-${number}`;
}

export function toDateInputValue(value?: string): string {
  if (!value) return '';
  return value.slice(0, 10);
}

export function formatDate(value?: string | null): string {
  if (!value) return '—';
  const date = value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function shortMemberLabel(memberId: string): string {
  return `Member ••••${memberId.slice(-4)}`;
}

export function parseLabelsInput(value: string): string[] {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const raw of value.split(',')) {
    const label = raw.trim();
    if (!label || seen.has(label)) continue;
    seen.add(label);
    labels.push(label);
  }
  return labels;
}
