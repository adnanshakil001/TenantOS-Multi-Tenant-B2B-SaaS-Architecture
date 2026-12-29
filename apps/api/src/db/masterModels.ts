import { DEFAULT_BRANDING_COLORS, type TenantBranding } from '@tenantos/shared';
import { Schema, type Connection, type Model, type Types } from 'mongoose';

export type TenantStatus = 'provisioning' | 'active' | 'suspended';
export type TenantPlan = 'free' | 'pro' | 'enterprise';
export type BillingStatus = 'trialing' | 'active' | 'past_due' | 'canceled';

export interface TenantFeatureFlags {
  tasks: boolean;
  auditLog: boolean;
  customBranding: boolean;
}

export interface TenantDoc {
  _id: Types.ObjectId;
  slug: string;
  name: string;
  dbName: string;
  billingEmail: string;
  status: TenantStatus;
  branding: TenantBranding;
  featureFlags: TenantFeatureFlags;
  plan: TenantPlan;
  monthlyApiQuota: number;
  billingStatus: BillingStatus;
  stripeCustomerId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserDoc {
  _id: Types.ObjectId;
  email: string;
  name: string;
  passwordHash: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface RefreshTokenDoc {
  _id: Types.ObjectId;
  tokenHash: string;
  userId: Types.ObjectId;
  tenantId: Types.ObjectId;
  familyId: string;
  expiresAt: Date;
  revokedAt?: Date | null;
  replacedByTokenHash?: string;
  ip?: string;
  userAgent?: string;
  createdAt: Date;
}

export type PlatformAuditEvent =
  | 'tenant.provisioned'
  | 'cross_tenant.access_attempt'
  | 'refresh_token.reuse';

export type PlatformAuditSeverity = 'info' | 'warning' | 'error';

export interface PlatformAuditLogDoc {
  _id: Types.ObjectId;
  tenantId?: Types.ObjectId;
  tenantSlug?: string;
  actorUserId?: Types.ObjectId;
  event: PlatformAuditEvent;
  severity: PlatformAuditSeverity;
  ip?: string;
  userAgent?: string;
  meta: Record<string, unknown>;
  createdAt: Date;
}

const brandingSubSchema = new Schema<TenantBranding>(
  {
    primaryColor: { type: String, required: true, default: DEFAULT_BRANDING_COLORS.primaryColor },
    secondaryColor: {
      type: String,
      required: true,
      default: DEFAULT_BRANDING_COLORS.secondaryColor,
    },
    accentColor: { type: String, required: true, default: DEFAULT_BRANDING_COLORS.accentColor },
    logoUrl: { type: String, default: '' },
    tagline: { type: String, default: '' },
    borderRadius: { type: Number, required: true, default: 10 },
  },
  { _id: false },
);

const featureFlagsSubSchema = new Schema<TenantFeatureFlags>(
  {
    tasks: { type: Boolean, required: true, default: true },
    auditLog: { type: Boolean, required: true, default: true },
    customBranding: { type: Boolean, required: true, default: true },
  },
  { _id: false },
);

const tenantSchema = new Schema<TenantDoc>(
  {
    slug: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    dbName: { type: String, required: true, trim: true },
    billingEmail: { type: String, required: true, lowercase: true, trim: true },
    status: {
      type: String,
      enum: ['provisioning', 'active', 'suspended'],
      required: true,
      default: 'provisioning',
    },
    branding: { type: brandingSubSchema, required: true, default: () => ({}) },
    featureFlags: { type: featureFlagsSubSchema, required: true, default: () => ({}) },
    plan: { type: String, enum: ['free', 'pro', 'enterprise'], required: true, default: 'free' },
    monthlyApiQuota: { type: Number, required: true, default: 50_000 },
    billingStatus: {
      type: String,
      enum: ['trialing', 'active', 'past_due', 'canceled'],
      required: true,
      default: 'trialing',
    },
    stripeCustomerId: { type: String },
  },
  { timestamps: true, collection: 'tenants' },
);

tenantSchema.index({ slug: 1 }, { unique: true });
tenantSchema.index({ dbName: 1 }, { unique: true });
tenantSchema.index({ status: 1 });

const userSchema = new Schema<UserDoc>(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true, collection: 'users' },
);

userSchema.index({ email: 1 }, { unique: true });

const refreshTokenSchema = new Schema<RefreshTokenDoc>(
  {
    tokenHash: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, required: true },
    tenantId: { type: Schema.Types.ObjectId, required: true },
    familyId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    replacedByTokenHash: { type: String },
    ip: { type: String },
    userAgent: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'refreshTokens' },
);
refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ familyId: 1 });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const platformAuditLogSchema = new Schema<PlatformAuditLogDoc>(
  {
    tenantId: { type: Schema.Types.ObjectId },
    tenantSlug: { type: String },
    actorUserId: { type: Schema.Types.ObjectId },
    event: {
      type: String,
      enum: ['tenant.provisioned', 'cross_tenant.access_attempt', 'refresh_token.reuse'],
      required: true,
    },
    severity: {
      type: String,
      enum: ['info', 'warning', 'error'],
      required: true,
      default: 'info',
    },
    ip: { type: String },
    userAgent: { type: String },
    meta: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'platformAuditLogs' },
);
platformAuditLogSchema.index({ createdAt: -1 });
platformAuditLogSchema.index({ event: 1, createdAt: -1 });

export interface MasterModels {
  Tenant: Model<TenantDoc>;
  User: Model<UserDoc>;
  RefreshToken: Model<RefreshTokenDoc>;
  PlatformAuditLog: Model<PlatformAuditLogDoc>;
}

export function createMasterModels(conn: Connection): MasterModels {
  return {
    Tenant: conn.models.Tenant ?? conn.model<TenantDoc>('Tenant', tenantSchema),
    User: conn.models.User ?? conn.model<UserDoc>('User', userSchema),
    RefreshToken:
      conn.models.RefreshToken ?? conn.model<RefreshTokenDoc>('RefreshToken', refreshTokenSchema),
    PlatformAuditLog:
      conn.models.PlatformAuditLog ??
      conn.model<PlatformAuditLogDoc>('PlatformAuditLog', platformAuditLogSchema),
  };
}
