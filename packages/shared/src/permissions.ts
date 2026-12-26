export const PERMISSION_CATALOG = [
  { key: 'project:read', resource: 'project', action: 'read', label: 'View projects' },
  { key: 'project:create', resource: 'project', action: 'create', label: 'Create projects' },
  { key: 'project:update', resource: 'project', action: 'update', label: 'Edit projects' },
  { key: 'project:delete', resource: 'project', action: 'delete', label: 'Delete projects' },
  { key: 'task:read', resource: 'task', action: 'read', label: 'View tasks' },
  { key: 'task:create', resource: 'task', action: 'create', label: 'Create tasks' },
  { key: 'task:update', resource: 'task', action: 'update', label: 'Edit & move tasks' },
  { key: 'task:delete', resource: 'task', action: 'delete', label: 'Delete tasks' },
  { key: 'member:read', resource: 'member', action: 'read', label: 'View team members' },
  { key: 'member:invite', resource: 'member', action: 'invite', label: 'Invite team members' },
  { key: 'member:manage', resource: 'member', action: 'manage', label: 'Manage members & roles' },
  { key: 'role:read', resource: 'role', action: 'read', label: 'View roles & permissions' },
  { key: 'role:manage', resource: 'role', action: 'manage', label: 'Create & edit roles' },
  { key: 'branding:read', resource: 'branding', action: 'read', label: 'View branding settings' },
  { key: 'branding:manage', resource: 'branding', action: 'manage', label: 'Edit branding settings' },
  { key: 'billing:read', resource: 'billing', action: 'read', label: 'View billing & usage' },
  { key: 'billing:manage', resource: 'billing', action: 'manage', label: 'Manage billing & sync' },
  {
    key: 'featureFlag:read',
    resource: 'featureFlag',
    action: 'read',
    label: 'View feature flags',
  },
  {
    key: 'featureFlag:manage',
    resource: 'featureFlag',
    action: 'manage',
    label: 'Toggle feature flags',
  },
  { key: 'auditLog:read', resource: 'auditLog', action: 'read', label: 'View audit log' },
] as const;

export type Permission = (typeof PERMISSION_CATALOG)[number]['key'];
export type GrantedPermission = Permission | '*:*' | `${string}:*`;

export const ALL_CATALOG_PERMISSIONS = new Set<string>(PERMISSION_CATALOG.map((p) => p.key));

export interface SystemRoleSeed {
  key: 'admin' | 'manager' | 'viewer';
  name: string;
  description: string;
  permissions: GrantedPermission[];
  isSystem: true;
}

export const SYSTEM_ROLES: SystemRoleSeed[] = [
  {
    key: 'admin',
    name: 'Admin',
    description: 'Full access to workspace, RBAC, branding, and billing.',
    permissions: ['*:*'],
    isSystem: true,
  },
  {
    key: 'manager',
    name: 'Manager',
    description: 'Manage projects, tasks, and invites without billing or role admin.',
    permissions: [
      'project:read',
      'project:create',
      'project:update',
      'project:delete',
      'task:read',
      'task:create',
      'task:update',
      'task:delete',
      'member:read',
      'member:invite',
      'role:read',
      'branding:read',
      'featureFlag:read',
    ],
    isSystem: true,
  },
  {
    key: 'viewer',
    name: 'Viewer',
    description: 'Read-only access to projects, tasks, members, and branding.',
    permissions: ['project:read', 'task:read', 'member:read', 'branding:read'],
    isSystem: true,
  },
];

export function hasPermission(granted: readonly string[], required: string): boolean {
  if (granted.includes('*:*') || granted.includes(required)) {
    return true;
  }
  const resource = required.split(':')[0];
  return Boolean(resource && granted.includes(`${resource}:*`));
}
