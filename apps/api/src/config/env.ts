import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load repo-root .env regardless of workspace cwd (works in src/ and dist/)
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config();

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    BASE_DOMAIN: z.string().trim().min(1).default('lvh.me'),
    MONGODB_URI: z.string().trim().min(1).optional(),
    MASTER_DB_NAME: z.string().trim().min(1).default('tenantos_master'),
    JWT_ACCESS_SECRET: z.string().min(32).optional(),
    ACCESS_TOKEN_TTL: z
      .string()
      .trim()
      .regex(/^[1-9]\d*[smhd]$/, 'ACCESS_TOKEN_TTL must look like 15m, 1h, or 900s')
      .default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(7),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    TRUST_PROXY: z
      .union([z.boolean(), z.string()])
      .transform((v) => v === true || v === 'true' || v === '1')
      .default(false),
    MAX_TENANT_CONNECTIONS: z.coerce.number().int().min(1).max(200).default(20),
    TENANT_IDLE_TTL_MS: z.coerce.number().int().min(1).default(600_000),
  })
  .superRefine((val, ctx) => {
    // Tests run without secrets; every other environment must fail fast.
    if (val.NODE_ENV === 'test') return;
    if (!val.MONGODB_URI) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['MONGODB_URI'],
        message: 'MONGODB_URI is required outside test',
      });
    }
    if (!val.JWT_ACCESS_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_ACCESS_SECRET'],
        message: 'JWT_ACCESS_SECRET is required outside test (min 32 chars)',
      });
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return parsed.data;
}

const DURATION_UNITS: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86_400 };

export function parseDurationSeconds(value: string): number {
  const match = /^([1-9]\d*)([smhd])$/.exec(value.trim());
  if (!match) {
    throw new Error(`Invalid duration: ${value}`);
  }
  const amount = Number(match[1]);
  const unit = DURATION_UNITS[match[2]!]!;
  return amount * unit;
}

export function getJwtSecret(config: Pick<AppEnv, 'NODE_ENV' | 'JWT_ACCESS_SECRET'> = env): string {
  if (config.JWT_ACCESS_SECRET) return config.JWT_ACCESS_SECRET;
  if (config.NODE_ENV === 'test') {
    // Hermetic test-only fallback so CI does not require a local .env secret.
    return 'tenantos-test-only-jwt-secret-0123456789abcdef';
  }
  throw new Error('JWT_ACCESS_SECRET is not configured');
}

export const env = loadEnv();
