import { TASK_STATUSES, type TaskStatus } from '@tenantos/shared';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { TASK_STATUS_LABELS } from '../../lib/domainLabels';

const Wrap = styled.div`
  position: relative;
  flex-shrink: 0;
`;

const Trigger = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  transition: background-color 140ms ease-out, border-color 140ms ease-out, color 140ms ease-out;

  &:hover:not(:disabled) {
    border-color: var(--border);
    background: var(--surface);
    color: var(--text);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const Menu = styled.div`
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 15;
  min-width: 172px;
  padding: 6px;
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  box-shadow: var(--shadow-md);
`;

const MenuLabel = styled.div`
  padding: 6px 8px 5px;
  color: var(--text-subtle);
  font-family: var(--font-mono);
  font-size: 9.5px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

const MenuItem = styled.button<{ $active: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  min-height: 34px;
  padding: 0 8px;
  border: 0;
  border-radius: 8px;
  background: ${(p) => (p.$active ? 'var(--surface-muted)' : 'transparent')};
  color: ${(p) => (p.$active ? 'var(--text)' : 'var(--text-muted)')};
  font-family: inherit;
  font-size: 12.5px;
  font-weight: ${(p) => (p.$active ? 600 : 500)};
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease-out, color 120ms ease-out;

  &:hover:not(:disabled) {
    background: var(--surface-muted);
    color: var(--text);
  }

  &:disabled {
    cursor: default;
  }
`;

export function TaskMoveMenu({
  taskLabel,
  currentStatus,
  onMove,
  disabled = false,
}: {
  taskLabel: string;
  currentStatus: TaskStatus;
  onMove: (status: TaskStatus) => void | Promise<void>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointer = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <Wrap ref={wrapRef}>
      <Trigger
        ref={triggerRef}
        type="button"
        aria-label={`Move ${taskLabel}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Move task"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        <ChevronDown size={15} aria-hidden="true" />
      </Trigger>
      {open ? (
        <Menu role="menu" aria-label={`Move ${taskLabel}`}>
          <MenuLabel>Move to</MenuLabel>
          {TASK_STATUSES.map((status) => {
            const active = status === currentStatus;
            return (
              <MenuItem
                key={status}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                $active={active}
                disabled={disabled || active}
                onClick={() => {
                  setOpen(false);
                  if (!active) void onMove(status);
                }}
              >
                {TASK_STATUS_LABELS[status]}
                {active ? <Check size={14} aria-hidden="true" /> : null}
              </MenuItem>
            );
          })}
        </Menu>
      ) : null}
    </Wrap>
  );
}
