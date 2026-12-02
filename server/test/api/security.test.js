// API tests: the rows of spec section 11 that no other test covers. docs/SECURITY.md lists
// every row with the test that proves it.
import mysql from 'mysql2/promise';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../src/app.js';
import { config } from '../../src/config.js';
import { client, loggedIn, pool, resetTestDb, validCustomer } from './helpers.js';

beforeAll(async () => resetTestDb({ withSeed: true }));
afterAll(async () => pool.end());

describe('headers', () => {
  it('sends the Content Security Policy of spec 11 and the other helmet headers', async () => {
    const { headers } = await client().get('/api/health');
    const csp = headers['content-security-policy'];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain('https://fonts.googleapis.com');
    expect(csp).toContain("font-src 'self' https://fonts.gstatic.com");
    expect(csp).toMatch(/img-src 'self' data:/);
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe/);
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers).not.toHaveProperty('x-powered-by');
  });
});

describe('sessions', () => {
  it('the cookie is httpOnly, SameSite=Lax, for the whole site, and holds only the user id', async () => {
    const res = await client()
      .post('/api/auth/login')
      .send({ email: 'ali@student.nust.edu.pk', password: 'Customer@123' });
    const cookie = res.headers['set-cookie'].find((c) => c.startsWith('fruita_session='));
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).toMatch(/Max-Age=604800/);
    const payload = JSON.parse(
      Buffer.from(cookie.split('=')[1].split('.')[1], 'base64url').toString()
    );
    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'sub']);
    expect(payload.exp - payload.iat).toBe(7 * 24 * 60 * 60);
  });

  it('a forged unsigned token is not a session', async () => {
    const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const forged = `${part({ alg: 'none', typ: 'JWT' })}.${part({ sub: '1' })}.`;
    const res = await request(app).get('/api/auth/me').set('Cookie', `fruita_session=${forged}`);
    expect(res.status).toBe(401);
  });
});

describe('CSRF', () => {
  it('every changing method without the header is refused, even when logged in', async () => {
    const ali = await loggedIn('ali@student.nust.edu.pk', 'Customer@123');
    for (const [method, url] of [
      ['post', '/api/cart/items'],
      ['put', '/api/me/wishlist/1'],
      ['patch', '/api/me/profile'],
      ['delete', '/api/cart'],
    ]) {
      const res = await ali[method](url).unset('X-Requested-With');
      expect(res.status, `${method} ${url}`).toBe(403);
      expect(res.body.error.code).toBe('ERR_CSRF');
    }
  });
});

describe('errors and input', () => {
  it('bad requests get a 4xx answer, never a 500 or a stack trace', async () => {
    const big = await client()
      .post('/api/auth/login')
      .send({ email: 'x'.repeat(200_000) });
    expect(big.status).toBe(413);
    const url = await client().get('/api/catalog/products/%E0%A4%A');
    expect(url.status).toBe(400);
    const json = await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'fruita')
      .set('Content-Type', 'application/json')
      .send('{oops');
    expect(json.status).toBe(400);
    const unknown = await client().get('/api/nope');
    expect(unknown.status).toBe(404);
    for (const res of [big, url, json, unknown]) {
      expect(res.body.error.code).toMatch(/^ERR_/);
      expect(res.text).not.toMatch(/node_modules|at \w+ \(|SELECT /);
      expect(res.headers['x-request-id']).toBeTruthy();
    }
  });

  it('text longer than its column is refused by zod before it reaches MySQL', async () => {
    const res = await client()
      .post('/api/auth/register')
      .send(validCustomer({ email: 'long@x.com', full_name: 'x'.repeat(101) }));
    expect(res.status).toBe(422);
    expect(res.body.error.details.field).toBe('full_name');
  });
});

describe('passwords', () => {
  it('no reply about users contains a hash', async () => {
    const admin = await loggedIn('admin@fruita.local', 'Admin@12345');
    for (const url of [
      '/api/auth/me',
      '/api/admin/users',
      '/api/admin/users/6',
      '/api/admin/riders',
    ]) {
      expect((await admin.get(url)).text, url).not.toMatch(/password_hash|\$2[aby]\$/);
    }
  });
});

describe('database account', () => {
  it('fruita_app cannot run DDL, and one query cannot carry two statements', async () => {
    const conn = await mysql.createConnection(config.db);
    for (const sql of [
      'CREATE TABLE evil (a INT)',
      'DROP TABLE reviews',
      'ALTER TABLE users ADD x INT',
    ]) {
      await expect(conn.query(sql), sql).rejects.toMatchObject({ errno: 1142 });
    }
    await conn.end();
    await expect(pool.query('SELECT 1; SELECT 2')).rejects.toMatchObject({ errno: 1064 });
  });
});
