import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';

describe('GET /api/v1/health', () => {
  const app = createApp();

  it('returns 200 ok envelope with request id', async () => {
    const res = await request(app).get('/api/v1/health').set('Host', 'lvh.me');
    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.body.data.ok).toBe(true);
    expect(typeof res.body.data.uptime).toBe('number');
  });

  it('returns normalized 404 envelope for unknown routes', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error.requestId).toBeTruthy();
  });
});
