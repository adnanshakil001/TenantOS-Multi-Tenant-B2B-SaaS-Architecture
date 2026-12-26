import type { TenantBranding } from '@tenantos/shared';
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

const brandingSubSchema = new Schema<TenantBranding>(
  {
    primaryColor: { type: String, required: true, default: '#2D4ED8' },
    secondaryColor: { type: String, required: true, default: '#1B2430' },
    accentColor: { type: String, required: true, default: '#0E8F7E' },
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

export interface MasterModels {
  Tenant: Model<TenantDoc>;
  User: Model<UserDoc>;
}

export function createMasterModels(conn: Connection): MasterModels {
  return {
    Tenant: conn.models.Tenant ?? conn.model<TenantDoc>('Tenant', tenantSchema),
    User: conn.models.User ?? conn.model<UserDoc>('User', userSchema),
  };
}
