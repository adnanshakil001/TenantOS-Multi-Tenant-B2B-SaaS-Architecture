import styled from 'styled-components';

const Shell = styled.main`
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
`;

const Card = styled.section`
  width: 100%;
  max-width: 520px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 32px;
`;

const Title = styled.h1`
  margin: 0 0 8px;
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.02em;
`;

const Body = styled.p`
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
  color: var(--text-muted);
`;

const HostBadge = styled.code`
  display: inline-block;
  margin-top: 16px;
  padding: 4px 10px;
  border-radius: 6px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text);
`;

export function App() {
  const host = typeof window !== 'undefined' ? window.location.host : 'lvh.me';

  return (
    <Shell>
      <Card>
        <Title>TenantOS</Title>
        <Body>
          P0 scaffold is running. Wildcard subdomain resolution, isolated tenant databases, and
          white-label theming land in P1.
        </Body>
        <HostBadge>{host}</HostBadge>
      </Card>
    </Shell>
  );
}
