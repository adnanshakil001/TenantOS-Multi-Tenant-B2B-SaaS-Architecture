import { useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { Monogram } from '../../components/ui/Monogram';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { useBranding } from '../../context/BrandingProvider';
import { getBaseDomain } from '../../lib/host';

const Page = styled.div`
  min-height: 100vh;
  display: flex;
  flex-direction: column;
`;

const TopBar = styled.header`
  height: 56px;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const RootLink = styled.a`
  font-size: 13px;
  color: var(--text-muted);
  text-decoration: none;

  &:hover {
    color: var(--text);
  }
`;

const Main = styled.main`
  flex: 1;
  display: grid;
  place-items: center;
  padding: 24px;
`;

const Card = styled.section`
  width: 100%;
  max-width: 400px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 32px;
`;

const BrandRow = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 18px;
`;

const WorkspaceName = styled.h1`
  margin: 0;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.02em;
`;

const Tagline = styled.p`
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--text-muted);
`;

const Form = styled.form`
  display: grid;
  gap: 14px;
`;

const Field = styled.div`
  display: grid;
  gap: 5px;
`;

const Label = styled.label`
  font-size: 13px;
  font-weight: 500;
`;

const Input = styled.input`
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: var(--brand-radius);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 14px;
`;

const SubmitBtn = styled.button`
  height: 40px;
  margin-top: 4px;
  border-radius: var(--brand-radius);
  border: none;
  background: var(--brand-primary);
  color: var(--brand-on-primary);
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease-out;

  &:hover {
    background: var(--brand-primary-hover);
  }

  &:active {
    background: var(--brand-primary-active);
  }
`;

const Notice = styled.div`
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  color: var(--text-muted);
  font-size: 12px;
  line-height: 1.45;
`;

const SlugFooter = styled.div`
  margin-top: 18px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-subtle);
  text-align: center;
`;

export function LoginShell() {
  const { tenant } = useBranding();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState(false);

  const portSuffix = window.location.port ? `:${window.location.port}` : '';
  const rootUrl = `${window.location.protocol}//${getBaseDomain()}${portSuffix}`;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setNotice(true);
  };

  return (
    <Page>
      <TopBar>
        <RootLink href={rootUrl}>← TenantOS</RootLink>
        <ThemeToggle />
      </TopBar>

      <Main>
        <Card>
          <BrandRow>
            <Monogram name={tenant.name} logoUrl={tenant.branding.logoUrl} size={42} />
            <div>
              <WorkspaceName>{tenant.name}</WorkspaceName>
              {tenant.branding.tagline ? <Tagline>{tenant.branding.tagline}</Tagline> : null}
            </div>
          </BrandRow>

          <Form onSubmit={handleSubmit}>
            <Field>
              <Label htmlFor="login-email">Work email</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@company.test"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </Field>

            <Field>
              <Label htmlFor="login-password">Password</Label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </Field>

            <SubmitBtn type="submit">Sign in</SubmitBtn>
          </Form>

          {notice ? (
            <Notice role="status">
              Branding and tenant resolution are live for <strong>{tenant.slug}</strong>. Session
              authentication connects in <strong>P2b/P2c</strong>.
            </Notice>
          ) : null}

          <SlugFooter>
            {tenant.slug}.{getBaseDomain()}
          </SlugFooter>
        </Card>
      </Main>
    </Page>
  );
}
