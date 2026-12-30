import { useState } from 'react';
import styled from 'styled-components';
import { getApiErrorMessage } from '../../lib/apiErrors';
import { Button } from './Button';
import { FormAlert, FormActions } from './Form';
import { Modal } from './Modal';

const Message = styled.p`
  margin: 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--text-muted);
`;

const Stack = styled.div`
  display: grid;
  gap: 16px;
`;

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  pendingLabel = 'Working…',
  onClose,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  pendingLabel?: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not complete that action. Try again.'));
      setPending(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose} width="440px">
      <Stack>
        <Message>{message}</Message>
        {error ? <FormAlert role="alert">{error}</FormAlert> : null}
        <FormActions>
          <Button type="button" $variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="button" $variant="danger" onClick={() => void handleConfirm()} disabled={pending}>
            {pending ? pendingLabel : confirmLabel}
          </Button>
        </FormActions>
      </Stack>
    </Modal>
  );
}
