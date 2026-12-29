import { RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import styled, { keyframes } from 'styled-components';
import { useAuth } from '../../context/AuthProvider';
import { getBaseDomain } from '../../lib/host';
import { LoginShell } from '../../pages/auth/LoginShell';

const pulse = keyframes`
  0%, 100% { opacity: 0.55; }
  50% { opacity: 1; }
`;

const GatePage = styled.main`
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background: var(--bg);
`;

const GateCard = styled.section`
  width: 100%;
  max-width: 440px;
  padding: 32px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--surface);
  box-shadow: var(--shadow-md);
`;

const SkeletonStack = styled.div`
  display: grid;
  gap: 12px;
`;

const SkeletonBar = styled.div<{ $w: string; $h?: string }>`
  width: ${(p) => p.$w};
  height: ${(p) => p.$h ?? '14px'};
  border-radius: 8px;
  background: var(--surface-muted);
  animation: ${pulse} 1.4s ease-in-out infinite;
`;

const ErrorTitle = styled.h1`
  margin: 0 0 10px;
  font-family: var(--font-display);
  font-size: clamp(26px, 3vw, 34px);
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

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
`;

const RetryButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 40px;
  padding: 0 16px;
  border: none;
  border-radius: 999px;
  background: var(--brand-primary);
  color: var(--brand-on-primary);
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease-out, transform 140ms ease-out;

  &:hover {
    background: var(--brand-primary-hover);
  }

  &:active {
    background: var(--brand-primary-active);
    transform: scale(0.97);
  }
`;

const RootLink = styled.a`
  font-size: 13px;
  font-weight: 500;
  color: var(--text-muted);
  text-decoration: none;

  &:hover {
    color: var(--text);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
`;

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, error, retry } = useAuth();

  if (status === 'loading') {
    return (
      <GatePage aria-busy="true" aria-label="Checking your session">
        <GateCard>
          <SkeletonStack>
            <SkeletonBar $w="42px" $h="42px" />
            <SkeletonBar $w="55%" $h="20px" />
            <SkeletonBar $w="88%" />
            <SkeletonBar $w="72%" />
          </SkeletonStack>
        </GateCard>
      </GatePage>
    );
  }

  if (status === 'error') {
    const portSuffix = window.location.port ? `:${window.location.port}` : '';
    const rootUrl = `${window.location.protocol}//${getBaseDomain()}${portSuffix}`;

    return (
      <GatePage>
        <GateCard role="alert">
          <ErrorTitle>Could not verify your session</ErrorTitle>
          <ErrorText>{error ?? 'The TenantOS API did not respond. Try again in a moment.'}</ErrorText>
          <Actions>
            <RetryButton type="button" onClick={() => void retry()}>
              <RefreshCw size={14} aria-hidden="true" />
              Try again
            </RetryButton>
            <RootLink href={rootUrl}>Back to TenantOS</RootLink>
          </Actions>
        </GateCard>
      </GatePage>
    );
  }

  if (status === 'unauthenticated') {
    return <LoginShell />;
  }

  return <>{children}</>;
}
