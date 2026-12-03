// API test: the real login rate limit of spec 11 (10 attempts per 15 minutes per IP) and the
// limit on password reset requests (5 per hour per IP, D81).
// vitest.config.js raises the limit for the other test files, so this file sets it back to
// the spec value BEFORE the app is loaded (each test file gets its own fresh modules).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.RATE_LIMIT_LOGIN = '10';
process.env.RATE_LIMIT_RESET = '5';
const { client, pool, resetTestDb } = await import('./helpers.js');

beforeAll(async () => {
  await resetTestDb();
});
afterAll(async () => pool.end());

describe('login rate limit (F02)', () => {
  it('allows 10 attempts, then answers 429 with Retry-After', async () => {
    const c = client();
    const attempt = () =>
      c.post('/api/auth/login').send({ email: 'nobody@x.com', password: 'Wrong1234' });
    for (let i = 1; i <= 10; i += 1) {
      expect((await attempt()).status).toBe(401);
    }
    const limited = await attempt();
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('ERR_RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBe(15 * 60);
  });
});

describe('password reset request limit (D81)', () => {
  it('allows 5 requests an hour, then answers 429', async () => {
    const c = client();
    const ask = () =>
      c.post('/api/auth/reset-requests').send({ email: 'nobody@x.com', phone: '03001234567' });
    for (let i = 1; i <= 5; i += 1) {
      expect((await ask()).status).toBe(202);
    }
    const limited = await ask();
    expect(limited.status).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBe(60 * 60);
  });
});
