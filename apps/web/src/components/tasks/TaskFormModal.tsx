import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskDto,
  type TaskPriority,
  type TaskStatus,
} from '@tenantos/shared';
import { useState, type FormEvent } from 'react';
import { apiPost } from '../../lib/apiClient';
import { collectFieldErrors, getApiErrorMessage } from '../../lib/apiErrors';
import {
  parseLabelsInput,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
} from '../../lib/domainLabels';
import { Button } from '../ui/Button';
import {
  Field,
  FieldError,
  FieldGrid,
  Form,
  FormActions,
  FormAlert,
  Hint,
  Input,
  Label,
  Select,
  Textarea,
} from '../ui/Form';
import { Modal } from '../ui/Modal';

type FieldName = 'title' | 'description' | 'priority' | 'dueDate' | 'assignee' | 'labels' | 'status';

function validateLabelsInput(value: string): { labels: string[]; error?: string } {
  const raw = value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (raw.length > 10) {
    return { labels: raw, error: 'Use at most 10 labels.' };
  }
  if (raw.some((label) => label.length > 24)) {
    return { labels: raw, error: 'Each label must be at most 24 characters.' };
  }
  return { labels: parseLabelsInput(value) };
}

export function TaskFormModal({
  projectId,
  currentMember,
  onClose,
  onSaved,
}: {
  projectId: string;
  currentMember: { id: string; name: string };
  onClose: () => void;
  onSaved: (task: TaskDto) => void | Promise<void>;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [assignee, setAssignee] = useState('');
  const [labelsInput, setLabelsInput] = useState('');
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const clearError = (field: FieldName) => {
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;

    const nextErrors: Partial<Record<FieldName, string>> = {};
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();
    if (!trimmedTitle) {
      nextErrors.title = 'Task title is required.';
    } else if (trimmedTitle.length > 140) {
      nextErrors.title = 'Task title must be at most 140 characters.';
    }
    if (trimmedDescription.length > 5000) {
      nextErrors.description = 'Description must be at most 5000 characters.';
    }
    const { labels, error: labelsError } = validateLabelsInput(labelsInput);
    if (labelsError) nextErrors.labels = labelsError;

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    setFormError(null);
    try {
      const saved = await apiPost<TaskDto>(`/projects/${projectId}/tasks`, {
        title: trimmedTitle,
        ...(trimmedDescription ? { description: trimmedDescription } : {}),
        status,
        priority,
        ...(dueDate ? { dueDate } : {}),
        ...(labels.length > 0 ? { labels } : {}),
        ...(assignee ? { assigneeMemberId: assignee } : {}),
      });
      await onSaved(saved);
      onClose();
    } catch (err) {
      const fields = collectFieldErrors(err);
      setErrors({
        title: fields.title,
        description: fields.description,
        status: fields.status,
        priority: fields.priority,
        dueDate: fields.dueDate,
        assignee: fields.assigneeMemberId,
        labels: fields.labels,
      });
      setFormError(getApiErrorMessage(err, 'Could not create the task. Try again.'));
      setPending(false);
    }
  };

  return (
    <Modal
      title="New task"
      description="Add a task to this project. You can change any of these details later."
      onClose={onClose}
      width="560px"
      labelledBy="task-form-title"
    >
      <Form onSubmit={(event) => void handleSubmit(event)} noValidate>
        {formError ? <FormAlert role="alert">{formError}</FormAlert> : null}

        <Field>
          <Label htmlFor="task-title">Title</Label>
          <Input
            id="task-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              clearError('title');
            }}
            placeholder="Write launch checklist"
            maxLength={140}
            disabled={pending}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? 'task-title-error' : undefined}
            autoFocus
          />
          {errors.title ? <FieldError id="task-title-error">{errors.title}</FieldError> : null}
        </Field>

        <Field>
          <Label htmlFor="task-description">Description</Label>
          <Textarea
            id="task-description"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              clearError('description');
            }}
            placeholder="Add context, acceptance notes, or links."
            maxLength={5000}
            disabled={pending}
            aria-invalid={Boolean(errors.description)}
          />
          {errors.description ? <FieldError>{errors.description}</FieldError> : null}
        </Field>

        <FieldGrid>
          <Field>
            <Label htmlFor="task-status">Status</Label>
            <Select
              id="task-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as TaskStatus)}
              disabled={pending}
            >
              {TASK_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {TASK_STATUS_LABELS[option]}
                </option>
              ))}
            </Select>
          </Field>
          <Field>
            <Label htmlFor="task-priority">Priority</Label>
            <Select
              id="task-priority"
              value={priority}
              onChange={(event) => setPriority(event.target.value as TaskPriority)}
              disabled={pending}
            >
              {TASK_PRIORITIES.map((option) => (
                <option key={option} value={option}>
                  {TASK_PRIORITY_LABELS[option]}
                </option>
              ))}
            </Select>
          </Field>
        </FieldGrid>

        <FieldGrid>
          <Field>
            <Label htmlFor="task-due-date">Due date</Label>
            <Input
              id="task-due-date"
              type="date"
              value={dueDate}
              onChange={(event) => {
                setDueDate(event.target.value);
                clearError('dueDate');
              }}
              disabled={pending}
              aria-invalid={Boolean(errors.dueDate)}
            />
            {errors.dueDate ? <FieldError>{errors.dueDate}</FieldError> : null}
          </Field>
          <Field>
            <Label htmlFor="task-assignee">Assignee</Label>
            <Select
              id="task-assignee"
              value={assignee}
              onChange={(event) => {
                setAssignee(event.target.value);
                clearError('assignee');
              }}
              disabled={pending}
            >
              <option value="">Unassigned</option>
              <option value={currentMember.id}>Me ({currentMember.name})</option>
            </Select>
            {errors.assignee ? <FieldError>{errors.assignee}</FieldError> : null}
          </Field>
        </FieldGrid>

        <Field>
          <Label htmlFor="task-labels">Labels</Label>
          <Input
            id="task-labels"
            value={labelsInput}
            onChange={(event) => {
              setLabelsInput(event.target.value);
              clearError('labels');
            }}
            placeholder="frontend, launch, bug"
            disabled={pending}
            aria-invalid={Boolean(errors.labels)}
            aria-describedby={errors.labels ? 'task-labels-error' : 'task-labels-hint'}
          />
          {errors.labels ? (
            <FieldError id="task-labels-error">{errors.labels}</FieldError>
          ) : (
            <Hint id="task-labels-hint">Separate labels with commas. Up to 10 labels.</Hint>
          )}
        </Field>

        <FormActions>
          <Button type="button" $variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? 'Creating…' : 'Create task'}
          </Button>
        </FormActions>
      </Form>
    </Modal>
  );
}
