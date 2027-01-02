import { z } from 'zod';

export const FEATURE_FLAG_KEYS = ['tasks', 'auditLog', 'customBranding'] as const;
export type FeatureFlagKey = (typeof FEATURE_FLAG_KEYS)[number];

export interface FeatureFlagDefinition {
  key: FeatureFlagKey;
  label: string;
  description: string;
}

export const FEATURE_FLAG_DEFINITIONS: readonly FeatureFlagDefinition[] = [
  {
    key: 'tasks',
    label: 'Tasks',
    description: 'Projects and task management.',
  },
  {
    key: 'auditLog',
    label: 'Audit log',
    description: 'Workspace activity history and audit trail.',
  },
  {
    key: 'customBranding',
    label: 'Custom branding',
    description: 'Workspace colors, logo, and tagline.',
  },
];

export const DEFAULT_FEATURE_FLAGS: Readonly<Record<FeatureFlagKey, boolean>> = {
  tasks: true,
  auditLog: true,
  customBranding: true,
};

export const updateFeatureFlagsSchema = z
  .object({
    tasks: z.boolean().optional(),
    auditLog: z.boolean().optional(),
    customBranding: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one feature flag is required');

export type UpdateFeatureFlagsInput = z.infer<typeof updateFeatureFlagsSchema>;

export interface FeatureFlagDto {
  key: FeatureFlagKey;
  label: string;
  description: string;
  enabled: boolean;
}

export interface FeatureFlagsDto {
  tasks: FeatureFlagDto;
  auditLog: FeatureFlagDto;
  customBranding: FeatureFlagDto;
}
