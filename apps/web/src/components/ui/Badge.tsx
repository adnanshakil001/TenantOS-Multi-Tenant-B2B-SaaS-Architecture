import styled from 'styled-components';

export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export const Badge = styled.span<{ $tone?: BadgeTone }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.25;
  white-space: nowrap;
  ${(p) => {
    switch (p.$tone ?? 'neutral') {
      case 'success':
        return 'background: var(--success-bg); color: var(--success);';
      case 'warning':
        return 'background: var(--warning-bg); color: var(--warning);';
      case 'danger':
        return 'background: var(--danger-bg); color: var(--danger);';
      case 'info':
        return 'background: var(--info-bg); color: var(--info);';
      default:
        return 'background: var(--surface-muted); color: var(--text-muted);';
    }
  }}
`;

export const KeyChip = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 3px 7px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--surface-muted);
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1.25;
  letter-spacing: 0.02em;
  white-space: nowrap;
`;
