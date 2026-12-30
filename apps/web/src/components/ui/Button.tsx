import styled from 'styled-components';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export const Button = styled.button<{ $variant?: ButtonVariant; $compact?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: ${(p) => (p.$compact ? '32px' : '38px')};
  padding: 0 ${(p) => (p.$compact ? '11px' : '15px')};
  border-radius: 999px;
  border: 1px solid transparent;
  font-family: inherit;
  font-size: ${(p) => (p.$compact ? '12px' : '13px')};
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 140ms ease-out, border-color 140ms ease-out, color 140ms ease-out,
    transform 120ms ease-out, opacity 140ms ease-out;

  &:active:not(:disabled) {
    transform: scale(0.97);
  }

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  ${(p) => {
    switch (p.$variant ?? 'primary') {
      case 'secondary':
        return `
          border-color: var(--border-strong);
          background: var(--surface);
          color: var(--text);

          &:hover:not(:disabled) {
            background: var(--surface-muted);
            border-color: var(--text-subtle);
          }
        `;
      case 'ghost':
        return `
          background: transparent;
          color: var(--text-muted);

          &:hover:not(:disabled) {
            background: var(--surface-muted);
            color: var(--text);
          }
        `;
      case 'danger':
        return `
          border-color: color-mix(in srgb, var(--danger) 42%, transparent);
          background: var(--danger-bg);
          color: var(--danger);

          &:hover:not(:disabled) {
            border-color: var(--danger);
          }
        `;
      default:
        return `
          background: var(--brand-primary);
          color: var(--brand-on-primary);

          &:hover:not(:disabled) {
            background: var(--brand-primary-hover);
          }

          &:active:not(:disabled) {
            background: var(--brand-primary-active);
          }
        `;
    }
  }}
`;

export const ButtonLink = styled.a<{ $variant?: ButtonVariant; $compact?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: ${(p) => (p.$compact ? '32px' : '38px')};
  padding: 0 ${(p) => (p.$compact ? '11px' : '15px')};
  border-radius: 999px;
  border: 1px solid
    ${(p) => ((p.$variant ?? 'primary') === 'secondary' ? 'var(--border-strong)' : 'transparent')};
  background: ${(p) =>
    (p.$variant ?? 'primary') === 'secondary' ? 'var(--surface)' : 'var(--brand-primary)'};
  color: ${(p) =>
    (p.$variant ?? 'primary') === 'secondary' ? 'var(--text)' : 'var(--brand-on-primary)'};
  font-size: ${(p) => (p.$compact ? '12px' : '13px')};
  font-weight: 600;
  line-height: 1;
  white-space: nowrap;
  text-decoration: none;
  transition: background-color 140ms ease-out, border-color 140ms ease-out;

  &:hover {
    background: ${(p) =>
      (p.$variant ?? 'primary') === 'secondary'
        ? 'var(--surface-muted)'
        : 'var(--brand-primary-hover)'};
  }
`;
