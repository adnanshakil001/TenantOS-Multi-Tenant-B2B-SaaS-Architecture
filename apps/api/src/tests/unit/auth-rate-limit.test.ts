import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../../middleware/errorHandler.js';
import { requestIdMiddleware } from '../../middleware/requestId.js';
import { createLoginRateLimiter } from '../../modules/auth/auth.routes.js';

describe('login rate limiter', () => {
  it('returns 429 RATE_LIMITED after the per-IP limit is exceeded', async () => {
    const app = express();
    app.use(requestIdMiddleware);
    app.post(
      '/login',
      createLoginRateLimiter({ skip: () => false, max: 2 }),
      (_req, res) => {
        res.status(200).json({ data: { ok: true } });
      },
    );
    app.use(errorHandler);

    expect((await request(app).post('/login')).status).toBe(200);
    expect((await request(app).post('/login')).status).toBe(200);
    const blocked = await request(app).post('/login');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    expect(blocked.body.error.requestId).toBeTruthy();
  });
});
