import styled from 'styled-components';
import { RequireAuth } from './components/guards/RequireAuth';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider } from './context/AuthProvider';
import { BrandingProvider } from './context/BrandingProvider';
import { getBaseDomain, resolveHostMode } from './lib/host';
import { RootPortal } from './pages/root/RootPortal';

const Center = styled.main`
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
`;

const Card = styled.section`
  width: 100%;
  max-width: 440px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 32px;
`;

const Title = styled.h1`
  margin: 0 0 8px;
  font-size: 20px;
  font-weight: 600;
`;

const Text = styled.p`
  margin: 0 0 18px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--text-muted);
`;

const Link = styled.a`
  display: inline-flex;
  align-items: center;
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  color: var(--text);
  font-size: 13px;
  text-decoration: none;

  &:hover {
    background: var(--surface-muted);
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
        <Title>Invalid workspace address</Title>
        <Text>
          Open TenantOS on <code>{getBaseDomain()}</code> or a single-level workspace subdomain.
        </Text>
        <Link href={rootUrl}>Go to TenantOS</Link>
      </Card>
    </Center>
  );
}
