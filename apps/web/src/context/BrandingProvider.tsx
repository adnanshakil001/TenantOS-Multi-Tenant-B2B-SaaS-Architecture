import type { PublicTenantConfig, TenantBranding } from '@tenantos/shared';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import styled, { keyframes } from 'styled-components';
import { darkenHex, normalizeHex, pickOnColor } from '../lib/color';
import { getApiBase } from '../lib/host';

interface BrandingContextValue {
  tenant: PublicTenantConfig;
  applyBranding: (next: PublicTenantConfig) => void;
}

const BrandingContext = createContext<BrandingContextValue | null>(null);

function buildSvgFavicon(name: string, colorHex: string): string {
  const initial = (name.trim()[0] ?? 'T').toUpperCase();
  const safeColor = normalizeHex(colorHex);
  const fg = pickOnColor(safeColor);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${safeColor}"/><text x="16" y="22" font-family="system-ui,sans-serif" font-size="18" font-weight="700" text-anchor="middle" fill="${fg}">${initial}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function applyBrandCssVars(name: string, branding: TenantBranding): void {
  const root = document.documentElement.style;
  const primary = normalizeHex(branding.primaryColor);
  const accent = normalizeHex(branding.accentColor, '#A78B71');
  const secondary = normalizeHex(branding.secondaryColor, '#2B2119');
  const radius = Math.max(0, Math.min(24, Math.round(branding.borderRadius)));

  root.setProperty('--brand-primary', primary);
  root.setProperty('--brand-primary-hover', darkenHex(primary, 0.08));
  root.setProperty('--brand-primary-active', darkenHex(primary, 0.14));
  root.setProperty('--brand-on-primary', pickOnColor(primary));
  root.setProperty('--brand-accent', accent);
  root.setProperty('--brand-on-accent', pickOnColor(accent));
  root.setProperty('--brand-secondary', secondary);
  root.setProperty('--brand-on-secondary', pickOnColor(secondary));
  root.setProperty('--brand-radius', `${radius}px`);

  document.title = `${name} — TenantOS`;

  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.href = buildSvgFavicon(name, primary);
}

const pulse = keyframes`
  0%, 100% { opacity: 0.55; }
  50% { opacity: 1; }
`;

const FullCenter = styled.main`
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background: var(--bg);
`;

const SkeletonCard = styled.div`
  width: 100%;
  max-width: 420px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 24px;
  padding: 36px;
  display: grid;
  gap: 14px;
  box-shadow: var(--shadow-md);
`;

const SkeletonBar = styled.div<{ $w: string; $h?: string }>`
  width: ${(p) => p.$w};
  height: ${(p) => p.$h ?? '14px'};
  border-radius: 8px;
  background: var(--surface-muted);
  animation: ${pulse} 1.4s ease-in-out infinite;
`;

const ErrorCard = styled.section`
  width: 100%;
  max-width: 460px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 24px;
  padding: 36px;
  box-shadow: var(--shadow-md);
`;

const ErrorTitle = styled.h1`
  margin: 0 0 10px;
  font-family: var(--font-display);
  font-size: clamp(28px, 3.4vw, 36px);
  line-height: 1.05;
  font-weight: 500;
  letter-spacing: -0.022em;
  color: var(--text);
`;

const ErrorText = styled.p`
  margin: 0 0 22px;
  font-size: 14px;
  line-height: 1.55;
  color: var(--text-muted);
`;

const BackLink = styled.a`
  display: inline-flex;
  align-items: center;
  height: 40px;
  padding: 0 18px;
  border-radius: 999px;
  background: var(--brand-primary);
  color: var(--brand-on-primary);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  transition: background-color 140ms ease-out, transform 140ms ease-out;

  &:hover {
    background: var(--brand-primary-hover);
  }

  &:active {
    background: var(--brand-primary-active);
    transform: scale(0.97);
  }
`;

export function BrandingProvider({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  const [tenant, setTenant] = useState<PublicTenantConfig | null>(null);
  const [errorState, setErrorState] = useState<{ code: string; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    setTenant(null);
    setErrorState(null);

    fetch(`${getApiBase()}/public/tenant-config`, { credentials: 'include' })
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!active) return;

        if (!res.ok) {
          const code = body?.error?.code ?? 'TENANT_NOT_FOUND';
          const message =
            code === 'TENANT_SUSPENDED'
              ? 'This workspace is currently suspended. Contact your administrator.'
              : `No active workspace matches "${slug}". Check the address or create a new workspace.`;
          setErrorState({ code, message });
          return;
        }

        const cfg = body?.data as PublicTenantConfig;
        applyBrandCssVars(cfg.name, cfg.branding);
        setTenant(cfg);
      })
      .catch(() => {
        if (!active) return;
        setErrorState({
          code: 'NETWORK_ERROR',
          message: 'Could not reach the TenantOS API. Make sure the server is running and try again.',
        });
      });

    return () => {
      active = false;
    };
  }, [slug]);

  const applyBranding = (next: PublicTenantConfig) => {
    applyBrandCssVars(next.name, next.branding);
    setTenant(next);
  };

  if (errorState) {
    const portSuffix = window.location.port ? `:${window.location.port}` : '';
    const base = (import.meta.env.VITE_BASE_DOMAIN as string | undefined) ?? 'lvh.me';
    const rootUrl = `${window.location.protocol}//${base}${portSuffix}`;

    return (
      <FullCenter>
        <ErrorCard>
          <ErrorTitle>
            {errorState.code === 'TENANT_SUSPENDED' ? 'Workspace suspended' : 'Workspace not found'}
          </ErrorTitle>
          <ErrorText>{errorState.message}</ErrorText>
          <BackLink href={rootUrl}>Go to TenantOS</BackLink>
        </ErrorCard>
      </FullCenter>
    );
  }

  if (!tenant) {
    return (
      <FullCenter aria-busy="true" aria-label="Loading workspace">
        <SkeletonCard>
          <SkeletonBar $w="44px" $h="44px" />
          <SkeletonBar $w="60%" $h="20px" />
          <SkeletonBar $w="90%" />
          <SkeletonBar $w="100%" $h="38px" />
          <SkeletonBar $w="100%" $h="38px" />
        </SkeletonCard>
      </FullCenter>
    );
  }

  return (
    <BrandingContext.Provider value={{ tenant, applyBranding }}>
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding(): BrandingContextValue {
  const ctx = useContext(BrandingContext);
  if (!ctx) throw new Error('useBranding must be used inside BrandingProvider');
  return ctx;
}
