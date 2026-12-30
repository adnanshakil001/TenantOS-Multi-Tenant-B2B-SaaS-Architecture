import { FolderKanban, LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  BrowserRouter,
  NavLink as RouterNavLink,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import styled from 'styled-components';
import { useAuth } from '../../context/AuthProvider';
import { useBranding } from '../../context/BrandingProvider';
import { getBaseDomain } from '../../lib/host';
import { AccessDeniedPage } from '../../pages/app/AccessDeniedPage';
import { NotFoundPage } from '../../pages/app/NotFoundPage';
import { OverviewPage } from '../../pages/app/OverviewPage';
import { ProjectDetailPage } from '../../pages/app/ProjectDetailPage';
import { ProjectsPage } from '../../pages/app/ProjectsPage';
import { RequirePermission } from '../guards/RequirePermission';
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

const NavItem = styled(RouterNavLink)`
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

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'U';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
}

function getTopbarTitle(pathname: string): string {
  if (pathname === '/') return 'Overview';
  if (pathname === '/projects') return 'Projects';
  if (pathname.startsWith('/projects/')) return 'Project';
  if (pathname === '/access-denied') return 'Access denied';
  return 'Workspace';
}

function AppShellLayout() {
  const { session, logout, can } = useAuth();
  const { tenant: publicTenant } = useBranding();
  const location = useLocation();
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

  useEffect(() => {
    setNavOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  if (!session) return null;

  const handleLogout = async () => {
    if (signingOut) return;
    setMenuOpen(false);
    setSigningOut(true);
    await logout();
  };

  const tenantAddress = `${session.tenant.slug}.${getBaseDomain()}`;
  const canReadProjects = can('project:read');
  const topbarTitle = getTopbarTitle(location.pathname);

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
          <NavItem to="/" end onClick={() => setNavOpen(false)}>
            <LayoutDashboard size={16} aria-hidden="true" />
            Overview
          </NavItem>
          {canReadProjects ? (
            <NavItem to="/projects" onClick={() => setNavOpen(false)}>
              <FolderKanban size={16} aria-hidden="true" />
              Projects
            </NavItem>
          ) : null}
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
          <TopbarTitle>{topbarTitle}</TopbarTitle>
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
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route
              path="/projects"
              element={
                <RequirePermission permission="project:read">
                  <ProjectsPage />
                </RequirePermission>
              }
            />
            <Route
              path="/projects/:projectId"
              element={
                <RequirePermission permission="project:read">
                  <ProjectDetailPage />
                </RequirePermission>
              }
            />
            <Route path="/access-denied" element={<AccessDeniedPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Content>
      </MainColumn>
    </Shell>
  );
}

export function AppShell() {
  return (
    <BrowserRouter>
      <AppShellLayout />
    </BrowserRouter>
  );
}
