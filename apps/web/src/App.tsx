import styled from 'styled-components';
import { RequireAuth } from './components/guards/RequireAuth';
import { AppShell } from './components/layout/AppShell';
import { RouteMark } from './components/ui/RouteMark';
import { AuthProvider } from './context/AuthProvider';
import { BrandingProvider } from './context/BrandingProvider';
import { getBaseDomain, resolveHostMode } from './lib/host';
import { RootPortal } from './pages/root/RootPortal';

const Center = styled.main`
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background: var(--bg);
`;

const Card = styled.section`
  width: 100%;
  max-width: 460px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 22px;
  padding: 32px;
  box-shadow: var(--shadow-md);
`;

const Badge = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 18px;
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 11px;
`;

const Title = styled.h1`
  margin: 0 0 10px;
  font-family: var(--font-display);
  font-size: clamp(28px, 3.4vw, 36px);
  line-height: 1.05;
  font-weight: 500;
  letter-spacing: -0.022em;
  color: var(--text);
`;

const Text = styled.p`
  margin: 0 0 22px;
  font-size: 14px;
  line-height: 1.55;
  color: var(--text-muted);
`;

const Link = styled.a`
  display: inline-flex;
  align-items: center;
  height: 40px;
  padding: 0 16px;
  border-radius: 999px;
  background: var(--brand-primary);
  color: var(--brand-on-primary);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  transition: background-color 140ms ease-out;

  &:hover {
    background: var(--brand-primary-hover);
  }
`;

export function App() {
  const host = typeof window !== 'undefined' ? window.location.host : getBaseDomain();
  const resolved = resolveHostMode(host);

  if (resolved.mode === 'root') {
    return <RootPortal />;
  }

  if (resolved.mode === 'tenant') {
    return (
      <BrandingProvider slug={resolved.slug}>
        <AuthProvider>
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        </AuthProvider>
      </BrandingProvider>
    );
  }

  const portSuffix = typeof window !== 'undefined' && window.location.port ? `:${window.location.port}` : '';
  const protocol = typeof window !== 'undefined' ? window.location.protocol : 'http:';
  const rootUrl = `${protocol}//${getBaseDomain()}${portSuffix}`;

  return (
    <Center>
      <Card>
        <Badge>
          <RouteMark size={15} />
          <span>TenantOS</span>
        </Badge>
        <Title>Invalid workspace address</Title>
        <Text>
          Open TenantOS on <code>{getBaseDomain()}</code> or a single-level workspace subdomain.
        </Text>
        <Link href={rootUrl}>Go to TenantOS</Link>
      </Card>
    </Center>
  );
}
