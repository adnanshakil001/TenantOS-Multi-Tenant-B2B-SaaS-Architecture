import { describe, expect, it } from 'vitest';
import { loginSchema } from './schemas.js';

describe('loginSchema', () => {
  it('trims and lowercases the email and accepts a password', () => {
    const parsed = loginSchema.parse({ email: '  Admin@Northwind.TEST ', password: 'Secret!123' });
    expect(parsed).toEqual({ email: 'admin@northwind.test', password: 'Secret!123' });
  });

  it('rejects invalid email, empty/too-long passwords, and extra fields', () => {
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'Secret!123' }).success).toBe(
      false,
    );
    expect(loginSchema.safeParse({ email: 'a@b.test', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.test', password: 'x'.repeat(73) }).success).toBe(
      false,
    );
    expect(
      loginSchema.safeParse({
        email: 'a@b.test',
        password: 'Secret!123',
        tenantSlug: 'evil',
      } as unknown as { email: string; password: string }).success,
    ).toBe(false);
  });
});
