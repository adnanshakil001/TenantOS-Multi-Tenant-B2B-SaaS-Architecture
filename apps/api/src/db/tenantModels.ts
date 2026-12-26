import { Schema, type Connection, type Model, type Types } from 'mongoose';

export type MemberStatus = 'active' | 'suspended';
export type ProjectStatus = 'active' | 'archived';
export type TaskStatus = 'todo' | 'in_progress' | 'in_review' | 'done';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface RoleDoc {
  _id: Types.ObjectId;
  key: string;
  name: string;
  description: string;
  permissions: string[];
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MemberDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  email: string;
  name: string;
  roleIds: Types.ObjectId[];
  status: MemberStatus;
  tokenVersion: number;
  invitedByMemberId?: Types.ObjectId;
  lastLoginAt?: Date;
  joinedAt: Date;
  updatedAt: Date;
}

export interface InviteDoc {
  _id: Types.ObjectId;
  email: string;
  roleIds: Types.ObjectId[];
  tokenHash: string;
  invitedByMemberId: Types.ObjectId;
  expiresAt: Date;
  acceptedAt?: Date;
  acceptedByUserId?: Types.ObjectId;
  createdAt: Date;
}

export interface ProjectDoc {
  _id: Types.ObjectId;
  key: string;
  name: string;
  description: string;
  status: ProjectStatus;
  taskSeq: number;
  createdByMemberId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export interface TaskDoc {
  _id: Types.ObjectId;
  projectId: Types.ObjectId;
  number: number;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeMemberId?: Types.ObjectId;
  reporterMemberId: Types.ObjectId;
  labels: string[];
  dueDate?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface TenantAuditLogDoc {
  _id: Types.ObjectId;
  actorMemberId?: Types.ObjectId;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  createdAt: Date;
}

const roleSchema = new Schema<RoleDoc>(
  {
    key: { type: String, required: true, trim: true, lowercase: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    permissions: { type: [String], required: true, default: [] },
    isSystem: { type: Boolean, required: true, default: false },
  },
  { timestamps: true, collection: 'roles' },
);
roleSchema.index({ key: 1 }, { unique: true });

const memberSchema = new Schema<MemberDoc>(
  {
    userId: { type: Schema.Types.ObjectId, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    roleIds: { type: [Schema.Types.ObjectId], required: true, default: [] },
    status: { type: String, enum: ['active', 'suspended'], required: true, default: 'active' },
    tokenVersion: { type: Number, required: true, default: 1 },
    invitedByMemberId: { type: Schema.Types.ObjectId },
    lastLoginAt: { type: Date },
  },
  { timestamps: { createdAt: 'joinedAt', updatedAt: 'updatedAt' }, collection: 'members' },
);
memberSchema.index({ userId: 1 }, { unique: true });
memberSchema.index({ email: 1 });

const inviteSchema = new Schema<InviteDoc>(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    roleIds: { type: [Schema.Types.ObjectId], required: true, default: [] },
    tokenHash: { type: String, required: true },
    invitedByMemberId: { type: Schema.Types.ObjectId, required: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date },
    acceptedByUserId: { type: Schema.Types.ObjectId },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: false }, collection: 'invites' },
);
inviteSchema.index({ tokenHash: 1 }, { unique: true });
inviteSchema.index({ email: 1 });
inviteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const projectSchema = new Schema<ProjectDoc>(
  {
    key: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    status: { type: String, enum: ['active', 'archived'], required: true, default: 'active' },
    taskSeq: { type: Number, required: true, default: 0 },
    createdByMemberId: { type: Schema.Types.ObjectId, required: true },
  },
  { timestamps: true, collection: 'projects' },
);
projectSchema.index({ key: 1 }, { unique: true });
projectSchema.index({ status: 1, updatedAt: -1 });

const taskSchema = new Schema<TaskDoc>(
  {
    projectId: { type: Schema.Types.ObjectId, required: true },
    number: { type: Number, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    status: {
      type: String,
      enum: ['todo', 'in_progress', 'in_review', 'done'],
      required: true,
      default: 'todo',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      required: true,
      default: 'medium',
    },
    assigneeMemberId: { type: Schema.Types.ObjectId },
    reporterMemberId: { type: Schema.Types.ObjectId, required: true },
    labels: { type: [String], default: [] },
    dueDate: { type: Date },
  },
  { timestamps: true, collection: 'tasks' },
);
taskSchema.index({ projectId: 1, number: 1 }, { unique: true });
taskSchema.index({ projectId: 1, status: 1 });
taskSchema.index({ assigneeMemberId: 1 });

const tenantAuditLogSchema = new Schema<TenantAuditLogDoc>(
  {
    actorMemberId: { type: Schema.Types.ObjectId },
    actorEmail: { type: String },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String },
    summary: { type: String, required: true },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: false }, collection: 'tenantAuditLogs' },
);
tenantAuditLogSchema.index({ createdAt: -1 });
tenantAuditLogSchema.index({ action: 1, createdAt: -1 });

export interface TenantModels {
  Role: Model<RoleDoc>;
  Member: Model<MemberDoc>;
  Invite: Model<InviteDoc>;
  Project: Model<ProjectDoc>;
  Task: Model<TaskDoc>;
  TenantAuditLog: Model<TenantAuditLogDoc>;
}

/**
 * Bind tenant schemas ONLY to the request's isolated Mongoose Connection.
 * Never call global mongoose.model() for tenant data.
 */
export function createTenantModels(conn: Connection): TenantModels {
  return {
    Role: conn.models.Role ?? conn.model<RoleDoc>('Role', roleSchema),
    Member: conn.models.Member ?? conn.model<MemberDoc>('Member', memberSchema),
    Invite: conn.models.Invite ?? conn.model<InviteDoc>('Invite', inviteSchema),
    Project: conn.models.Project ?? conn.model<ProjectDoc>('Project', projectSchema),
    Task: conn.models.Task ?? conn.model<TaskDoc>('Task', taskSchema),
    TenantAuditLog:
      conn.models.TenantAuditLog ??
      conn.model<TenantAuditLogDoc>('TenantAuditLog', tenantAuditLogSchema),
  };
}
