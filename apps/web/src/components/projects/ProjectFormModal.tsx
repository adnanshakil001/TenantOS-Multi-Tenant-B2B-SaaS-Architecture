import {
  PROJECT_KEY_REGEX,
  PROJECT_STATUSES,
  type ProjectDto,
  type ProjectStatus,
} from '@tenantos/shared';
import { useState, type FormEvent } from 'react';
import { apiPatch, apiPost } from '../../lib/apiClient';
import { collectFieldErrors, getApiErrorMessage } from '../../lib/apiErrors';
import { PROJECT_STATUS_LABELS } from '../../lib/domainLabels';
import { Button } from '../ui/Button';
import {
  Field,
  FieldError,
  FieldGrid,
  Form,
  FormActions,
  FormAlert,
  Hint,
  Input,
  Label,
  Select,
  Textarea,
} from '../ui/Form';
import { Modal } from '../ui/Modal';

interface ProjectFormValues {
  key: string;
  name: string;
  description: string;
  status: ProjectStatus;
}

type FieldName = keyof ProjectFormValues;

function validateProject(
  values: ProjectFormValues,
  mode: 'create' | 'edit',
): Partial<Record<FieldName, string>> {
  const errors: Partial<Record<FieldName, string>> = {};
  const key = values.key.trim().toUpperCase();
  const name = values.name.trim();
  const description = values.description.trim();

  if (mode === 'create') {
    if (!key) {
      errors.key = 'Project key is required.';
    } else if (!PROJECT_KEY_REGEX.test(key)) {
      errors.key = 'Use 2–6 uppercase letters or digits, starting with a letter.';
    }
  }
  if (name.length < 2) {
    errors.name = 'Project name must be at least 2 characters.';
  } else if (name.length > 80) {
    errors.name = 'Project name must be at most 80 characters.';
  }
  if (description.length > 2000) {
    errors.description = 'Description must be at most 2000 characters.';
  }
  return errors;
}

export function ProjectFormModal({
  mode,
  project,
  onClose,
  onSaved,
}: {
  mode: 'create' | 'edit';
  project?: ProjectDto;
  onClose: () => void;
  onSaved: (project: ProjectDto) => void | Promise<void>;
}) {
  const [values, setValues] = useState<ProjectFormValues>({
    key: project?.key ?? '',
    name: project?.name ?? '',
    description: project?.description ?? '',
    status: project?.status ?? 'active',
  });
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const setField = <K extends FieldName>(field: K, value: ProjectFormValues[K]) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;

    const nextErrors = validateProject(values, mode);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    setFormError(null);
    const description = values.description.trim();
    try {
      let saved: ProjectDto;
      if (mode === 'create') {
        saved = await apiPost<ProjectDto>('/projects', {
          key: values.key.trim().toUpperCase(),
          name: values.name.trim(),
          ...(description ? { description } : {}),
        });
      } else if (project) {
        saved = await apiPatch<ProjectDto>(`/projects/${project.id}`, {
          name: values.name.trim(),
          description,
          status: values.status,
        });
      } else {
        throw new Error('Missing project to edit.');
      }
      await onSaved(saved);
      onClose();
    } catch (err) {
      const serverFields = collectFieldErrors(err);
      if (Object.keys(serverFields).length > 0) {
        setErrors((prev) => ({ ...prev, ...serverFields }));
      }
      setFormError(getApiErrorMessage(err, 'Could not save the project. Try again.'));
      setPending(false);
    }
  };

  return (
    <Modal
      title={mode === 'create' ? 'New project' : 'Edit project'}
      description={
        mode === 'create'
          ? 'Give the project a short key and a clear name.'
          : 'Update the project details or archive it when the work is done.'
      }
      onClose={onClose}
      labelledBy="project-form-title"
    >
      <Form onSubmit={(event) => void handleSubmit(event)} noValidate>
        {formError ? <FormAlert role="alert">{formError}</FormAlert> : null}

        <FieldGrid>
          <Field>
            <Label htmlFor="project-key">Key</Label>
            <Input
              id="project-key"
              value={values.key}
              onChange={(event) => setField('key', event.target.value.toUpperCase())}
              placeholder="NOVA"
              maxLength={6}
              disabled={mode === 'edit' || pending}
              aria-invalid={Boolean(errors.key)}
              aria-describedby={errors.key ? 'project-key-error' : 'project-key-hint'}
              autoComplete="off"
              autoFocus={mode === 'create'}
            />
            {errors.key ? (
              <FieldError id="project-key-error">{errors.key}</FieldError>
            ) : (
              <Hint id="project-key-hint">
                {mode === 'edit'
                  ? 'Project keys stay fixed once created.'
                  : '2–6 letters or digits, starting with a letter.'}
              </Hint>
            )}
          </Field>

          <Field>
            <Label htmlFor="project-name">Project name</Label>
            <Input
              id="project-name"
              value={values.name}
              onChange={(event) => setField('name', event.target.value)}
              placeholder="Product launch"
              maxLength={80}
              disabled={pending}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'project-name-error' : undefined}
              autoFocus={mode === 'edit'}
            />
            {errors.name ? <FieldError id="project-name-error">{errors.name}</FieldError> : null}
          </Field>
        </FieldGrid>

        {mode === 'edit' ? (
          <Field>
            <Label htmlFor="project-status">Status</Label>
            <Select
              id="project-status"
              value={values.status}
              onChange={(event) => setField('status', event.target.value as ProjectStatus)}
              disabled={pending}
            >
              {PROJECT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {PROJECT_STATUS_LABELS[status]}
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        <Field>
          <Label htmlFor="project-description">Description</Label>
          <Textarea
            id="project-description"
            value={values.description}
            onChange={(event) => setField('description', event.target.value)}
            placeholder="What is this project for?"
            maxLength={2000}
            disabled={pending}
            aria-invalid={Boolean(errors.description)}
            aria-describedby={errors.description ? 'project-description-error' : undefined}
          />
          {errors.description ? (
            <FieldError id="project-description-error">{errors.description}</FieldError>
          ) : null}
        </Field>

        <FormActions>
          <Button type="button" $variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending}>
            {pending
              ? mode === 'create'
                ? 'Creating…'
                : 'Saving…'
              : mode === 'create'
                ? 'Create project'
                : 'Save changes'}
          </Button>
        </FormActions>
      </Form>
    </Modal>
  );
}
