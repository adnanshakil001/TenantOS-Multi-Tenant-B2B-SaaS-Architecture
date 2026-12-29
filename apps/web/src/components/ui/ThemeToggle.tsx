import { Moon, Sun } from 'lucide-react';
import styled from 'styled-components';
import { useThemeMode } from '../../context/ThemeContext';

const Button = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  border-radius: 999px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text-muted);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease-out, color 140ms ease-out, border-color 140ms ease-out;

  &:hover {
    background: var(--surface-muted);
    color: var(--text);
    border-color: var(--text-subtle);
  }

  @media (max-width: 640px) {
    height: 34px;
    padding: 0 10px;
  }
`;

export function ThemeToggle() {
  const { mode, toggleTheme } = useThemeMode();
  const nextLabel = mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode';

  return (
    <Button type="button" onClick={toggleTheme} aria-label={nextLabel} title={nextLabel}>
      {mode === 'light' ? <Moon size={14} /> : <Sun size={14} />}
      <span>{mode === 'light' ? 'Dark' : 'Light'}</span>
    </Button>
  );
}
