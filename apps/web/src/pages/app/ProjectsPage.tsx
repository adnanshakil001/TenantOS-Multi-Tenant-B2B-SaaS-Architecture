import {
  PROJECT_STATUSES,
  type ApiListMeta,
  type ProjectDto,
  type ProjectStatus,
} from '@tenantos/shared';
import { FolderOpen, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { ProjectFormModal } from '../../components/projects/ProjectFormModal';
import { KeyChip } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Form';
import {
  EmptyState,
  ErrorState,
  LoadingPanel,
  PageHeader,
  PageKicker,
  PageSubtitle,
  PageTitle,
  Panel,
  SkeletonBlock,
  SkeletonStack,
} from '../../components/ui/States';
import { useAuth } from '../../context/AuthProvider';
import { apiDelete, apiListGet, apiPatch } from '../../lib/apiClient';
import { getApiErrorMessage } from '../../lib/apiErrors';
import { formatDate, PROJECT_STATUS_LABELS } from '../../lib/domainLabels';

const LIMIT = 10;

const Toolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
`;

const SearchField = styled.div`
  position: relative;
  flex: 1 1 240px;
  min-width: 200px;

  svg {
    position: absolute;
    top: 50%;
    left: 12px;
    transform: translateY(-50%);
    color: var(--text-subtle);
    pointer-events: none;
  }

  input {
    padding-left: 36px;
  }
`;

const Filters = styled.div`
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface-muted);
`;

const FilterButton = styled.button<{ $active: boolean }>`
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

const TableWrap = styled.div`
  overflow-x: auto;
  border: 1px solid var(--border);
  border-radius: 18px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);
`;

const Table = styled.table`
  width: 100%;
  min-width: 720px;
  border-collapse: collapse;
`;

const Th = styled.th`
  padding: 12px 16px;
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
  padding: 14px 16px;
  border-top: 1px solid var(--border);
  font-size: 13px;
  line-height: 1.45;
  color: var(--text-muted);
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

const ProjectCell = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 220px;
`;

const ProjectText = styled.div`
  min-width: 0;
`;

const ProjectLink = styled(Link)`
  display: inline-block;
  color: var(--text);
  font-size: 13.5px;
  font-weight: 600;
  line-height: 1.35;
  text-decoration: none;
  overflow-wrap: anywhere;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

const ProjectDescription = styled.div`
  margin-top: 2px;
  max-width: 40ch;
  overflow: hidden;
  color: var(--text-subtle);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StatusBadge = styled.span<{ $status: ProjectStatus }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 999px;
  background: ${(p) =>
    p.$status === 'active' ? 'var(--success-bg)' : 'var(--surface-muted)'};
  color: ${(p) => (p.$status === 'active' ? 'var(--success)' : 'var(--text-muted)')};
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
`;

const RowActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
`;

const OpenLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  background: var(--surface);
  color: var(--text);
  font-size: 12px;
  font-weight: 600;
  text-decoration: none;
  white-space: nowrap;
  transition: background-color 140ms ease-out, border-color 140ms ease-out;

  &:hover {
    background: var(--surface-muted);
    border-color: var(--text-subtle);
  }
`;

const IconAction = styled.button<{ $danger?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: transparent;
  color: ${(p) => (p.$danger ? 'var(--danger)' : 'var(--text-muted)')};
  cursor: pointer;
  transition: background-color 140ms ease-out, border-color 140ms ease-out, color 140ms ease-out;

  &:hover:not(:disabled) {
    background: ${(p) => (p.$danger ? 'var(--danger-bg)' : 'var(--surface-muted)')};
    border-color: ${(p) => (p.$danger ? 'var(--danger)' : 'var(--text-subtle)')};
    color: ${(p) => (p.$danger ? 'var(--danger)' : 'var(--text)')};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const Pagination = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 14px;
`;

const PageInfo = styled.span`
  color: var(--text-muted);
  font-size: 12px;
`;

const PageButtons = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const statusFilters: Array<{ value: 'all' | ProjectStatus; label: string }> = [
  { value: 'all', label: 'All' },
  ...PROJECT_STATUSES.map((status) => ({
    value: status,
    label: PROJECT_STATUS_LABELS[status],
  })),
];

export function ProjectsPage() {
  const { can } = useAuth();
  const canCreate = can('project:create');
  const canUpdate = can('project:update');
  const canDelete = can('project:delete');

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all');
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [meta, setMeta] = useState<ApiListMeta>({ page: 1, limit: LIMIT, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formMode, setFormMode] = useState<'create' | 'edit' | null>(null);
  const [editingProject, setEditingProject] = useState<ProjectDto | null>(null);
  const [deletingProject, setDeletingProject] = useState<ProjectDto | null>(null);
  const requestRef = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);

    const params = new URLSearchParams({ page: String(page), limit: String(LIMIT) });
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (debouncedQuery) params.set('q', debouncedQuery);

    apiListGet<ProjectDto>(`/projects?${params.toString()}`)
      .then((result) => {
        if (requestId !== requestRef.current) return;
        const lastPage = Math.max(1, result.meta.totalPages);
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setProjects(result.data);
        setMeta(result.meta);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (requestId !== requestRef.current) return;
        setError(getApiErrorMessage(err, 'Could not load projects. Try again.'));
        setLoading(false);
      });

    return () => {
      requestRef.current += 1;
    };
  }, [statusFilter, debouncedQuery, page, refreshKey]);

  const refresh = () => setRefreshKey((key) => key + 1);

  const handleToggleArchive = async (project: ProjectDto) => {
    if (busyId) return;
    setBusyId(project.id);
    setNotice(null);
    const nextStatus: ProjectStatus = project.status === 'active' ? 'archived' : 'active';
    try {
      await apiPatch<ProjectDto>(`/projects/${project.id}`, { status: nextStatus });
      setNotice({
        text:
          nextStatus === 'archived'
            ? `${project.key} was archived.`
            : `${project.key} is active again.`,
      });
      refresh();
    } catch (err) {
      setNotice({
        text: getApiErrorMessage(err, 'Could not update the project. Try again.'),
        error: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaved = (saved: ProjectDto) => {
    setNotice({
      text: formMode === 'create' ? `Project ${saved.key} created.` : `${saved.key} updated.`,
    });
    if (formMode === 'create') {
      setQuery('');
      setDebouncedQuery('');
      setStatusFilter('all');
      setPage(1);
    }
    refresh();
  };

  const startCreate = () => {
    setEditingProject(null);
    setFormMode('create');
  };

  const startEdit = (project: ProjectDto) => {
    setEditingProject(project);
    setFormMode('edit');
  };

  const hasFilters = debouncedQuery.length > 0 || statusFilter !== 'all';
  const clearFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setStatusFilter('all');
    setPage(1);
  };

  return (
    <>
      <PageHeader>
        <div>
          <PageKicker>Delivery</PageKicker>
          <PageTitle>
            Projects <em>in motion</em>
          </PageTitle>
          <PageSubtitle>
            Plan the work, track progress, and keep every task moving toward done.
          </PageSubtitle>
        </div>
        {canCreate ? (
          <Button type="button" onClick={startCreate}>
            <Plus size={16} aria-hidden="true" />
            New project
          </Button>
        ) : null}
      </PageHeader>

      <Toolbar>
        <SearchField>
          <Search size={15} aria-hidden="true" />
          <Input
            type="search"
            aria-label="Search projects"
            placeholder="Search by name, key, or description"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </SearchField>
        <Filters role="group" aria-label="Filter projects by status">
          {statusFilters.map((option) => (
            <FilterButton
              key={option.value}
              type="button"
              $active={statusFilter === option.value}
              aria-pressed={statusFilter === option.value}
              onClick={() => {
                setStatusFilter(option.value);
                setPage(1);
              }}
            >
              {option.label}
            </FilterButton>
          ))}
        </Filters>
      </Toolbar>

      {notice ? (
        <Notice role={notice.error ? 'alert' : 'status'} $error={notice.error}>
          {notice.text}
        </Notice>
      ) : null}

      {loading && projects.length === 0 ? (
        <LoadingPanel aria-busy="true" aria-label="Loading projects">
          <SkeletonStack>
            <SkeletonBlock $w="34%" $h="22px" />
            <SkeletonBlock $w="100%" $h="46px" />
            <SkeletonBlock $w="100%" $h="46px" />
            <SkeletonBlock $w="100%" $h="46px" />
          </SkeletonStack>
        </LoadingPanel>
      ) : error ? (
        <ErrorState
          title="Could not load projects"
          message={error}
          onRetry={refresh}
        />
      ) : projects.length === 0 ? (
        <EmptyState
          title={hasFilters ? 'No projects match those filters' : 'No projects yet'}
          message={
            hasFilters
              ? 'Try a different search term or clear the status filter.'
              : canCreate
                ? 'Create your first project to start tracking tasks.'
                : 'Nothing has been set up in this workspace yet.'
          }
          action={
            hasFilters ? (
              <Button type="button" $variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : canCreate ? (
              <Button type="button" onClick={startCreate}>
                <Plus size={16} aria-hidden="true" />
                New project
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <Panel style={{ padding: 0 }}>
            <TableWrap>
              <Table aria-label="Projects" aria-busy={loading}>
                <thead>
                  <tr>
                    <Th>Project</Th>
                    <Th>Status</Th>
                    <Th>Updated</Th>
                    <Th style={{ textAlign: 'right' }}>Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((project) => (
                    <Tr key={project.id}>
                      <Td>
                        <ProjectCell>
                          <KeyChip>{project.key}</KeyChip>
                          <ProjectText>
                            <ProjectLink to={`/projects/${project.id}`}>{project.name}</ProjectLink>
                            {project.description ? (
                              <ProjectDescription>{project.description}</ProjectDescription>
                            ) : null}
                          </ProjectText>
                        </ProjectCell>
                      </Td>
                      <Td>
                        <StatusBadge $status={project.status}>
                          {PROJECT_STATUS_LABELS[project.status]}
                        </StatusBadge>
                      </Td>
                      <Td>{formatDate(project.updatedAt)}</Td>
                      <Td>
                        <RowActions>
                          <OpenLink to={`/projects/${project.id}`}>
                            <FolderOpen size={13} aria-hidden="true" />
                            Open
                          </OpenLink>
                          {canUpdate ? (
                            <>
                              <IconAction
                                type="button"
                                aria-label={`Edit ${project.name}`}
                                title="Edit project"
                                disabled={busyId === project.id}
                                onClick={() => startEdit(project)}
                              >
                                <Pencil size={14} aria-hidden="true" />
                              </IconAction>
                              <Button
                                type="button"
                                $variant="ghost"
                                $compact
                                disabled={busyId === project.id}
                                onClick={() => void handleToggleArchive(project)}
                              >
                                {project.status === 'active' ? 'Archive' : 'Restore'}
                              </Button>
                            </>
                          ) : null}
                          {canDelete ? (
                            <IconAction
                              type="button"
                              $danger
                              aria-label={`Delete ${project.name}`}
                              title="Delete project"
                              disabled={busyId === project.id}
                              onClick={() => setDeletingProject(project)}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                            </IconAction>
                          ) : null}
                        </RowActions>
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableWrap>
          </Panel>

          <Pagination>
            <PageInfo>
              {meta.total === 0
                ? 'No projects'
                : `Showing ${(meta.page - 1) * meta.limit + 1}–${Math.min(
                    meta.page * meta.limit,
                    meta.total,
                  )} of ${meta.total}`}
            </PageInfo>
            <PageButtons>
              <Button
                type="button"
                $variant="secondary"
                $compact
                disabled={meta.page <= 1 || loading}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <PageInfo>
                Page {meta.page} of {Math.max(1, meta.totalPages)}
              </PageInfo>
              <Button
                type="button"
                $variant="secondary"
                $compact
                disabled={meta.page >= meta.totalPages || loading}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </PageButtons>
          </Pagination>
        </>
      )}

      {formMode ? (
        <ProjectFormModal
          mode={formMode}
          project={formMode === 'edit' ? editingProject ?? undefined : undefined}
          onClose={() => {
            setFormMode(null);
            setEditingProject(null);
          }}
          onSaved={handleSaved}
        />
      ) : null}

      {deletingProject ? (
        <ConfirmDialog
          title={`Delete ${deletingProject.key}?`}
          message={`This permanently deletes “${deletingProject.name}” and every task inside it. This can't be undone.`}
          confirmLabel="Delete project"
          pendingLabel="Deleting…"
          onClose={() => setDeletingProject(null)}
          onConfirm={async () => {
            await apiDelete(`/projects/${deletingProject.id}`);
            setNotice({ text: `${deletingProject.key} deleted.` });
            refresh();
          }}
        />
      ) : null}
    </>
  );
}
