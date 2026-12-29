import { useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { Monogram } from '../../components/ui/Monogram';
import { RouteMark } from '../../components/ui/RouteMark';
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
  background: var(--bg);
`;

const TopBar = styled.header`
  width: 100%;
  max-width: 1160px;
  height: 72px;
  margin: 0 auto;
  padding: 0 32px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;

  @media (max-width: 640px) {
    height: 62px;
    padding: 0 20px;
  }
`;

const RootLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--text);
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
  text-decoration: none;
  border-radius: 8px;
  transition: opacity 140ms ease-out;

  &:hover {
    opacity: 0.72;
  }

  span {
    color: var(--text-muted);
    font-weight: 500;
  }
`;

const Main = styled.main`
  flex: 1;
  width: 100%;
  max-width: 1160px;
  margin: 0 auto;
  padding: 20px 32px 56px;
  display: grid;
  place-items: center;

  @media (max-width: 900px) {
    padding: 12px 20px 40px;
  }
`;

const Frame = styled.section`
  width: 100%;
  max-width: 1040px;
  display: grid;
  grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.96fr);
  border: 1px solid var(--border);
  border-radius: 24px;
  overflow: hidden;
  background: var(--surface);
  box-shadow: var(--shadow-md);

  @media (max-width: 880px) {
    grid-template-columns: 1fr;
    max-width: 520px;
  }
`;

const BrandPanel = styled.div`
  position: relative;
  overflow: hidden;
  min-height: 560px;
  padding: 38px 38px 34px;
  display: flex;
  flex-direction: column;
  background: var(--lp-block-bg);
  color: var(--lp-block-ink);

  @media (max-width: 880px) {
    min-height: 0;
    padding: 26px 24px 24px;
  }
`;

const Watermark = styled.span`
  position: absolute;
  right: -14px;
  bottom: -64px;
  color: currentColor;
  font-family: var(--font-display);
  font-style: italic;
  font-size: 300px;
  font-weight: 600;
  line-height: 1;
  opacity: 0.09;
  pointer-events: none;
  user-select: none;

  @media (max-width: 880px) {
    right: -6px;
    bottom: -38px;
    font-size: 190px;
  }
`;

const PanelTop = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
`;

const PanelChip = styled.span`
  padding: 5px 10px;
  border: 1px solid var(--lp-block-line);
  border-radius: 999px;
  color: var(--lp-block-muted);
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.4;
  white-space: nowrap;
`;

const PanelBody = styled.div`
  position: relative;
  z-index: 1;
  margin: auto 0;
  padding: 34px 0 28px;

  @media (max-width: 880px) {
    padding: 26px 0 22px;
  }
`;

const Kicker = styled.p`
  margin: 0 0 12px;
  color: var(--lp-block-muted);
  font-family: var(--font-mono);
  font-size: 11px;
  line-height: 1.5;
  overflow-wrap: anywhere;
`;

const WorkspaceName = styled.h1`
  margin: 0;
  color: var(--lp-block-ink);
  font-family: var(--font-display);
  font-size: clamp(40px, 4.6vw, 58px);
  line-height: 0.98;
  font-weight: 500;
  letter-spacing: -0.028em;
  text-wrap: balance;
  overflow-wrap: anywhere;

  @media (max-width: 880px) {
    font-size: clamp(34px, 8vw, 46px);
  }
`;

const Tagline = styled.p`
  margin: 16px 0 0;
  max-width: 32ch;
  color: var(--lp-block-muted);
  font-size: 15px;
  line-height: 1.55;
  text-wrap: pretty;
`;

const PanelFoot = styled.div`
  position: relative;
  z-index: 1;
  padding-top: 18px;
  border-top: 1px solid var(--lp-block-line);
`;

const PanelQuote = styled.p`
  margin: 0;
  color: var(--lp-block-ink);
  font-family: var(--font-display);
  font-size: 19px;
  line-height: 1.2;
  letter-spacing: -0.01em;

  em {
    font-style: italic;
    color: var(--lp-block-muted);
  }
`;

const PanelMeta = styled.p`
  margin: 6px 0 0;
  color: var(--lp-block-muted);
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.5;
`;

const FormPanel = styled.div`
  padding: 44px 42px 38px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: var(--surface);

  @media (max-width: 880px) {
    padding: 28px 24px 26px;
  }
`;

const FormHead = styled.div`
  margin-bottom: 24px;
`;

const FormTitle = styled.h2`
  margin: 0;
  color: var(--text);
  font-family: var(--font-display);
  font-size: clamp(26px, 2.7vw, 34px);
  line-height: 1.05;
  font-weight: 500;
  letter-spacing: -0.022em;
  text-wrap: balance;
`;

const FormLead = styled.p`
  margin: 9px 0 0;
  max-width: 38ch;
  color: var(--text-muted);
  font-size: 13.5px;
  line-height: 1.55;
`;

const Form = styled.form`
  display: grid;
  gap: 16px;
`;

const Field = styled.div`
  display: grid;
  gap: 6px;
`;

const Label = styled.label`
  color: var(--text);
  font-size: 12.5px;
  font-weight: 600;
`;

const Input = styled.input`
  width: 100%;
  height: 44px;
  padding: 0 13px;
  border-radius: var(--brand-radius);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 14px;
  transition: border-color 140ms ease-out;

  &::placeholder {
    color: var(--text-subtle);
  }

  &:hover:not(:disabled):not(:focus) {
    border-color: var(--text-subtle);
  }

  &:focus {
    outline: 2px solid var(--brand-primary);
    outline-offset: 1px;
    border-color: transparent;
  }

  &:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
`;

const SubmitBtn = styled.button`
  height: 46px;
  margin-top: 4px;
  border-radius: 999px;
  border: none;
  background: var(--brand-primary);
  color: var(--brand-on-primary);
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.005em;
  cursor: pointer;
  transition: background-color 140ms ease-out, transform 120ms ease-out, opacity 140ms ease-out;

  &:hover:not(:disabled) {
    background: var(--brand-primary-hover);
  }

  &:active:not(:disabled) {
    background: var(--brand-primary-active);
    transform: scale(0.985);
  }

  &:disabled {
    opacity: 0.7;
    cursor: not-allowed;
  }
`;

const ErrorBanner = styled.div`
  margin-top: 16px;
  padding: 11px 13px;
  border-radius: 10px;
  border: 1px solid var(--danger);
  background: var(--danger-bg);
  color: var(--danger);
  font-size: 13px;
  line-height: 1.45;
`;

const FormFoot = styled.div`
  margin-top: 22px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
`;

const SlugFooter = styled.span`
  color: var(--text-subtle);
  font-family: var(--font-mono);
  font-size: 10.5px;
  line-height: 1.4;
  overflow-wrap: anywhere;
`;

const FootLink = styled.a`
  color: var(--text-muted);
  font-size: 11.5px;
  font-weight: 500;
  text-decoration: none;
  border-bottom: 1px solid var(--border-strong);
  padding-bottom: 1px;
  transition: color 140ms ease-out, border-color 140ms ease-out;

  &:hover {
    color: var(--text);
    border-color: var(--text);
  }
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
  const initial = (tenant.name.trim().charAt(0) || 'W').toUpperCase();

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
        <RootLink href={rootUrl}>
          <RouteMark size={18} />
          <span>TenantOS</span>
        </RootLink>
        <ThemeToggle />
      </TopBar>

      <Main>
        <Frame>
          <BrandPanel>
            <Watermark aria-hidden="true">{initial}</Watermark>
            <PanelTop>
              <Monogram name={tenant.name} logoUrl={tenant.branding.logoUrl} size={44} />
              <PanelChip>Workspace sign-in</PanelChip>
            </PanelTop>

            <PanelBody>
              <Kicker>
                {tenant.slug}.{getBaseDomain()}
              </Kicker>
              <WorkspaceName>{tenant.name}</WorkspaceName>
              {tenant.branding.tagline ? <Tagline>{tenant.branding.tagline}</Tagline> : null}
            </PanelBody>

            <PanelFoot>
              <PanelQuote>
                One host. <em>One team.</em>
              </PanelQuote>
              <PanelMeta>Private database · role-based access · your brand colors</PanelMeta>
            </PanelFoot>
          </BrandPanel>

          <FormPanel>
            <FormHead>
              <FormTitle>Sign in to your workspace</FormTitle>
              <FormLead>
                Use the work email and password for this workspace to pick up where you left off.
              </FormLead>
            </FormHead>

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

            <FormFoot>
              <SlugFooter>
                {tenant.slug}.{getBaseDomain()}
              </SlugFooter>
              <FootLink href={rootUrl}>TenantOS home</FootLink>
            </FormFoot>
          </FormPanel>
        </Frame>
      </Main>
    </Page>
  );
}
