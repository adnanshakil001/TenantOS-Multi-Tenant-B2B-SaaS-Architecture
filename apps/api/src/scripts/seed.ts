import { SYSTEM_ROLES, tenantDbName } from '@tenantos/shared';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { closeMasterDb, connectMasterDb, getMasterModels } from '../db/master.js';
import { createTenantModels } from '../db/tenantModels.js';
import { logger } from '../lib/logger.js';
import { hashPassword } from '../lib/password.js';

const DEMO_PASSWORD = 'DemoPass!234';

interface SeedTenantConfig {
  slug: string;
  name: string;
  billingEmail: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  tagline: string;
  members: Array<{ email: string; name: string; roleKey: 'admin' | 'manager' | 'viewer' }>;
  projects: Array<{ key: string; name: string; description: string; tasks: string[] }>;
}

const SEED_TENANTS: SeedTenantConfig[] = [
  {
    slug: 'northwind',
    name: 'Northwind Logistics',
    billingEmail: 'admin@northwind.test',
    primaryColor: '#6F5849',
    secondaryColor: '#2B2119',
    accentColor: '#A78B71',
    tagline: 'Coordinating freight operations across North America',
    members: [
      { email: 'admin@northwind.test', name: 'Avery Chen', roleKey: 'admin' },
      { email: 'manager@northwind.test', name: 'Jordan Rivera', roleKey: 'manager' },
      { email: 'viewer@northwind.test', name: 'Sam Patel', roleKey: 'viewer' },
      { email: 'demo@tenantos.test', name: 'Demo Operator', roleKey: 'admin' },
    ],
    projects: [
      {
        key: 'FLT',
        name: 'Fleet Dispatch Console',
        description: 'Routing and dispatch workflow modernization.',
        tasks: ['Map regional hubs', 'Finalize SLA alerts', 'Review driver onboarding checklist'],
      },
      {
        key: 'BIL',
        name: 'Freight Billing Rollout',
        description: 'Automated invoice reconciliation for carrier partners.',
        tasks: ['Audit tariff table', 'Verify monthly quota caps'],
      },
      {
        key: 'SEC',
        name: 'SOC2 Readiness',
        description: 'Quarterly access reviews and audit logging.',
        tasks: ['Rotate API credentials', 'Document RBAC matrix'],
      },
    ],
  },
  {
    slug: 'kestrel',
    name: 'Kestrel BioLabs',
    billingEmail: 'admin@kestrel.test',
    primaryColor: '#A78B71',
    secondaryColor: '#2B2119',
    accentColor: '#E5BF89',
    tagline: 'Precision genomics workflows for clinical teams',
    members: [
      { email: 'admin@kestrel.test', name: 'Morgan Ellis', roleKey: 'admin' },
      { email: 'manager@kestrel.test', name: 'Priya Nair', roleKey: 'manager' },
      { email: 'viewer@kestrel.test', name: 'Riley Brooks', roleKey: 'viewer' },
      { email: 'demo@tenantos.test', name: 'Demo Operator', roleKey: 'viewer' },
    ],
    projects: [
      {
        key: 'LAB',
        name: 'Sample Intake Portal',
        description: 'Standardized barcoding and sample triage.',
        tasks: ['Validate cold-chain schema', 'Add priority triage tags'],
      },
      {
        key: 'CMP',
        name: 'HIPAA Audit Prep',
        description: 'Annual compliance documentation and role audits.',
        tasks: ['Review viewer permissions', 'Check retention policy'],
      },
      {
        key: 'SEQ',
        name: 'Sequencing Pipeline v2',
        description: 'Queue health monitoring and batch tracking.',
        tasks: ['Benchmark throughput', 'Draft escalation playbook'],
      },
    ],
  },
];

async function seedTenant(cfg: SeedTenantConfig, uri: string, passwordHash: string): Promise<void> {
  const { Tenant, User } = getMasterModels();
  const dbName = tenantDbName(cfg.slug);

  let tenant = await Tenant.findOne({ slug: cfg.slug }).exec();
  if (!tenant) {
    tenant = await Tenant.create({
      slug: cfg.slug,
      name: cfg.name,
      dbName,
      billingEmail: cfg.billingEmail,
      status: 'active',
      branding: {
        primaryColor: cfg.primaryColor,
        secondaryColor: cfg.secondaryColor,
        accentColor: cfg.accentColor,
        logoUrl: '',
        tagline: cfg.tagline,
        borderRadius: 10,
      },
    });
  } else {
    // Keep demo tenants on the current palette even when re-seeding an existing database.
    tenant.branding.primaryColor = cfg.primaryColor;
    tenant.branding.secondaryColor = cfg.secondaryColor;
    tenant.branding.accentColor = cfg.accentColor;
    tenant.branding.tagline = cfg.tagline;
    await tenant.save();
  }

  const conn = await mongoose
    .createConnection(uri, { dbName, maxPoolSize: 5, serverSelectionTimeoutMS: 5000 })
    .asPromise();

  try {
    const models = createTenantModels(conn);

    // Ensure system roles exist idempotently
    const roleMap = new Map<string, mongoose.Types.ObjectId>();
    for (const roleSeed of SYSTEM_ROLES) {
      let role = await models.Role.findOne({ key: roleSeed.key }).exec();
      if (!role) {
        role = await models.Role.create({
          key: roleSeed.key,
          name: roleSeed.name,
          description: roleSeed.description,
          permissions: [...roleSeed.permissions],
          isSystem: true,
        });
      }
      roleMap.set(roleSeed.key, role._id);
    }

    let adminMemberId: mongoose.Types.ObjectId | null = null;

    for (const m of cfg.members) {
      let user = await User.findOne({ email: m.email }).exec();
      if (!user) {
        user = await User.create({ email: m.email, name: m.name, passwordHash });
      }

      let member = await models.Member.findOne({ userId: user._id }).exec();
      const roleId = roleMap.get(m.roleKey)!;
      if (!member) {
        member = await models.Member.create({
          userId: user._id,
          email: user.email,
          name: m.name,
          roleIds: [roleId],
          status: 'active',
          tokenVersion: 1,
        });
      }
      if (!adminMemberId && m.roleKey === 'admin') {
        adminMemberId = member._id;
      }
    }

    for (const p of cfg.projects) {
      let project = await models.Project.findOne({ key: p.key }).exec();
      if (!project) {
        project = await models.Project.create({
          key: p.key,
          name: p.name,
          description: p.description,
          status: 'active',
          taskSeq: p.tasks.length,
          createdByMemberId: adminMemberId!,
        });

        await models.Task.insertMany(
          p.tasks.map((title, idx) => ({
            projectId: project!._id,
            number: idx + 1,
            title,
            description: '',
            status: idx === 0 ? 'in_progress' : 'todo',
            priority: idx === 0 ? 'high' : 'medium',
            reporterMemberId: adminMemberId!,
            assigneeMemberId: adminMemberId!,
            labels: ['seed'],
          })),
        );
      }
    }

    logger.info({ slug: cfg.slug, dbName }, 'Seeded tenant workspace');
  } finally {
    await conn.close();
  }
}

async function main(): Promise<void> {
  if (!env.MONGODB_URI) {
    throw new Error('MONGODB_URI is required to run seed.ts');
  }

  await connectMasterDb(env.MONGODB_URI, env.MASTER_DB_NAME);
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  for (const tenant of SEED_TENANTS) {
    await seedTenant(tenant, env.MONGODB_URI, passwordHash);
  }

  logger.info('Seed completed successfully');
  await closeMasterDb();
}

main().catch(async (err) => {
  logger.error({ err }, 'Seed failed');
  await closeMasterDb();
  process.exit(1);
});
