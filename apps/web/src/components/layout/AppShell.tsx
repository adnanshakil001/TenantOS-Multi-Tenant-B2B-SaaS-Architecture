import { LayoutDashboard, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { useAuth } from '../../context/AuthProvider';
import { useBranding } from '../../context/BrandingProvider';
import { getBaseDomain } from '../../lib/host';
import { Monogram } from '../ui/Monogram';
import { RouteMark } from '../ui/RouteMark';
import { ThemeToggle } from '../ui/ThemeToggle';

const Shell = styled.div`
  min-height: 100vh;
  display: grid;
  grid-template-columns: 252px minmax(0, 1fr);
  background: var(--bg);

  @media (max-width: 1023px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const Sidebar = styled.aside<{ $open: boolean }>`
  position: sticky;
  top: 0;
  z-index: 30;
  height: 100vh;
  display: flex;
  flex-direction: column;
  padding: 20px 14px 16px;
  background: var(--sidebar-bg);
  color: var(--sidebar-text);
  overflow-y: auto;

  @media (max-width: 1023px) {
    position: fixed;
    inset: 0 auto 0 0;
    width: 252px;
    transform: translateX(${(p) => (p.$open ? '0' : '-100%')});
    visibility: ${(p) => (p.$open ? 'visible' : 'hidden')};
    transition: transform 180ms cubic-bezier(0.23, 1, 0.32, 1);
  }
`;

const SidebarOverlay = styled.button<{ $open: boolean }>`
  display: none;

  @media (max-width: 1023px) {
    display: ${(p) => (p.$open ? 'block' : 'none')};
    position: fixed;
    inset: 0;
    z-index: 25;
    border: 0;
    padding: 0;
    background: var(--overlay);
    cursor: pointer;
  }
`;

const SidebarBrand = styled.div`
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 4px 8px 18px;
`;

const BrandText = styled.div`
  min-width: 0;
`;

const SidebarClose = styled.button`
  display: none;
  margin-left: auto;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--sidebar-divider);
  border-radius: 10px;
  background: transparent;
  color: var(--sidebar-active-text);
  cursor: pointer;
  transition: background-color 140ms ease-out;

  &:hover {
    background: var(--sidebar-hover);
  }

  @media (max-width: 1023px) {
    display: inline-flex;
  }
`;

const WorkspaceName = styled.div`
  color: var(--sidebar-active-text);
  font-family: var(--font-display);
  font-size: 19px;
  font-weight: 500;
  letter-spacing: -0.015em;
  line-height: 1.15;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const WorkspaceSlug = styled.div`
  margin-top: 3px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--sidebar-text);
  opacity: 0.72;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SidebarDivider = styled.hr`
  margin: 0 8px 16px;
  border: 0;
  border-top: 1px solid var(--sidebar-divider);
`;

const Nav = styled.nav`
  display: grid;
  gap: 4px;
`;

const NavLabel = styled.div`
  padding: 0 12px 7px;
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.04em;
  color: var(--sidebar-text);
  opacity: 0.62;
`;

const NavLink = styled.a`
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 40px;
  padding: 0 12px;
  border-radius: 10px;
  color: var(--sidebar-text);
  font-size: 13.5px;
  font-weight: 500;
  text-decoration: none;
  transition: background-color 140ms ease-out, color 140ms ease-out;

  &:hover {
    background: var(--sidebar-hover);
    color: var(--sidebar-active-text);
  }

  &[aria-current='page'] {
    background: var(--brand-primary);
    color: var(--brand-on-primary);
    font-weight: 600;
  }
`;

const SidebarFooter = styled.div`
  margin-top: auto;
  padding: 16px 10px 2px;
  border-top: 1px solid var(--sidebar-divider);
`;

const SessionState = styled.div`
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  font-weight: 500;
  color: var(--sidebar-active-text);
`;

const StatusDot = styled.span`
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--success);
`;

const DomainText = styled.div`
  margin-top: 5px;
  font-family: var(--font-mono);
  font-size: 10px;
  color: var(--sidebar-text);
  opacity: 0.68;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const SidebarMark = styled.div`
  margin-top: 14px;
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--sidebar-text);
  font-family: var(--font-mono);
  font-size: 9.5px;
  opacity: 0.55;
`;

const MainColumn = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
`;

const Topbar = styled.header`
  position: sticky;
  top: 0;
  z-index: 20;
  height: 64px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 32px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);

  @media (max-width: 640px) {
    height: 58px;
    padding: 0 16px;
  }
`;

const IconButton = styled.button`
  display: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-muted);
  cursor: pointer;
  transition: background-color 140ms ease-out, color 140ms ease-out, transform 140ms ease-out;

  &:hover {
    background: var(--surface-muted);
    color: var(--text);
  }

  &:active {
    transform: scale(0.95);
  }

  @media (max-width: 1023px) {
    display: inline-flex;
  }
`;

const TopbarTitle = styled.div`
  font-size: 13px;
  font-weight: 600;
  letter-spacing: -0.005em;
  color: var(--text);
`;

const Spacer = styled.div`
  flex: 1;
`;

const TopbarActions = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const UserMenuWrap = styled.div`
  position: relative;
`;

const UserName = styled.span`
  @media (max-width: 640px) {
    display: none;
  }
`;

const UserButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 38px;
  padding: 0 12px 0 5px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease-out, border-color 140ms ease-out,
    transform 140ms ease-out;

  &:hover {
    background: var(--surface-muted);
    border-color: var(--border-strong);
  }

  &:active {
    transform: scale(0.97);
  }

  @media (max-width: 640px) {
    padding-right: 5px;
  }
`;

const Avatar = styled.span`
  width: 28px;
  height: 28px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--brand-secondary);
  color: var(--brand-on-secondary);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: -0.01em;
`;

const UserMenu = styled.div`
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  z-index: 40;
  width: 260px;
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 16px;
  background: var(--surface);
  box-shadow: var(--shadow-md);
`;

const MenuHeader = styled.div`
  padding: 6px 8px 10px;
`;

const MenuName = styled.div`
  font-family: var(--font-display);
  font-size: 18px;
  font-weight: 500;
  letter-spacing: -0.01em;
  color: var(--text);
`;

const MenuEmail = styled.div`
  margin-top: 2px;
  font-size: 12px;
  color: var(--text-muted);
  overflow-wrap: anywhere;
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

const MenuDivider = styled.hr`
  margin: 2px 0 6px;
  border: 0;
  border-top: 1px solid var(--border);
`;

const SignOutButton = styled.button`
  width: 100%;
  height: 36px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 9px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease-out, color 140ms ease-out;

  &:hover:not(:disabled) {
    background: var(--surface-muted);
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
`;

const Content = styled.main`
  width: 100%;
  max-width: 1220px;
  margin: 0 auto;
  padding: 38px 40px 56px;

  @media (max-width: 900px) {
    padding: 30px 24px 44px;
  }

  @media (max-width: 640px) {
    padding: 24px 18px 40px;
  }
`;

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
  border: 1px solid
    ${(p) => (p.$tone === 'paper' ? 'var(--border)' : 'transparent')};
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

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'U';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
}

function getFirstName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first || 'there';
}

export function AppShell() {
  const { session, logout } = useAuth();
  const { tenant: publicTenant } = useBranding();
  const [navOpen, setNavOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement>(null);
  const userButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointer = (event: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        userButtonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!navOpen) return;

    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNavOpen(false);
    };

    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [navOpen]);

  if (!session) return null;

  const handleLogout = async () => {
    if (signingOut) return;
    setMenuOpen(false);
    setSigningOut(true);
    await logout();
  };

  const flags = [
    { key: 'tasks', label: 'Tasks', description: 'Projects and task tracking', enabled: session.featureFlags.tasks },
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
  const tenantAddress = `${session.tenant.slug}.${getBaseDomain()}`;
  const roleNames = session.roles.map((role) => role.name).join(', ');

  return (
    <Shell>
      <Sidebar $open={navOpen} aria-label="Workspace navigation">
        <SidebarBrand>
          <Monogram
            name={publicTenant.name}
            logoUrl={publicTenant.branding.logoUrl}
            size={36}
          />
          <BrandText>
            <WorkspaceName>{session.tenant.name}</WorkspaceName>
            <WorkspaceSlug>{session.tenant.slug}</WorkspaceSlug>
          </BrandText>
          <SidebarClose
            type="button"
            aria-label="Close navigation"
            onClick={() => setNavOpen(false)}
          >
            <X size={16} aria-hidden="true" />
          </SidebarClose>
        </SidebarBrand>

        <SidebarDivider />

        <Nav aria-label="Primary">
          <NavLabel>Workspace</NavLabel>
          <NavLink href="/" aria-current="page" onClick={() => setNavOpen(false)}>
            <LayoutDashboard size={16} aria-hidden="true" />
            Overview
          </NavLink>
        </Nav>

        <SidebarFooter>
          <SessionState>
            <StatusDot aria-hidden="true" />
            Session active
          </SessionState>
          <DomainText>{tenantAddress}</DomainText>
          <SidebarMark>
            <RouteMark size={13} />
            <span>Powered by TenantOS</span>
          </SidebarMark>
        </SidebarFooter>
      </Sidebar>

      <SidebarOverlay
        type="button"
        $open={navOpen}
        aria-label="Close navigation"
        onClick={() => setNavOpen(false)}
      />

      <MainColumn>
        <Topbar>
          <IconButton
            type="button"
            aria-label={navOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={navOpen}
            onClick={() => setNavOpen((open) => !open)}
          >
            {navOpen ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </IconButton>
          <TopbarTitle>Overview</TopbarTitle>
          <Spacer />
          <TopbarActions>
            <ThemeToggle />
            <UserMenuWrap ref={menuWrapRef}>
              <UserButton
                ref={userButtonRef}
                type="button"
                aria-label={session.user.name}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls="user-menu"
                onClick={() => setMenuOpen((open) => !open)}
              >
                <Avatar aria-hidden="true">{getInitials(session.user.name)}</Avatar>
                <UserName>{session.user.name}</UserName>
              </UserButton>

              {menuOpen ? (
                <UserMenu id="user-menu" role="menu" aria-label="Account">
                  <MenuHeader>
                    <MenuName>{session.user.name}</MenuName>
                    <MenuEmail>{session.user.email}</MenuEmail>
                    <MenuRoles>
                      {session.roles.map((role) => (
                        <RoleBadge key={role.id}>{role.name}</RoleBadge>
                      ))}
                    </MenuRoles>
                  </MenuHeader>
                  <MenuDivider />
                  <SignOutButton
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={() => void handleLogout()}
                  >
                    <LogOut size={15} aria-hidden="true" />
                    {signingOut ? 'Signing out…' : 'Sign out'}
                  </SignOutButton>
                </UserMenu>
              ) : null}
            </UserMenuWrap>
          </TopbarActions>
        </Topbar>

        <Content>
          <PageHeading>
            <Title>
              Welcome back, <em>{getFirstName(session.user.name)}</em>
            </Title>
            <Subtitle>
              You&rsquo;re signed in to {session.tenant.name} as {roleNames || 'a workspace member'}.
            </Subtitle>
          </PageHeading>

          <SummaryRow aria-label="Workspace summary">
            <Tile $tone="brown">
              <TileWatermark aria-hidden="true">R</TileWatermark>
              <TileLabel>Roles assigned</TileLabel>
              <TileValue>{session.roles.length}</TileValue>
              <TileNote $tone="brown">
                {session.roles.length === 1 ? 'One seat in this workspace' : 'Seats in this workspace'}
              </TileNote>
            </Tile>

            <Tile $tone="sand">
              <TileWatermark aria-hidden="true">P</TileWatermark>
              <TileLabel>Permissions granted</TileLabel>
              <TileValue>{session.permissions.length}</TileValue>
              <TileNote $tone="sand">From your assigned roles</TileNote>
            </Tile>

            <Tile $tone="paper">
              <TileWatermark aria-hidden="true">M</TileWatermark>
              <TileLabel>Modules enabled</TileLabel>
              <TileValue>
                {enabledCount} / {flags.length}
              </TileValue>
              <TileNote $tone="paper">Workspace feature flags</TileNote>
            </Tile>
          </SummaryRow>

          <SectionGrid>
            <Panel>
              <PanelHeading>
                <div>
                  <PanelTitle>Your access</PanelTitle>
                  <PanelSub>Roles and permissions granted in this workspace.</PanelSub>
                </div>
                <PanelIcon aria-hidden="true">
                  <ShieldCheck size={16} />
                </PanelIcon>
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
        </Content>
      </MainColumn>
    </Shell>
  );
}
