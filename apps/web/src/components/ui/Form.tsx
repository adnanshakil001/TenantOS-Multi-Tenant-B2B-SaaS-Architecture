import styled from 'styled-components';

export const Form = styled.form`
  display: grid;
  gap: 16px;
`;

export const FieldGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;

  @media (max-width: 560px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const Field = styled.div`
  display: grid;
  gap: 6px;
  min-width: 0;
`;

export const Label = styled.label`
  color: var(--text);
  font-size: 12.5px;
  font-weight: 600;
`;

export const Hint = styled.p`
  margin: 0;
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--text-subtle);
`;

const controlStyles = `
  width: 100%;
  border-radius: var(--brand-radius);
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text);
  font-family: inherit;
  font-size: 13.5px;
  transition: border-color 140ms ease-out;
  &::placeholder { color: var(--text-subtle); }
  &:hover:not(:disabled) { border-color: var(--text-subtle); }
  &:focus { outline: 2px solid var(--brand-primary); outline-offset: 1px; border-color: transparent; }
  &:disabled { opacity: 0.62; cursor: not-allowed; }
  &[aria-invalid='true'] { border-color: var(--danger); }
`;

export const Input = styled.input`
  ${controlStyles}
  height: 42px;
  padding: 0 12px;
`;

export const Select = styled.select`
  ${controlStyles}
  height: 42px;
  padding: 0 10px;
  cursor: pointer;
`;

export const Textarea = styled.textarea`
  ${controlStyles}
  min-height: 96px;
  padding: 10px 12px;
  line-height: 1.5;
  resize: vertical;
`;

export const FieldError = styled.span`
  color: var(--danger);
  font-size: 11.5px;
  line-height: 1.4;
`;

export const FormAlert = styled.div`
  padding: 10px 12px;
  border: 1px solid var(--danger);
  border-radius: 10px;
  background: var(--danger-bg);
  color: var(--danger);
  font-size: 12.5px;
  line-height: 1.45;
`;

export const FormActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 9px;
  padding-top: 4px;
`;
