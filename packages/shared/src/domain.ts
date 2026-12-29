import { z } from 'zod';

export const PROJECT_STATUSES = ['active', 'archived'] as const;
export const TASK_STATUSES = ['todo', 'in_progress', 'in_review', 'done'] as const;
export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const OBJECT_ID_REGEX = /^[0-9a-f]{24}$/;
export const PROJECT_KEY_REGEX = /^[A-Z][A-Z0-9]{1,5}$/;

export const objectIdSchema = z
  .string()
  .trim()
  .regex(OBJECT_ID_REGEX, 'Must be a valid 24-character hex id');

export const projectKeySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(PROJECT_KEY_REGEX, 'Key must be 2-6 uppercase letters or digits, starting with a letter');

const projectNameSchema = z
  .string()
  .trim()
  .min(2, 'Project name must be at least 2 characters')
  .max(80, 'Project name must be at most 80 characters');

const projectDescriptionSchema = z
  .string()
  .trim()
  .max(2000, 'Description must be at most 2000 characters');

const taskTitleSchema = z
  .string()
  .trim()
  .min(1, 'Task title is required')
  .max(140, 'Task title must be at most 140 characters');

const taskDescriptionSchema = z
  .string()
  .trim()
  .max(5000, 'Description must be at most 5000 characters');

const taskLabelsSchema = z
  .array(z.string().trim().min(1, 'Label cannot be empty').max(24, 'Label must be at most 24 characters'))
  .max(10, 'At most 10 labels are allowed');

const isoDateSchema = z
  .string()
  .trim()
  .regex(
    /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/,
    'Must be an ISO date',
  )
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Must be an ISO date');

export const idParamSchema = z.object({ id: objectIdSchema }).strict();

export const createProjectSchema = z
  .object({
    key: projectKeySchema,
    name: projectNameSchema,
    description: projectDescriptionSchema.optional(),
  })
  .strict();

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z
  .object({
    name: projectNameSchema.optional(),
    description: projectDescriptionSchema.optional(),
    status: z.enum(PROJECT_STATUSES).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

const optionalQueryString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().max(100, 'Search query must be at most 100 characters').optional(),
);

const optionalQueryEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z.enum(values).optional(),
  );

const queryPageSchema = z.preprocess(
  (value) => (value === '' || value === undefined ? 1 : value),
  z.coerce.number().int('Page must be a whole number').min(1, 'Page must be at least 1'),
);

const queryLimitSchema = z.preprocess(
  (value) => (value === '' || value === undefined ? 20 : value),
  z.coerce
    .number()
    .int('Limit must be a whole number')
    .min(1, 'Limit must be at least 1')
    .max(100, 'Limit must be at most 100'),
);

export const listProjectsQuerySchema = z
  .object({
    status: optionalQueryEnum(PROJECT_STATUSES),
    q: optionalQueryString,
    page: queryPageSchema,
    limit: queryLimitSchema,
  })
  .strict();

export type ListProjectsQuery = z.infer<typeof listProjectsQuerySchema>;

export const createTaskSchema = z
  .object({
    title: taskTitleSchema,
    description: taskDescriptionSchema.optional(),
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    assigneeMemberId: objectIdSchema.optional(),
    dueDate: isoDateSchema.optional(),
    labels: taskLabelsSchema.optional(),
  })
  .strict();

export type CreateTaskInput = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z
  .object({
    title: taskTitleSchema.optional(),
    description: taskDescriptionSchema.optional(),
    status: z.enum(TASK_STATUSES).optional(),
    priority: z.enum(TASK_PRIORITIES).optional(),
    assigneeMemberId: objectIdSchema.nullable().optional(),
    dueDate: isoDateSchema.nullable().optional(),
    labels: taskLabelsSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const listTasksQuerySchema = z
  .object({
    status: optionalQueryEnum(TASK_STATUSES),
    priority: optionalQueryEnum(TASK_PRIORITIES),
    assignee: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      objectIdSchema.optional(),
    ),
    page: queryPageSchema,
    limit: queryLimitSchema,
  })
  .strict();

export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;

export interface ProjectDto {
  id: string;
  key: string;
  name: string;
  description: string;
  status: ProjectStatus;
  createdByMemberId: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDto {
  id: string;
  projectId: string;
  number: number;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeMemberId?: string;
  reporterMemberId: string;
  labels: string[];
  dueDate?: string;
  createdAt: string;
  updatedAt: string;
}
