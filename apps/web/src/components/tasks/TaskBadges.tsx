import type { TaskPriority, TaskStatus } from '@tenantos/shared';
import { Badge, type BadgeTone } from '../ui/Badge';
import { TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from '../../lib/domainLabels';

const STATUS_TONES: Record<TaskStatus, BadgeTone> = {
  todo: 'neutral',
  in_progress: 'info',
  in_review: 'warning',
  done: 'success',
};

const PRIORITY_TONES: Record<TaskPriority, BadgeTone> = {
  low: 'neutral',
  medium: 'info',
  high: 'warning',
  urgent: 'danger',
};

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <Badge $tone={STATUS_TONES[status]}>{TASK_STATUS_LABELS[status]}</Badge>;
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return <Badge $tone={PRIORITY_TONES[priority]}>{TASK_PRIORITY_LABELS[priority]}</Badge>;
}
