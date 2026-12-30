import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskDto,
  type TaskPriority,
  type TaskStatus,
  type UpdateTaskInput,
} from '@tenantos/shared';
import { Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import styled, { keyframes } from 'styled-components';
import {
  formatDate,
  parseLabelsInput,
  shortMemberLabel,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  taskKey,
  toDateInputValue,
} from '../../lib/domainLabels';
import { getApiErrorMessage } from '../../lib/apiErrors';
import { KeyChip } from '../ui/Badge';
import { Button } from '../ui/Button';
import {
  Field,
  FieldError,
  FieldGrid,
  Form,
  FormAlert,
  Hint,
  Input,
  Label,
  Select,
  Textarea,
} from '../ui/Form';

const slideIn = keyframes`
  from { transform: translateX(22px); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
`;

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 55;
  display: flex;
  justify-content: flex-end;
  background: var(--overlay);
`;

const Panel = styled.aside`
  width: min(500px, 100vw);
  height: 100%;
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--border);
  background: var(--surface);
  box-shadow: var(--shadow-md);
  outline: none;
  animation: ${slideIn} 180ms cubic-bezier(0.23, 1, 0.32, 1);
`;

const Header = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  padding: 22px 24px 16px;
  border-bottom: 1px solid var(--border);
`;

const HeaderMain = styled.div`
  min-width: 0;
`;

const KickerRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
`;

const Kicker = styled.span`
  color: var(--text-subtle);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
`;

const DrawerTitle = styled.h2`
  margin: 0;
  font-family: var(--font-display);
  font-size: 30px;
  line-height: 1.05;
  font-weight: 500;
  letter-spacing: -0.022em;
  color: var(--text);
`;

const CloseButton = styled.button`
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--text-muted);
  cursor: pointer;
  transition: background-color 140ms ease-out, color 140ms ease-out;

  &:hover {
    background: var(--surface-muted);
    color: var(--text);
  }
`;

const DrawerForm = styled(Form)`
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
`;

const ScrollBody = styled.div`
  flex: 1;
  overflow-y: auto;
  padding: 20px 24px 24px;
  display: grid;
  gap: 16px;
  align-content: start;
`;

const Footer = styled.div`
  display: grid;
  gap: 12px;
  padding: 16px 24px 20px;
  border-top: 1px solid var(--border);
  background: var(--surface);
`;

const FooterActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
`;

const FooterRight = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-left: auto;
`;

const StatusMessage = styled.div`
  color: var(--success);
  font-size: 12px;
  font-weight: 500;
`;

const ReadOnlyNote = styled.p`
  margin: 0;
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.5;
`;

const DeleteConfirm = styled.div`
  display: grid;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--danger);
  border-radius: 12px;
  background: var(--danger-bg);
`;

const DeletePrompt = styled.p`
  margin: 0;
  color: var(--danger);
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.5;
`;

const DeleteActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const LabelPreview = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
`;

const LabelChip = styled.span`
  padding: 3px 8px;
  border-radius: 999px;
  background: var(--surface-muted);
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 10px;
  line-height: 1.35;
`;

const MetaGrid = styled.dl`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin: 4px 0 0;
  padding-top: 16px;
  border-top: 1px solid var(--border);

  @media (max-width: 460px) {
    grid-template-columns: minmax(0, 1fr);
  }

  dt {
    margin: 0 0 4px;
    color: var(--text-subtle);
    font-family: var(--font-mono);
    font-size: 9.5px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  dd {
    margin: 0;
    color: var(--text-muted);
    font-size: 12px;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
`;

type FieldName = 'title' | 'description' | 'dueDate' | 'labels';

function validateLabels(value: string): { labels: string[]; error?: string } {
  const raw = value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (raw.length > 10) return { labels: raw, error: 'Use at most 10 labels.' };
  if (raw.some((label) => label.length > 24)) {
    return { labels: raw, error: 'Each label must be at most 24 characters.' };
  }
  return { labels: parseLabelsInput(value) };
}

export function TaskDrawer({
  task,
  projectKey,
  currentMember,
  canUpdate,
  canDelete,
  onClose,
  onSave,
  onDelete,
}: {
  task: TaskDto;
  projectKey: string;
  currentMember: { id: string; name: string };
  canUpdate: boolean;
  canDelete: boolean;
  onClose: () => void;
  onSave: (input: UpdateTaskInput) => Promise<TaskDto>;
  onDelete: () => Promise<void>;
}) {
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [priority, setPriority] = useState<TaskPriority>(task.priority);
  const [dueDate, setDueDate] = useState(toDateInputValue(task.dueDate));
  const [assignee, setAssignee] = useState(task.assigneeMemberId ?? '');
  const [labelsInput, setLabelsInput] = useState(task.labels.join(', '));
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const panel = panelRef.current;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel?.focus();

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusables.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('keydown', handleKey);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  useEffect(() => {
    setTitle(task.title);
    setDescription(task.description);
    setStatus(task.status);
    setPriority(task.priority);
    setDueDate(toDateInputValue(task.dueDate));
    setAssignee(task.assigneeMemberId ?? '');
    setLabelsInput(task.labels.join(', '));
    setErrors({});
    setError(null);
    setConfirmDelete(false);
  }, [task.id, task.updatedAt, task.title, task.description, task.status, task.priority, task.dueDate, task.assigneeMemberId, task.labels]);

  useEffect(() => {
    setSaveMessage(null);
    setDeletePending(false);
  }, [task.id]);

  const clearError = (field: FieldName) => {
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    setSaveMessage(null);
  };

  const otherAssignee =
    task.assigneeMemberId && task.assigneeMemberId !== currentMember.id
      ? task.assigneeMemberId
      : null;
  const parsedPreview = parseLabelsInput(labelsInput);
  const taskLabel = taskKey(projectKey, task.number);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || !canUpdate) return;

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
    const { labels, error: labelsError } = validateLabels(labelsInput);
    if (labelsError) nextErrors.labels = labelsError;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    setError(null);
    setSaveMessage(null);
    try {
      await onSave({
        title: trimmedTitle,
        description: trimmedDescription,
        status,
        priority,
        dueDate: dueDate || null,
        assigneeMemberId: assignee || null,
        labels,
      });
      setSaveMessage('Changes saved.');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save the task. Try again.'));
    } finally {
      setPending(false);
    }
  };

  const handleDelete = async () => {
    if (deletePending) return;
    setDeletePending(true);
    setError(null);
    try {
      await onDelete();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not delete the task. Try again.'));
      setDeletePending(false);
    }
  };

  const fieldsDisabled = pending || deletePending || !canUpdate;

  return (
    <Overlay
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !pending && !deletePending) onClose();
      }}
    >
      <Panel
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-drawer-title"
        tabIndex={-1}
      >
        <Header>
          <HeaderMain>
            <KickerRow>
              <KeyChip>{taskLabel}</KeyChip>
              <Kicker>Task details</Kicker>
            </KickerRow>
            <DrawerTitle id="task-drawer-title">{task.title}</DrawerTitle>
          </HeaderMain>
          <CloseButton type="button" aria-label="Close task" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </CloseButton>
        </Header>

        <DrawerForm onSubmit={(event) => void handleSave(event)} noValidate>
          <ScrollBody>
            {error ? <FormAlert role="alert">{error}</FormAlert> : null}

            <Field>
              <Label htmlFor="drawer-task-title">Title</Label>
              <Input
                id="drawer-task-title"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  clearError('title');
                }}
                maxLength={140}
                disabled={fieldsDisabled}
                aria-invalid={Boolean(errors.title)}
              />
              {errors.title ? <FieldError>{errors.title}</FieldError> : null}
            </Field>

            <Field>
              <Label htmlFor="drawer-task-description">Description</Label>
              <Textarea
                id="drawer-task-description"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  clearError('description');
                }}
                placeholder="No description yet."
                maxLength={5000}
                disabled={fieldsDisabled}
                aria-invalid={Boolean(errors.description)}
              />
              {errors.description ? <FieldError>{errors.description}</FieldError> : null}
            </Field>

            <FieldGrid>
              <Field>
                <Label htmlFor="drawer-task-status">Status</Label>
                <Select
                  id="drawer-task-status"
                  value={status}
                  onChange={(event) => {
                    setStatus(event.target.value as TaskStatus);
                    setSaveMessage(null);
                  }}
                  disabled={fieldsDisabled}
                >
                  {TASK_STATUSES.map((option) => (
                    <option key={option} value={option}>
                      {TASK_STATUS_LABELS[option]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field>
                <Label htmlFor="drawer-task-priority">Priority</Label>
                <Select
                  id="drawer-task-priority"
                  value={priority}
                  onChange={(event) => {
                    setPriority(event.target.value as TaskPriority);
                    setSaveMessage(null);
                  }}
                  disabled={fieldsDisabled}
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
                <Label htmlFor="drawer-task-due">Due date</Label>
                <Input
                  id="drawer-task-due"
                  type="date"
                  value={dueDate}
                  onChange={(event) => {
                    setDueDate(event.target.value);
                    clearError('dueDate');
                  }}
                  disabled={fieldsDisabled}
                  aria-invalid={Boolean(errors.dueDate)}
                />
                {errors.dueDate ? <FieldError>{errors.dueDate}</FieldError> : null}
              </Field>
              <Field>
                <Label htmlFor="drawer-task-assignee">Assignee</Label>
                <Select
                  id="drawer-task-assignee"
                  value={assignee}
                  onChange={(event) => {
                    setAssignee(event.target.value);
                    setSaveMessage(null);
                  }}
                  disabled={fieldsDisabled}
                >
                  <option value="">Unassigned</option>
                  <option value={currentMember.id}>Me ({currentMember.name})</option>
                  {otherAssignee ? (
                    <option value={otherAssignee}>{shortMemberLabel(otherAssignee)}</option>
                  ) : null}
                </Select>
              </Field>
            </FieldGrid>

            <Field>
              <Label htmlFor="drawer-task-labels">Labels</Label>
              <Input
                id="drawer-task-labels"
                value={labelsInput}
                onChange={(event) => {
                  setLabelsInput(event.target.value);
                  clearError('labels');
                }}
                placeholder="frontend, launch, bug"
                disabled={fieldsDisabled}
                aria-invalid={Boolean(errors.labels)}
                aria-describedby={errors.labels ? 'drawer-labels-error' : 'drawer-labels-hint'}
              />
              {errors.labels ? (
                <FieldError id="drawer-labels-error">{errors.labels}</FieldError>
              ) : (
                <Hint id="drawer-labels-hint">Separate labels with commas. Up to 10 labels.</Hint>
              )}
              {parsedPreview.length > 0 ? (
                <LabelPreview aria-label="Task labels">
                  {parsedPreview.map((label) => (
                    <LabelChip key={label}>{label}</LabelChip>
                  ))}
                </LabelPreview>
              ) : null}
            </Field>

            <MetaGrid>
              <div>
                <dt>Reporter</dt>
                <dd>
                  {task.reporterMemberId === currentMember.id
                    ? `You (${currentMember.name})`
                    : shortMemberLabel(task.reporterMemberId)}
                </dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>{formatDate(task.createdAt)}</dd>
              </div>
              <div>
                <dt>Updated</dt>
                <dd>{formatDate(task.updatedAt)}</dd>
              </div>
            </MetaGrid>
          </ScrollBody>

          <Footer>
            {confirmDelete ? (
              <DeleteConfirm>
                <DeletePrompt>
                  Delete {taskLabel} permanently? This can&rsquo;t be undone.
                </DeletePrompt>
                <DeleteActions>
                  <Button
                    type="button"
                    $variant="secondary"
                    $compact
                    disabled={deletePending}
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    $variant="danger"
                    $compact
                    disabled={deletePending}
                    onClick={() => void handleDelete()}
                  >
                    {deletePending ? 'Deleting…' : 'Delete permanently'}
                  </Button>
                </DeleteActions>
              </DeleteConfirm>
            ) : null}

            {!canUpdate ? (
              <ReadOnlyNote>
                You can view this task, but your role doesn&rsquo;t allow editing it.
              </ReadOnlyNote>
            ) : null}

            {saveMessage ? <StatusMessage role="status">{saveMessage}</StatusMessage> : null}

            <FooterActions>
              {canDelete && !confirmDelete ? (
                <Button
                  type="button"
                  $variant="ghost"
                  $compact
                  disabled={pending || deletePending}
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Delete task
                </Button>
              ) : null}
              <FooterRight>
                <Button
                  type="button"
                  $variant="secondary"
                  $compact
                  disabled={pending || deletePending}
                  onClick={onClose}
                >
                  Close
                </Button>
                {canUpdate ? (
                  <Button type="submit" $compact disabled={pending || deletePending}>
                    {pending ? 'Saving…' : 'Save changes'}
                  </Button>
                ) : null}
              </FooterRight>
            </FooterActions>
          </Footer>
        </DrawerForm>
      </Panel>
    </Overlay>
  );
}
