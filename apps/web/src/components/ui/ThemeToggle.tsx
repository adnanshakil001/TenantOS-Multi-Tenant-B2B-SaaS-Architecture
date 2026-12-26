import { Moon, Sun } from 'lucide-react';
import styled from 'styled-components';
import { useThemeMode } from '../../context/ThemeContext';

const Button = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease-out, color 140ms ease-out, border-color 140ms ease-out;

  &:hover {
    background: var(--surface-muted);
    color: var(--text);
    border-color: var(--border-strong);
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
