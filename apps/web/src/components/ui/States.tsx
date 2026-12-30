import { AlertCircle, RefreshCw } from 'lucide-react';
import type { ReactNode } from 'react';
import styled, { keyframes } from 'styled-components';
import { Button } from './Button';

const pulse = keyframes`
  0%, 100% { opacity: 0.55; }
  50% { opacity: 1; }
`;

export const PageHeader = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 26px;

  @media (max-width: 720px) {
    align-items: flex-start;
    flex-direction: column;
    gap: 16px;
  }
`;

export const PageKicker = styled.div`
  margin-bottom: 10px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: var(--text-subtle);
`;

export const PageTitle = styled.h1`
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(36px, 4.5vw, 54px);
  line-height: 1.02;
  font-weight: 500;
  letter-spacing: -0.028em;
  color: var(--text);
  text-wrap: balance;

  em {
    font-style: italic;
    color: var(--lp-hero-accent);
  }

  @media (max-width: 640px) {
    font-size: clamp(32px, 9vw, 42px);
  }
`;

export const PageSubtitle = styled.p`
  margin: 10px 0 0;
  max-width: 62ch;
  font-size: 14px;
  line-height: 1.6;
  color: var(--text-muted);
  text-wrap: pretty;
`;

export const HeaderActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9px;
`;

export const Panel = styled.section`
  padding: 24px 24px 22px;
  border: 1px solid var(--border);
  border-radius: 20px;
  background: var(--surface);
  box-shadow: var(--shadow-sm);

  @media (max-width: 640px) {
    padding: 18px 16px 18px;
    border-radius: 16px;
  }
`;

export const SkeletonBlock = styled.div<{ $w?: string; $h?: string }>`
  width: ${(p) => p.$w ?? '100%'};
  height: ${(p) => p.$h ?? '14px'};
  border-radius: 8px;
  background: var(--surface-muted);
  animation: ${pulse} 1.4s ease-in-out infinite;
`;

export const SkeletonStack = styled.div`
  display: grid;
  gap: 11px;
`;

export const LoadingPanel = styled(Panel)`
  min-height: 180px;
`;

export const ErrorPanelWrap = styled(Panel)`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
`;

const ErrorIcon = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 12px;
  background: var(--danger-bg);
  color: var(--danger);
`;

const StateTitle = styled.h2`
  margin: 0;
  font-family: var(--font-display);
  font-size: 24px;
  line-height: 1.1;
  font-weight: 500;
  letter-spacing: -0.018em;
  color: var(--text);
`;

const StateText = styled.p`
  margin: 7px 0 0;
  max-width: 52ch;
  font-size: 13px;
  line-height: 1.55;
  color: var(--text-muted);
`;

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <ErrorPanelWrap role="alert">
      <ErrorIcon aria-hidden="true">
        <AlertCircle size={17} />
      </ErrorIcon>
      <div>
        <StateTitle>{title}</StateTitle>
        <StateText>{message}</StateText>
      </div>
      {onRetry ? (
        <Button type="button" $variant="secondary" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden="true" />
          Try again
        </Button>
      ) : null}
    </ErrorPanelWrap>
  );
}

export function EmptyState({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <Panel>
      <StateTitle>{title}</StateTitle>
      <StateText>{message}</StateText>
      {action ? <div style={{ marginTop: '16px' }}>{action}</div> : null}
    </Panel>
  );
}
