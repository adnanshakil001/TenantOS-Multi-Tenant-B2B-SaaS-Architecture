import type { ProjectDto, TaskDto } from '@tenantos/shared';
import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../context/AuthProvider';
import { apiListGet } from '../../lib/apiClient';
import { getApiErrorMessage } from '../../lib/apiErrors';

const PageHeading = styled.div`
  margin-bottom: 28px;
`;

const Title = styled.h1`
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(38px, 4.8vw, 58px);
  line-height: 1.02;
  font-weight: 500;
  letter-spacing: -0.028em;
  color: var(--text);
  text-wrap: balance;

  em {
    font-style: italic;
    color: var(--lp-hero-accent);
  }

  @media (max-width: 640px) {
    font-size: clamp(34px, 10vw, 44px);
  }
`;

const Subtitle = styled.p`
  margin: 12px 0 0;
  max-width: 62ch;
  font-size: 14.5px;
  line-height: 1.6;
  color: var(--text-muted);
  text-wrap: pretty;
`;

const SummaryRow = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 18px;

  @media (max-width: 820px) {
    grid-template-columns: 1fr;
    gap: 12px;
  }
`;

type TileTone = 'brown' | 'sand' | 'paper';

const Tile = styled.article<{ $tone: TileTone }>`
  position: relative;
  overflow: hidden;
  min-height: 152px;
  padding: 20px 22px;
  border-radius: 18px;
  border: 1px solid ${(p) => (p.$tone === 'paper' ? 'var(--border)' : 'transparent')};
  display: flex;
  flex-direction: column;
  background: ${(p) =>
    p.$tone === 'brown'
      ? 'var(--lp-poster-brown-bg)'
      : p.$tone === 'sand'
        ? 'var(--lp-poster-sand-bg)'
        : 'var(--lp-poster-paper-bg)'};
  color: ${(p) =>
    p.$tone === 'brown'
      ? 'var(--lp-poster-brown-ink)'
      : p.$tone === 'sand'
        ? 'var(--lp-poster-sand-ink)'
        : 'var(--lp-poster-paper-ink)'};

  @media (max-width: 820px) {
    min-height: 126px;
    padding: 18px 20px;
  }
`;

const TileWatermark = styled.span`
  position: absolute;
  right: 6px;
  bottom: -30px;
  font-family: var(--font-display);
  font-style: italic;
  font-size: 128px;
  font-weight: 600;
  line-height: 1;
  opacity: 0.1;
  pointer-events: none;
  user-select: none;
`;

const TileLabel = styled.span`
  position: relative;
  z-index: 1;
  font-size: 12.5px;
  font-weight: 600;
`;

const TileValue = styled.span`
  position: relative;
  z-index: 1;
  margin-top: 8px;
  font-family: var(--font-display);
  font-size: 44px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: -0.03em;
`;

const TileNote = styled.span<{ $tone: TileTone }>`
  position: relative;
  z-index: 1;
  margin-top: auto;
  padding-top: 10px;
  font-size: 11.5px;
  line-height: 1.4;
  color: ${(p) =>
    p.$tone === 'brown'
      ? 'var(--lp-block-muted)'
      : p.$tone === 'sand'
        ? 'var(--lp-cta-muted)'
        : 'var(--text-muted)'};
`;

const InlineError = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 18px;
  padding: 11px 14px;
  border: 1px solid var(--danger);
  border-radius: 12px;
  background: var(--danger-bg);
  color: var(--danger);
  font-size: 12.5px;
  line-height: 1.45;
`;

const SectionGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.96fr);
  gap: 18px;
  align-items: start;

  @media (max-width: 860px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const Panel = styled.section`
  padding: 26px 26px 24px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);

  @media (max-width: 640px) {
    padding: 22px 20px 20px;
  }
`;

const PanelHeading = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
`;

const PanelTitle = styled.h2`
  margin: 0;
  font-family: var(--font-display);
  font-size: 25px;
  font-weight: 500;
  line-height: 1.1;
  letter-spacing: -0.018em;
  color: var(--text);
`;

const PanelSub = styled.p`
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-muted);
`;

const PanelIcon = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface-muted);
  color: var(--text-muted);
`;

const PanelHeaderActions = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const PanelLink = styled(Link)`
  display: inline-flex;
  align-items: center;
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
  transition: background-color 140ms ease-out;

  &:hover {
    background: var(--surface-muted);
  }
`;

const PermissionDetails = styled.details`
  margin-top: 18px;
  border-top: 1px solid var(--border);
  padding-top: 14px;

  summary {
    width: fit-content;
    cursor: pointer;
    font-size: 12.5px;
    font-weight: 600;
    color: var(--text-muted);
    border-radius: 4px;
  }

  summary:hover {
    color: var(--text);
  }
`;

const PermissionList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 11px;
`;

const PermissionCode = styled.code`
  padding: 4px 7px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--surface-muted);
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.4;
`;

const MenuRoles = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
`;

const RoleBadge = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface-muted);
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 600;
`;

const FlagList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 2px;
`;

const FlagRow = styled.li`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid var(--border);

  &:first-child {
    border-top: 0;
    padding-top: 0;
  }

  &:last-child {
    padding-bottom: 0;
  }
`;

const FlagName = styled.div`
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
`;

const FlagDescription = styled.div`
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-muted);
`;

const FlagStatus = styled.span<{ $enabled: boolean }>`
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 999px;
  background: ${(p) => (p.$enabled ? 'var(--success-bg)' : 'var(--surface-muted)')};
  color: ${(p) => (p.$enabled ? 'var(--success)' : 'var(--text-muted)')};
  font-size: 11px;
  font-weight: 600;
`;

const FlagDot = styled.span<{ $enabled: boolean }>`
  width: 5px;
  height: 5px;
  border-radius: 999px;
  background: ${(p) => (p.$enabled ? 'var(--success)' : 'var(--text-subtle)')};
`;

interface Summary {
  status: 'idle' | 'loading' | 'ready' | 'error';
  activeProjects: number;
  archivedProjects: number;
  totalProjects: number;
  openTasks: number;
  doneTasks: number;
  tasksUnavailable: boolean;
  error: string | null;
}

const EMPTY_SUMMARY: Summary = {
  status: 'idle',
  activeProjects: 0,
  archivedProjects: 0,
  totalProjects: 0,
  openTasks: 0,
  doneTasks: 0,
  tasksUnavailable: false,
  error: null,
};

function getFirstName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first || 'there';
}

export function OverviewPage() {
  const { session, can } = useAuth();
  const canReadProjects = can('project:read');
  const tasksEnabled = Boolean(session?.featureFlags.tasks);
  const canReadTasks = can('task:read');
  const canTrackTasks = tasksEnabled && canReadTasks;
  const [retryKey, setRetryKey] = useState(0);
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);

  useEffect(() => {
    if (!session) return;
    if (!canReadProjects) {
      setSummary({ ...EMPTY_SUMMARY, status: 'ready' });
      return;
    }

    let cancelled = false;
    setSummary((prev) => ({ ...prev, status: 'loading', error: null }));

    const load = async () => {
      try {
        const projects = await apiListGet<ProjectDto>('/projects?limit=100');
        if (cancelled) return;

        const activeProjects = projects.data.filter(
          (project) => project.status === 'active',
        ).length;
        const archivedProjects = projects.data.filter(
          (project) => project.status === 'archived',
        ).length;

        let openTasks = 0;
        let doneTasks = 0;
        let tasksUnavailable = false;

        if (canTrackTasks) {
          const results = await Promise.allSettled(
            projects.data.map((project) =>
              apiListGet<TaskDto>(`/projects/${project.id}/tasks?limit=100`),
            ),
          );
          if (cancelled) return;

          if (results.some((result) => result.status === 'rejected')) {
            tasksUnavailable = true;
          } else {
            for (const result of results) {
              if (result.status !== 'fulfilled') continue;
              for (const task of result.value.data) {
                if (task.status === 'done') doneTasks += 1;
                else openTasks += 1;
              }
            }
          }
        }

        setSummary({
          status: 'ready',
          activeProjects,
          archivedProjects,
          totalProjects: projects.meta.total,
          openTasks,
          doneTasks,
          tasksUnavailable,
          error: null,
        });
      } catch (err) {
        if (cancelled) return;
        setSummary((prev) => ({
          ...prev,
          status: 'error',
          error: getApiErrorMessage(err, 'Could not load the workspace summary. Try again.'),
        }));
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [session, canReadProjects, canTrackTasks, retryKey]);

  if (!session) return null;

  const flags = [
    {
      key: 'tasks',
      label: 'Tasks',
      description: 'Projects and task tracking',
      enabled: session.featureFlags.tasks,
    },
    {
      key: 'auditLog',
      label: 'Audit log',
      description: 'Workspace activity history',
      enabled: session.featureFlags.auditLog,
    },
    {
      key: 'customBranding',
      label: 'Custom branding',
      description: 'Custom logos and brand colors',
      enabled: session.featureFlags.customBranding,
    },
  ];

  const enabledCount = flags.filter((flag) => flag.enabled).length;
  const roleNames = session.roles.map((role) => role.name).join(', ');
  const loadingSummary = summary.status === 'loading' || summary.status === 'idle';
  const projectsReady = canReadProjects && summary.status === 'ready';
  const tasksReady = canTrackTasks && summary.status === 'ready' && !summary.tasksUnavailable;

  const projectsNote = !canReadProjects
    ? 'Project access required'
    : summary.status === 'error'
      ? 'Could not load projects'
      : loadingSummary
        ? 'Loading workspace data…'
        : `${summary.archivedProjects} archived · ${summary.totalProjects} total`;

  const openTasksNote = !tasksEnabled
    ? 'Tasks are turned off'
    : !canReadTasks
      ? 'Task access required'
      : summary.status === 'error' || summary.tasksUnavailable
        ? 'Task counts unavailable'
        : loadingSummary
          ? 'Loading workspace data…'
          : 'To do, in progress, and in review';

  const doneTasksNote = !tasksEnabled
    ? 'Tasks are turned off'
    : !canReadTasks
      ? 'Task access required'
      : summary.status === 'error' || summary.tasksUnavailable
        ? 'Task counts unavailable'
        : loadingSummary
          ? 'Loading workspace data…'
          : 'Marked done across your projects';

  return (
    <>
      <PageHeading>
        <Title>
          Welcome back, <em>{getFirstName(session.user.name)}</em>
        </Title>
        <Subtitle>
          You&rsquo;re signed in to {session.tenant.name} as {roleNames || 'a workspace member'}.
        </Subtitle>
      </PageHeading>

      <SummaryRow aria-label="Workspace summary" aria-busy={loadingSummary}>
        <Tile $tone="brown">
          <TileWatermark aria-hidden="true">P</TileWatermark>
          <TileLabel>Active projects</TileLabel>
          <TileValue>{projectsReady ? summary.activeProjects : '—'}</TileValue>
          <TileNote $tone="brown">{projectsNote}</TileNote>
        </Tile>

        <Tile $tone="sand">
          <TileWatermark aria-hidden="true">T</TileWatermark>
          <TileLabel>Open tasks</TileLabel>
          <TileValue>{tasksReady ? summary.openTasks : '—'}</TileValue>
          <TileNote $tone="sand">{openTasksNote}</TileNote>
        </Tile>

        <Tile $tone="paper">
          <TileWatermark aria-hidden="true">D</TileWatermark>
          <TileLabel>Completed tasks</TileLabel>
          <TileValue>{tasksReady ? summary.doneTasks : '—'}</TileValue>
          <TileNote $tone="paper">{doneTasksNote}</TileNote>
        </Tile>
      </SummaryRow>

      {summary.status === 'error' ? (
        <InlineError role="alert">
          <span>{summary.error}</span>
          <Button
            type="button"
            $variant="secondary"
            $compact
            onClick={() => setRetryKey((key) => key + 1)}
          >
            Try again
          </Button>
        </InlineError>
      ) : null}

      <SectionGrid>
        <Panel>
          <PanelHeading>
            <div>
              <PanelTitle>Your access</PanelTitle>
              <PanelSub>Roles and permissions granted in this workspace.</PanelSub>
            </div>
            <PanelHeaderActions>
              {canReadProjects ? <PanelLink to="/projects">Projects</PanelLink> : null}
              <PanelIcon aria-hidden="true">
                <ShieldCheck size={16} />
              </PanelIcon>
            </PanelHeaderActions>
          </PanelHeading>

          <MenuRoles>
            {session.roles.map((role) => (
              <RoleBadge key={role.id}>{role.name}</RoleBadge>
            ))}
          </MenuRoles>

          <PermissionDetails>
            <summary>View {session.permissions.length} permissions</summary>
            <PermissionList>
              {session.permissions.map((permission) => (
                <PermissionCode key={permission}>{permission}</PermissionCode>
              ))}
            </PermissionList>
          </PermissionDetails>
        </Panel>

        <Panel>
          <PanelHeading>
            <div>
              <PanelTitle>Workspace features</PanelTitle>
              <PanelSub>Modules enabled for {session.tenant.name}.</PanelSub>
            </div>
            <PanelIcon aria-hidden="true">
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                {enabledCount}/{flags.length}
              </span>
            </PanelIcon>
          </PanelHeading>

          <FlagList>
            {flags.map((flag) => (
              <FlagRow key={flag.key}>
                <div>
                  <FlagName>{flag.label}</FlagName>
                  <FlagDescription>{flag.description}</FlagDescription>
                </div>
                <FlagStatus $enabled={flag.enabled}>
                  <FlagDot $enabled={flag.enabled} aria-hidden="true" />
                  {flag.enabled ? 'On' : 'Off'}
                </FlagStatus>
              </FlagRow>
            ))}
          </FlagList>
        </Panel>
      </SectionGrid>
    </>
  );
}
