import { useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { Monogram } from '../../components/ui/Monogram';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { useAuth } from '../../context/AuthProvider';
import { useBranding } from '../../context/BrandingProvider';
import { ApiError } from '../../lib/apiClient';
import { getBaseDomain } from '../../lib/host';

function loginErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Could not sign in. Try again.';
  }

  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return 'Email or password is incorrect.';
    case 'RATE_LIMITED':
      return 'Too many sign-in attempts. Wait a minute and try again.';
    case 'TENANT_SUSPENDED':
      return 'This workspace is currently suspended.';
    case 'TENANT_MISMATCH':
      return 'That session belongs to a different workspace. Sign in again here.';
    case 'VALIDATION_ERROR':
      return error.details?.[0]?.message ?? 'Check your email and password.';
    case 'NETWORK_ERROR':
      return 'Could not reach the TenantOS API. Check your connection and try again.';
    default:
      return error.status >= 500
        ? 'Sign-in is temporarily unavailable. Try again in a moment.'
        : error.message;
  }
}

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

  &:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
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
  transition: background-color 140ms ease-out, transform 140ms ease-out, opacity 140ms ease-out;

  &:hover:not(:disabled) {
    background: var(--brand-primary-hover);
  }

  &:active:not(:disabled) {
    background: var(--brand-primary-active);
    transform: scale(0.97);
  }

  &:disabled {
    opacity: 0.7;
    cursor: not-allowed;
  }
`;

const ErrorBanner = styled.div`
  margin-top: 14px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--danger);
  background: var(--danger-bg);
  color: var(--danger);
  font-size: 13px;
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
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const portSuffix = window.location.port ? `:${window.location.port}` : '';
  const rootUrl = `${window.location.protocol}//${getBaseDomain()}${portSuffix}`;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setErrorMsg(null);
    setSubmitting(true);
    try {
      await login({ email: email.trim().toLowerCase(), password });
    } catch (error) {
      setErrorMsg(loginErrorMessage(error));
      setSubmitting(false);
    }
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
                autoCapitalize="none"
                spellCheck={false}
                maxLength={120}
                placeholder="you@company.test"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                aria-invalid={Boolean(errorMsg)}
                aria-describedby={errorMsg ? 'login-error' : undefined}
                required
              />
            </Field>

            <Field>
              <Label htmlFor="login-password">Password</Label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                maxLength={72}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                aria-invalid={Boolean(errorMsg)}
                aria-describedby={errorMsg ? 'login-error' : undefined}
                required
              />
            </Field>

            <SubmitBtn type="submit" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </SubmitBtn>
          </Form>

          {errorMsg ? (
            <ErrorBanner id="login-error" role="alert">
              {errorMsg}
            </ErrorBanner>
          ) : null}

          <SlugFooter>
            {tenant.slug}.{getBaseDomain()}
          </SlugFooter>
        </Card>
      </Main>
    </Page>
  );
}
