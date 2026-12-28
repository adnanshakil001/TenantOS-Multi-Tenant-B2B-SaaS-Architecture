import type { ProvisionTenantResponse, SlugCheckResponse } from '@tenantos/shared';
import { ArrowRight, Check, Copy, Database, Palette, ShieldCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import styled from 'styled-components';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import {
  BRAND_COLOR_PRESETS,
  contrastRatio,
  getContrastLevel,
  normalizeHex,
  pickOnColor,
} from '../../lib/color';
import { getApiBase, getBaseDomain } from '../../lib/host';

const Page = styled.div`
  min-height: 100vh;
  display: flex;
  flex-direction: column;
`;

const Header = styled.header`
  height: 56px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
`;

const BrandMark = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 650;
  font-size: 15px;
  letter-spacing: -0.02em;
`;

const BrandDot = styled.span`
  width: 10px;
  height: 10px;
  border-radius: 3px;
  background: var(--brand-primary);
`;

const Main = styled.main`
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding: 48px 24px 64px;
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
  gap: 48px;
  align-items: start;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
    padding: 32px 20px 48px;
    gap: 32px;
  }
`;

const Headline = styled.h1`
  margin: 0 0 14px;
  font-size: 36px;
  line-height: 1.12;
  font-weight: 700;
  letter-spacing: -0.03em;

  @media (max-width: 600px) {
    font-size: 28px;
  }
`;

const Lead = styled.p`
  margin: 0 0 28px;
  font-size: 16px;
  line-height: 1.55;
  color: var(--text-muted);
  max-width: 48ch;
`;

const PillarList = styled.ul`
  list-style: none;
  margin: 0 0 32px;
  padding: 0;
  display: grid;
  gap: 14px;
`;

const PillarItem = styled.li`
  display: grid;
  grid-template-columns: 32px 1fr;
  gap: 12px;
  align-items: start;
`;

const IconBox = styled.div`
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  display: grid;
  place-items: center;
`;

const PillarTitle = styled.div`
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 2px;
`;

const PillarText = styled.div`
  font-size: 13px;
  line-height: 1.45;
  color: var(--text-muted);
`;

const DemoBox = styled.div`
  padding: 16px;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--surface-muted);
`;

const DemoLabel = styled.div`
  font-size: 12px;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 10px;
`;

const DemoLinks = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const DemoLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  text-decoration: none;
  font-family: var(--font-mono);
  font-size: 12px;
  transition: background-color 140ms ease-out;

  &:hover {
    background: var(--bg);
  }
`;

const Card = styled.section`
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 28px;
`;

const CardTitle = styled.h2`
  margin: 0 0 6px;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.02em;
`;

const CardSub = styled.p`
  margin: 0 0 22px;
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

const LabelRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
`;

const Label = styled.label`
  font-size: 13px;
  font-weight: 500;
  color: var(--text);
`;

const Hint = styled.span<{ $tone?: 'ok' | 'err' | 'muted' }>`
  font-size: 12px;
  font-family: var(--font-mono);
  color: ${(p) =>
    p.$tone === 'ok'
      ? 'var(--success)'
      : p.$tone === 'err'
        ? 'var(--danger)'
        : 'var(--text-muted)'};
`;

const Input = styled.input`
  width: 100%;
  height: 38px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 14px;

  &:focus {
    outline: 2px solid var(--brand-primary);
    outline-offset: 1px;
    border-color: transparent;
  }
`;

const UrlPreview = styled.div`
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--text-muted);
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;

  @media (max-width: 520px) {
    grid-template-columns: 1fr;
  }
`;

const SwatchRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
`;

const Swatch = styled.button<{ $color: string; $active: boolean }>`
  width: 28px;
  height: 28px;
  border-radius: 7px;
  border: ${(p) => (p.$active ? '2px solid var(--text)' : '1px solid var(--border-strong)')};
  background: ${(p) => p.$color};
  cursor: pointer;
  padding: 0;
`;

const ColorInput = styled.input`
  width: 34px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 7px;
  background: transparent;
  cursor: pointer;
`;

const ContrastBadge = styled.span<{ $level: 'AAA' | 'AA' | 'LOW' }>`
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
  background: ${(p) => (p.$level === 'LOW' ? 'var(--warning-bg)' : 'var(--success-bg)')};
  color: ${(p) => (p.$level === 'LOW' ? 'var(--warning)' : 'var(--success)')};
`;

const ErrorBanner = styled.div`
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--danger);
  background: var(--danger-bg);
  color: var(--danger);
  font-size: 13px;
`;

const SubmitBtn = styled.button<{ $bg: string; $fg: string }>`
  margin-top: 4px;
  height: 40px;
  border-radius: 9px;
  border: none;
  background: ${(p) => p.$bg};
  color: ${(p) => p.$fg};
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  cursor: pointer;
  transition: opacity 140ms ease-out;

  &:hover:not(:disabled) {
    opacity: 0.92;
  }

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`;

const SuccessActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px;
`;

const PrimaryLink = styled.a<{ $bg: string; $fg: string }>`
  height: 38px;
  padding: 0 14px;
  border-radius: 8px;
  background: ${(p) => p.$bg};
  color: ${(p) => p.$fg};
  text-decoration: none;
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

const SecondaryBtn = styled.button`
  height: 38px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;

  &:hover {
    background: var(--surface-muted);
  }
`;

export function RootPortal() {
  const baseDomain = getBaseDomain();
  const portSuffix = window.location.port ? `:${window.location.port}` : '';
  const proto = window.location.protocol;

  const [slug, setSlug] = useState('');
  const [slugStatus, setSlugStatus] = useState<SlugCheckResponse | null>(null);
  const [checkingSlug, setCheckingSlug] = useState(false);

  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#4338CA');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [created, setCreated] = useState<ProvisionTenantResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const safeColor = normalizeHex(primaryColor);
  const onPrimary = pickOnColor(safeColor);
  const ratio = contrastRatio(safeColor, onPrimary);
  const level = getContrastLevel(ratio);

  useEffect(() => {
    const clean = slug.trim().toLowerCase();
    if (clean.length < 3) {
      setSlugStatus(null);
      setCheckingSlug(false);
      return;
    }

    // `cancelled` drops out-of-date responses when the slug changes mid-request.
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCheckingSlug(true);
      try {
        const res = await fetch(
          `${getApiBase()}/public/tenants/check-slug?slug=${encodeURIComponent(clean)}`,
        );
        const body = await res.json().catch(() => null);
        if (!cancelled && res.ok && body?.data) {
          setSlugStatus(body.data as SlugCheckResponse);
        }
      } catch {
        if (!cancelled) setSlugStatus(null);
      } finally {
        if (!cancelled) setCheckingSlug(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [slug]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const res = await fetch(`${getApiBase()}/public/tenants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: slug.trim().toLowerCase(),
          name: name.trim(),
          ownerName: ownerName.trim(),
          ownerEmail: ownerEmail.trim().toLowerCase(),
          ownerPassword,
          primaryColor: safeColor,
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        const detail = body?.error?.details?.[0]?.message;
        setErrorMsg(detail ?? body?.error?.message ?? 'Could not create workspace. Try again.');
        return;
      }
      setCreated(body.data as ProvisionTenantResponse);
    } catch {
      setErrorMsg('Could not reach the TenantOS API. Check that the server is running.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async () => {
    if (!created) return;
    await navigator.clipboard?.writeText(created.url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const slugHint = () => {
    if (checkingSlug) return { text: 'checking…', tone: 'muted' as const };
    if (!slugStatus) return null;
    if (slugStatus.available) return { text: 'available', tone: 'ok' as const };
    if (slugStatus.reason === 'reserved') return { text: 'reserved', tone: 'err' as const };
    if (slugStatus.reason === 'taken') return { text: 'taken', tone: 'err' as const };
    return { text: 'invalid', tone: 'err' as const };
  };

  const hint = slugHint();

  return (
    <Page>
      <Header>
        <BrandMark>
          <BrandDot />
          <span>TenantOS</span>
        </BrandMark>
        <ThemeToggle />
      </Header>

      <Main>
        <section>
          <Headline>Isolated workspaces behind wildcard subdomains.</Headline>
          <Lead>
            Each company gets a dedicated MongoDB database, dynamic role permissions, and a branded
            interface from one deployment.
          </Lead>

          <PillarList>
            <PillarItem>
              <IconBox aria-hidden="true">
                <Database size={16} />
              </IconBox>
              <div>
                <PillarTitle>Database-per-tenant isolation</PillarTitle>
                <PillarText>
                  Middleware maps the Host header to a separate MongoDB database per customer.
                </PillarText>
              </div>
            </PillarItem>
            <PillarItem>
              <IconBox aria-hidden="true">
                <ShieldCheck size={16} />
              </IconBox>
              <div>
                <PillarTitle>Granular RBAC per workspace</PillarTitle>
                <PillarText>
                  Define custom roles and toggle resource permissions without redeploying.
                </PillarText>
              </div>
            </PillarItem>
            <PillarItem>
              <IconBox aria-hidden="true">
                <Palette size={16} />
              </IconBox>
              <div>
                <PillarTitle>White-label theming with AA contrast</PillarTitle>
                <PillarText>
                  Subdomains inject CSS variables automatically and pick readable button text.
                </PillarText>
              </div>
            </PillarItem>
          </PillarList>

          <DemoBox>
            <DemoLabel>Seeded local workspaces (after running npm run seed)</DemoLabel>
            <DemoLinks>
              <DemoLink href={`${proto}//northwind.${baseDomain}${portSuffix}`}>
                northwind.{baseDomain}
                <ArrowRight size={12} />
              </DemoLink>
              <DemoLink href={`${proto}//kestrel.${baseDomain}${portSuffix}`}>
                kestrel.{baseDomain}
                <ArrowRight size={12} />
              </DemoLink>
            </DemoLinks>
          </DemoBox>
        </section>

        <Card>
          {created ? (
            <>
              <CardTitle>Workspace ready</CardTitle>
              <CardSub>
                <strong>{created.name}</strong> has been provisioned with an isolated database and
                default roles.
              </CardSub>
              <UrlPreview>{created.url}</UrlPreview>
              <SuccessActions>
                <PrimaryLink href={created.url} $bg={safeColor} $fg={onPrimary}>
                  Open workspace
                  <ArrowRight size={14} />
                </PrimaryLink>
                <SecondaryBtn type="button" onClick={handleCopy}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Copied' : 'Copy link'}</span>
                </SecondaryBtn>
              </SuccessActions>
            </>
          ) : (
            <>
              <CardTitle>Create workspace</CardTitle>
              <CardSub>Provisions an isolated database, Admin/Manager/Viewer roles, and owner.</CardSub>

              <Form onSubmit={handleSubmit}>
                <Field>
                  <LabelRow>
                    <Label htmlFor="ws-slug">Workspace URL</Label>
                    {hint ? <Hint $tone={hint.tone}>{hint.text}</Hint> : null}
                  </LabelRow>
                  <Input
                    id="ws-slug"
                    name="slug"
                    placeholder="acme-labs"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    required
                    minLength={3}
                    maxLength={30}
                  />
                  <UrlPreview>
                    {slug || 'your-company'}.{baseDomain}
                    {portSuffix}
                  </UrlPreview>
                </Field>

                <Field>
                  <Label htmlFor="ws-name">Workspace name</Label>
                  <Input
                    id="ws-name"
                    name="name"
                    placeholder="Acme Labs"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    minLength={2}
                    maxLength={60}
                  />
                </Field>

                <Row>
                  <Field>
                    <Label htmlFor="owner-name">Owner name</Label>
                    <Input
                      id="owner-name"
                      name="ownerName"
                      placeholder="Alex Rivera"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      required
                    />
                  </Field>
                  <Field>
                    <Label htmlFor="owner-email">Work email</Label>
                    <Input
                      id="owner-email"
                      name="ownerEmail"
                      type="email"
                      placeholder="alex@acme.test"
                      value={ownerEmail}
                      onChange={(e) => setOwnerEmail(e.target.value)}
                      required
                    />
                  </Field>
                </Row>

                <Field>
                  <Label htmlFor="owner-password">Password (min 8 chars)</Label>
                  <Input
                    id="owner-password"
                    name="ownerPassword"
                    type="password"
                    placeholder="At least 8 characters"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    required
                    minLength={8}
                    maxLength={72}
                  />
                </Field>

                <Field>
                  <LabelRow>
                    <Label htmlFor="brand-color">Brand color</Label>
                    <ContrastBadge $level={level}>
                      {level} {ratio.toFixed(1)}:1
                    </ContrastBadge>
                  </LabelRow>
                  <SwatchRow>
                    {BRAND_COLOR_PRESETS.map((preset) => (
                      <Swatch
                        key={preset.hex}
                        type="button"
                        $color={preset.hex}
                        $active={safeColor === preset.hex}
                        aria-label={`Use ${preset.name} (${preset.hex})`}
                        title={`${preset.name} ${preset.hex}`}
                        onClick={() => setPrimaryColor(preset.hex)}
                      />
                    ))}
                    <ColorInput
                      id="brand-color"
                      type="color"
                      aria-label="Custom brand color"
                      value={safeColor}
                      onChange={(e) => setPrimaryColor(e.target.value)}
                    />
                  </SwatchRow>
                </Field>

                {errorMsg ? <ErrorBanner role="alert">{errorMsg}</ErrorBanner> : null}

                <SubmitBtn
                  type="submit"
                  $bg={safeColor}
                  $fg={onPrimary}
                  disabled={submitting || slugStatus?.available === false}
                >
                  {submitting ? 'Creating workspace…' : 'Create workspace'}
                </SubmitBtn>
              </Form>
            </>
          )}
        </Card>
      </Main>
    </Page>
  );
}
