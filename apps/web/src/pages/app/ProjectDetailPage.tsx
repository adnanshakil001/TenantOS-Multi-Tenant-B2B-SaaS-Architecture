import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  type ProjectDto,
  type TaskDto,
  type TaskPriority,
  type TaskStatus,
  type UpdateTaskInput,
} from '@tenantos/shared';
import {
  ArrowLeft,
  CalendarDays,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Trash2,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import styled from 'styled-components';
import { ProjectFormModal } from '../../components/projects/ProjectFormModal';
import { TaskDrawer } from '../../components/tasks/TaskDrawer';
import { TaskFormModal } from '../../components/tasks/TaskFormModal';
import { PriorityBadge, TaskStatusBadge } from '../../components/tasks/TaskBadges';
import { TaskMoveMenu } from '../../components/tasks/TaskMoveMenu';
import { Badge, KeyChip } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import {
  EmptyState,
  ErrorState,
  HeaderActions,
  LoadingPanel,
  PageHeader,
  PageSubtitle,
  PageTitle,
  Panel,
  SkeletonBlock,
  SkeletonStack,
} from '../../components/ui/States';
import { useAuth } from '../../context/AuthProvider';
import { ApiError, apiDelete, apiGet, apiListGet, apiPatch } from '../../lib/apiClient';
import { getApiErrorMessage } from '../../lib/apiErrors';
import {
  formatDate,
  PROJECT_STATUS_LABELS,
  shortMemberLabel,
  TASK_PRIORITY_LABELS,
  TASK_STATUS_LABELS,
  taskKey,
} from '../../lib/domainLabels';

const BackLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 18px;
  color: var(--text-muted);
  font-size: 12.5px;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    color: var(--text);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

const ProjectMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
`;

const Notice = styled.div<{ $error?: boolean }>`
  display: flex;
  align-items: center;
  margin-bottom: 14px;
  padding: 10px 13px;
  border: 1px solid ${(p) => (p.$error ? 'var(--danger)' : 'var(--border-strong)')};
  border-radius: 12px;
  background: ${(p) => (p.$error ? 'var(--danger-bg)' : 'var(--surface)')};
  color: ${(p) => (p.$error ? 'var(--danger)' : 'var(--text-muted)')};
  font-size: 12.5px;
  line-height: 1.45;
`;

const TasksToolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
`;

const ViewToggle = styled.div`
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface-muted);
`;

const ViewButton = styled.button<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 13px;
  border: 0;
  border-radius: 999px;
  background: ${(p) => (p.$active ? 'var(--surface)' : 'transparent')};
  color: ${(p) => (p.$active ? 'var(--text)' : 'var(--text-muted)')};
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: ${(p) => (p.$active ? 'var(--shadow-sm)' : 'none')};
  transition: background-color 140ms ease-out, color 140ms ease-out;

  &:hover {
    color: var(--text);
  }
`;

const TaskSummary = styled.span`
  color: var(--text-muted);
  font-size: 12px;
`;

const FilterBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
`;

const FilterLabel = styled.label`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 600;
`;

const FilterSelect = styled.select`
  height: 34px;
  max-width: 190px;
  padding: 0 9px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;

  &:focus {
    outline: 2px solid var(--brand-primary);
    outline-offset: 1px;
  }
`;

const ClearFilters = styled.button`
  height: 34px;
  padding: 0 11px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--text-muted);
  font-family: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: var(--surface-muted);
    color: var(--text);
  }
`;

const BoardGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(220px, 1fr));
  gap: 12px;
  overflow-x: auto;
  padding-bottom: 8px;
`;

const Column = styled.section`
  display: flex;
  flex-direction: column;
  min-height: 250px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface-muted);
`;

const ColumnHead = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 4px 10px;
`;

const ColumnTitle = styled.h2`
  margin: 0;
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.01em;
`;

const ColumnCount = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--surface);
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 10px;
`;

const ColumnBody = styled.div`
  display: grid;
  gap: 8px;
  align-content: start;
`;

const ColumnEmpty = styled.div`
  padding: 18px 8px;
  border: 1px dashed var(--border-strong);
  border-radius: 12px;
  color: var(--text-subtle);
  font-size: 11.5px;
  text-align: center;
`;

const TaskCard = styled.article`
  display: grid;
  gap: 8px;
  padding: 11px 11px 10px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  transition: border-color 140ms ease-out;

  &:hover {
    border-color: var(--border-strong);
  }
`;

const CardTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const CardTitleButton = styled.button`
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

const CardMeta = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
`;

const MetaText = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--text-subtle);
  font-size: 10.5px;
  line-height: 1.35;
`;

const LabelRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`;

const LabelChip = styled.span`
  padding: 2px 6px;
  border-radius: 999px;
  background: var(--surface-muted);
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 9.5px;
  line-height: 1.4;
`;

const TableWrap = styled.div`
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: 18px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
`;

const Table = styled.table`
  width: 100%;
  min-width: 820px;
  border-collapse: collapse;
`;

const Th = styled.th`
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
  background: var(--surface-muted);
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.04em;
  text-align: left;
  text-transform: uppercase;
  white-space: nowrap;
`;

const Td = styled.td`
  padding: 12px 14px;
  border-top: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 12.5px;
  line-height: 1.45;
  vertical-align: middle;
`;

const Tr = styled.tr`
  transition: background-color 120ms ease-out;

  &:first-child td {
    border-top: 0;
  }

  &:hover {
    background: var(--surface-muted);
  }
`;

const TaskCell = styled.div`
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 240px;
`;

const TaskTitleLink = styled.button`
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

const RightActions = styled.div`
  display: flex;
  justify-content: flex-end;
`;

const TaskDisabledTitle = styled.h2`
  margin: 0 0 8px;
  font-family: var(--font-display);
  font-size: 24px;
  line-height: 1.1;
  font-weight: 500;
  letter-spacing: -0.018em;
  color: var(--text);
`;

const TaskDisabledText = styled.p`
  margin: 0;
  max-width: 58ch;
  color: var(--text-muted);
  font-size: 13px;
  line-height: 1.6;
`;

export function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const { session, can } = useAuth();

  const canUpdateProject = can('project:update');
  const canDeleteProject = can('project:delete');
  const canCreateTask = can('task:create');
  const canUpdateTask = can('task:update');
  const canDeleteTask = can('task:delete');
  const tasksEnabled = Boolean(session?.featureFlags.tasks);
  const canReadTasks = can('task:read');
  const tasksVisible = tasksEnabled && canReadTasks;

  const [project, setProject] = useState<ProjectDto | null>(null);
  const [projectLoading, setProjectLoading] = useState(true);
  const [projectError, setProjectError] = useState<{ message: string; notFound?: boolean } | null>(
    null,
  );
  const [projectRefresh, setProjectRefresh] = useState(0);
  const [projectBusy, setProjectBusy] = useState(false);

  const [tasks, setTasks] = useState<TaskDto[]>([]);
  const [tasksLoading, setTasksLoading] = useState(tasksVisible);
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [tasksRefresh, setTasksRefresh] = useState(0);
  const [movingId, setMovingId] = useState<string | null>(null);

  const [view, setView] = useState<'board' | 'list'>('board');
  const [statusFilter, setStatusFilter] = useState<'all' | TaskStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  const projectRequestRef = useRef(0);
  const tasksRequestRef = useRef(0);

  useEffect(() => {
    if (!projectId) return;
    const requestId = ++projectRequestRef.current;
    setProjectLoading(true);
    setProjectError(null);

    apiGet<ProjectDto>(`/projects/${projectId}`)
      .then((result) => {
        if (requestId !== projectRequestRef.current) return;
        setProject(result);
        setProjectLoading(false);
      })
      .catch((err: unknown) => {
        if (requestId !== projectRequestRef.current) return;
        const notFound = err instanceof ApiError && (err.status === 404 || err.code === 'NOT_FOUND');
        setProjectError({
          notFound,
          message: notFound
            ? 'This project may have been deleted, or it belongs to another workspace.'
            : getApiErrorMessage(err, 'Could not load this project. Try again.'),
        });
        setProjectLoading(false);
      });

    return () => {
      projectRequestRef.current += 1;
    };
  }, [projectId, projectRefresh]);

  useEffect(() => {
    if (!tasksVisible || !projectId) {
      setTasks([]);
      setTasksLoading(false);
      setTasksError(null);
      return;
    }

    const requestId = ++tasksRequestRef.current;
    setTasksLoading(true);
    setTasksError(null);

    apiListGet<TaskDto>(`/projects/${projectId}/tasks?limit=100`)
      .then((result) => {
        if (requestId !== tasksRequestRef.current) return;
        setTasks(result.data);
        setTasksLoading(false);
      })
      .catch((err: unknown) => {
        if (requestId !== tasksRequestRef.current) return;
        setTasksError(getApiErrorMessage(err, 'Could not load tasks. Try again.'));
        setTasksLoading(false);
      });

    return () => {
      tasksRequestRef.current += 1;
    };
  }, [projectId, tasksVisible, tasksRefresh]);

  if (!session) return null;

  const selectedTask = selectedTaskId
    ? tasks.find((task) => task.id === selectedTaskId) ?? null
    : null;

  const handleToggleArchive = async () => {
    if (!project || projectBusy) return;
    setProjectBusy(true);
    setNotice(null);
    const nextStatus = project.status === 'active' ? 'archived' : 'active';
    try {
      const updated = await apiPatch<ProjectDto>(`/projects/${project.id}`, {
        status: nextStatus,
      });
      setProject(updated);
      setNotice({
        text:
          nextStatus === 'archived'
            ? `${updated.key} was archived.`
            : `${updated.key} is active again.`,
      });
    } catch (err) {
      setNotice({
        text: getApiErrorMessage(err, 'Could not update the project. Try again.'),
        error: true,
      });
    } finally {
      setProjectBusy(false);
    }
  };

  const handleMoveTask = async (task: TaskDto, status: TaskStatus) => {
    if (!project || task.status === status || movingId === task.id) return;
    setMovingId(task.id);
    setNotice(null);
    try {
      const updated = await apiPatch<TaskDto>(`/tasks/${task.id}`, { status });
      setTasks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setNotice({
        text: `${taskKey(project.key, updated.number)} moved to ${TASK_STATUS_LABELS[updated.status]}.`,
      });
    } catch (err) {
      setNotice({
        text: getApiErrorMessage(err, 'Could not move the task. Try again.'),
        error: true,
      });
    } finally {
      setMovingId(null);
    }
  };

  const handleSaveTask = async (taskId: string, input: UpdateTaskInput): Promise<TaskDto> => {
    const updated = await apiPatch<TaskDto>(`/tasks/${taskId}`, input);
    setTasks((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    return updated;
  };

  const handleDeleteTask = async (task: TaskDto): Promise<void> => {
    if (!project) return;
    await apiDelete(`/tasks/${task.id}`);
    setTasks((prev) => prev.filter((item) => item.id !== task.id));
    setSelectedTaskId(null);
    setNotice({ text: `${taskKey(project.key, task.number)} deleted.` });
  };

  if (projectLoading && !project) {
    return (
      <>
        <BackLink to="/projects">
          <ArrowLeft size={14} aria-hidden="true" />
          All projects
        </BackLink>
        <LoadingPanel aria-busy="true" aria-label="Loading project">
          <SkeletonStack>
            <SkeletonBlock $w="80px" $h="18px" />
            <SkeletonBlock $w="52%" $h="46px" />
            <SkeletonBlock $w="78%" />
            <SkeletonBlock $w="100%" $h="120px" />
          </SkeletonStack>
        </LoadingPanel>
      </>
    );
  }

  if (projectError || !project) {
    return (
      <>
        <BackLink to="/projects">
          <ArrowLeft size={14} aria-hidden="true" />
          All projects
        </BackLink>
        {projectError?.notFound ? (
          <EmptyState
            title="Project not found"
            message={
              projectError.message ??
              'This project may have been deleted, or it belongs to another workspace.'
            }
            action={
              <Button type="button" $variant="secondary" onClick={() => navigate('/projects')}>
                Back to projects
              </Button>
            }
          />
        ) : (
          <ErrorState
            title="Could not load this project"
            message={projectError?.message ?? 'Could not load this project. Try again.'}
            onRetry={() => setProjectRefresh((key) => key + 1)}
          />
        )}
      </>
    );
  }

  const doneCount = tasks.filter((task) => task.status === 'done').length;
  const assigneeIds = Array.from(
    new Set(
      tasks
        .map((task) => task.assigneeMemberId)
        .filter((id): id is string => Boolean(id) && id !== session.member.id),
    ),
  );
  const filteredTasks = tasks.filter((task) => {
    if (statusFilter !== 'all' && task.status !== statusFilter) return false;
    if (priorityFilter !== 'all' && task.priority !== priorityFilter) return false;
    if (assigneeFilter === 'unassigned' && task.assigneeMemberId) return false;
    if (assigneeFilter === 'me' && task.assigneeMemberId !== session.member.id) return false;
    if (
      assigneeFilter !== 'all' &&
      assigneeFilter !== 'unassigned' &&
      assigneeFilter !== 'me' &&
      task.assigneeMemberId !== assigneeFilter
    ) {
      return false;
    }
    return true;
  });
  const hasTaskFilters =
    statusFilter !== 'all' || priorityFilter !== 'all' || assigneeFilter !== 'all';
  const clearTaskFilters = () => {
    setStatusFilter('all');
    setPriorityFilter('all');
    setAssigneeFilter('all');
  };
  const newTaskButton =
    tasksVisible && canCreateTask ? (
      <Button
        type="button"
        disabled={tasksLoading}
        onClick={() => setCreateTaskOpen(true)}
      >
        <Plus size={16} aria-hidden="true" />
        New task
      </Button>
    ) : null;

  return (
    <>
      <BackLink to="/projects">
        <ArrowLeft size={14} aria-hidden="true" />
        All projects
      </BackLink>

      <PageHeader>
        <div>
          <ProjectMeta>
            <KeyChip>{project.key}</KeyChip>
            <Badge $tone={project.status === 'active' ? 'success' : 'neutral'}>
              {PROJECT_STATUS_LABELS[project.status]}
            </Badge>
          </ProjectMeta>
          <PageTitle>{project.name}</PageTitle>
          <PageSubtitle>
            {project.description || 'No description yet. Edit the project to add one.'}
          </PageSubtitle>
        </div>
        <HeaderActions>
          {newTaskButton}
          {canUpdateProject ? (
            <>
              <Button
                type="button"
                $variant="secondary"
                onClick={() => setEditProjectOpen(true)}
              >
                <Pencil size={14} aria-hidden="true" />
                Edit
              </Button>
              <Button
                type="button"
                $variant="secondary"
                disabled={projectBusy}
                onClick={() => void handleToggleArchive()}
              >
                {project.status === 'active' ? 'Archive' : 'Restore'}
              </Button>
            </>
          ) : null}
          {canDeleteProject ? (
            <Button
              type="button"
              $variant="danger"
              disabled={projectBusy}
              onClick={() => setDeleteProjectOpen(true)}
            >
              <Trash2 size={14} aria-hidden="true" />
              Delete
            </Button>
          ) : null}
        </HeaderActions>
      </PageHeader>

      {notice ? (
        <Notice role={notice.error ? 'alert' : 'status'} $error={notice.error}>
          {notice.text}
        </Notice>
      ) : null}

      {!tasksEnabled ? (
        <Panel>
          <TaskDisabledTitle>Tasks are turned off</TaskDisabledTitle>
          <TaskDisabledText>
            This workspace has the tasks module disabled. The project details are still available,
            and an admin can turn tasks back on later.
          </TaskDisabledText>
        </Panel>
      ) : !canReadTasks ? (
        <Panel>
          <TaskDisabledTitle>You don&rsquo;t have access to tasks</TaskDisabledTitle>
          <TaskDisabledText>
            Your role doesn&rsquo;t include permission to view tasks in this project. Ask a
            workspace admin if you need access.
          </TaskDisabledText>
        </Panel>
      ) : (
        <>
          <TasksToolbar>
            <ViewToggle role="group" aria-label="Task view">
              <ViewButton
                type="button"
                $active={view === 'board'}
                aria-pressed={view === 'board'}
                onClick={() => setView('board')}
              >
                <LayoutGrid size={14} aria-hidden="true" />
                Board
              </ViewButton>
              <ViewButton
                type="button"
                $active={view === 'list'}
                aria-pressed={view === 'list'}
                onClick={() => setView('list')}
              >
                <List size={14} aria-hidden="true" />
                List
              </ViewButton>
            </ViewToggle>
            <TaskSummary>
              {tasksLoading
                ? 'Loading tasks…'
                : hasTaskFilters
                  ? `${filteredTasks.length} of ${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}`
                  : `${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'} · ${doneCount} done`}
            </TaskSummary>
          </TasksToolbar>

          <FilterBar role="group" aria-label="Filter tasks">
            <FilterLabel>
              Status
              <FilterSelect
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as 'all' | TaskStatus)
                }
              >
                <option value="all">All statuses</option>
                {TASK_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {TASK_STATUS_LABELS[status]}
                  </option>
                ))}
              </FilterSelect>
            </FilterLabel>
            <FilterLabel>
              Priority
              <FilterSelect
                aria-label="Filter by priority"
                value={priorityFilter}
                onChange={(event) =>
                  setPriorityFilter(event.target.value as 'all' | TaskPriority)
                }
              >
                <option value="all">All priorities</option>
                {TASK_PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {TASK_PRIORITY_LABELS[priority]}
                  </option>
                ))}
              </FilterSelect>
            </FilterLabel>
            <FilterLabel>
              Assignee
              <FilterSelect
                aria-label="Filter by assignee"
                value={assigneeFilter}
                onChange={(event) => setAssigneeFilter(event.target.value)}
              >
                <option value="all">Anyone</option>
                <option value="unassigned">Unassigned</option>
                <option value="me">Me ({session.user.name})</option>
                {assigneeIds.map((memberId) => (
                  <option key={memberId} value={memberId}>
                    {shortMemberLabel(memberId)}
                  </option>
                ))}
              </FilterSelect>
            </FilterLabel>
            {hasTaskFilters ? (
              <ClearFilters type="button" onClick={clearTaskFilters}>
                Reset filters
              </ClearFilters>
            ) : null}
          </FilterBar>

          {tasksError ? (
            <ErrorState
              title="Could not load tasks"
              message={tasksError}
              onRetry={() => setTasksRefresh((key) => key + 1)}
            />
          ) : tasksLoading && tasks.length === 0 ? (
            <LoadingPanel aria-busy="true" aria-label="Loading tasks">
              <SkeletonStack>
                <SkeletonBlock $w="30%" $h="22px" />
                <SkeletonBlock $w="100%" $h="82px" />
                <SkeletonBlock $w="100%" $h="82px" />
              </SkeletonStack>
            </LoadingPanel>
          ) : tasks.length === 0 ? (
            <EmptyState
              title="No tasks yet"
              message={
                canCreateTask
                  ? `Create the first task in ${project.key} and move it through the board as work progresses.`
                  : 'Nothing has been added to this project yet.'
              }
              action={
                canCreateTask ? (
                  <Button type="button" onClick={() => setCreateTaskOpen(true)}>
                    <Plus size={16} aria-hidden="true" />
                    New task
                  </Button>
                ) : undefined
              }
            />
          ) : filteredTasks.length === 0 ? (
            <EmptyState
              title="No tasks match those filters"
              message="Try a different status, priority, or assignee, or clear the filters to see every task."
              action={
                <Button type="button" $variant="secondary" onClick={clearTaskFilters}>
                  Clear filters
                </Button>
              }
            />
          ) : view === 'board' ? (
            <BoardGrid aria-label="Task board">
              {TASK_STATUSES.map((status) => {
                const columnTasks = filteredTasks.filter((task) => task.status === status);
                return (
                  <Column key={status} aria-label={TASK_STATUS_LABELS[status]}>
                    <ColumnHead>
                      <ColumnTitle>{TASK_STATUS_LABELS[status]}</ColumnTitle>
                      <ColumnCount>{columnTasks.length}</ColumnCount>
                    </ColumnHead>
                    <ColumnBody>
                      {columnTasks.length === 0 ? (
                        <ColumnEmpty>No tasks here.</ColumnEmpty>
                      ) : (
                        columnTasks.map((task) => {
                          const label = taskKey(project.key, task.number);
                          const selfAssigned = task.assigneeMemberId === session.member.id;
                          return (
                            <TaskCard key={task.id}>
                              <CardTop>
                                <KeyChip>{label}</KeyChip>
                                {canUpdateTask ? (
                                  <TaskMoveMenu
                                    taskLabel={label}
                                    currentStatus={task.status}
                                    disabled={movingId === task.id}
                                    onMove={(nextStatus) => handleMoveTask(task, nextStatus)}
                                  />
                                ) : null}
                              </CardTop>
                              <CardTitleButton
                                type="button"
                                onClick={() => setSelectedTaskId(task.id)}
                              >
                                {task.title}
                              </CardTitleButton>
                              <CardMeta>
                                <PriorityBadge priority={task.priority} />
                                {task.dueDate ? (
                                  <MetaText>
                                    <CalendarDays size={12} aria-hidden="true" />
                                    {formatDate(task.dueDate)}
                                  </MetaText>
                                ) : null}
                                {task.assigneeMemberId ? (
                                  <MetaText>
                                    <User size={12} aria-hidden="true" />
                                    {selfAssigned
                                      ? 'You'
                                      : shortMemberLabel(task.assigneeMemberId)}
                                  </MetaText>
                                ) : null}
                              </CardMeta>
                              {task.labels.length > 0 ? (
                                <LabelRow>
                                  {task.labels.slice(0, 3).map((labelText, index) => (
                                    <LabelChip key={`${labelText}-${index}`}>{labelText}</LabelChip>
                                  ))}
                                  {task.labels.length > 3 ? (
                                    <LabelChip>+{task.labels.length - 3}</LabelChip>
                                  ) : null}
                                </LabelRow>
                              ) : null}
                            </TaskCard>
                          );
                        })
                      )}
                    </ColumnBody>
                  </Column>
                );
              })}
            </BoardGrid>
          ) : (
            <TableWrap>
              <Table aria-label="Tasks" aria-busy={tasksLoading}>
                <thead>
                  <tr>
                    <Th>Task</Th>
                    <Th>Status</Th>
                    <Th>Priority</Th>
                    <Th>Due</Th>
                    <Th>Assignee</Th>
                    <Th>Labels</Th>
                    <Th style={{ textAlign: 'right' }}>Move</Th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTasks.map((task) => {
                    const label = taskKey(project.key, task.number);
                    const selfAssigned = task.assigneeMemberId === session.member.id;
                    return (
                      <Tr key={task.id}>
                        <Td>
                          <TaskCell>
                            <KeyChip>{label}</KeyChip>
                            <TaskTitleLink
                              type="button"
                              onClick={() => setSelectedTaskId(task.id)}
                            >
                              {task.title}
                            </TaskTitleLink>
                          </TaskCell>
                        </Td>
                        <Td>
                          <TaskStatusBadge status={task.status} />
                        </Td>
                        <Td>
                          <PriorityBadge priority={task.priority} />
                        </Td>
                        <Td>{task.dueDate ? formatDate(task.dueDate) : '—'}</Td>
                        <Td>
                          {task.assigneeMemberId
                            ? selfAssigned
                              ? 'You'
                              : shortMemberLabel(task.assigneeMemberId)
                            : '—'}
                        </Td>
                        <Td>
                          {task.labels.length > 0 ? (
                            <LabelRow>
                              {task.labels.slice(0, 2).map((labelText, index) => (
                                <LabelChip key={`${labelText}-${index}`}>{labelText}</LabelChip>
                              ))}
                              {task.labels.length > 2 ? (
                                <LabelChip>+{task.labels.length - 2}</LabelChip>
                              ) : null}
                            </LabelRow>
                          ) : (
                            '—'
                          )}
                        </Td>
                        <Td>
                          <RightActions>
                            {canUpdateTask ? (
                              <TaskMoveMenu
                                taskLabel={label}
                                currentStatus={task.status}
                                disabled={movingId === task.id}
                                onMove={(nextStatus) => handleMoveTask(task, nextStatus)}
                              />
                            ) : (
                              '—'
                            )}
                          </RightActions>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
            </TableWrap>
          )}
        </>
      )}

      {selectedTask ? (
        <TaskDrawer
          task={selectedTask}
          projectKey={project.key}
          currentMember={{ id: session.member.id, name: session.user.name }}
          canUpdate={canUpdateTask}
          canDelete={canDeleteTask}
          onClose={() => setSelectedTaskId(null)}
          onSave={(input) => handleSaveTask(selectedTask.id, input)}
          onDelete={() => handleDeleteTask(selectedTask)}
        />
      ) : null}

      {createTaskOpen ? (
        <TaskFormModal
          projectId={project.id}
          currentMember={{ id: session.member.id, name: session.user.name }}
          onClose={() => setCreateTaskOpen(false)}
          onSaved={(saved) => {
            setTasks((prev) =>
              [...prev.filter((item) => item.id !== saved.id), saved].sort(
                (a, b) => a.number - b.number,
              ),
            );
            setNotice({ text: `${taskKey(project.key, saved.number)} created.` });
          }}
        />
      ) : null}

      {editProjectOpen ? (
        <ProjectFormModal
          mode="edit"
          project={project}
          onClose={() => setEditProjectOpen(false)}
          onSaved={(saved) => {
            setProject(saved);
            setNotice({ text: `${saved.key} updated.` });
          }}
        />
      ) : null}

      {deleteProjectOpen ? (
        <ConfirmDialog
          title={`Delete ${project.key}?`}
          message={`This permanently deletes “${project.name}” and every task inside it. This can't be undone.`}
          confirmLabel="Delete project"
          pendingLabel="Deleting…"
          onClose={() => setDeleteProjectOpen(false)}
          onConfirm={async () => {
            await apiDelete(`/projects/${project.id}`);
            navigate('/projects');
          }}
        />
      ) : null}
    </>
  );
}
