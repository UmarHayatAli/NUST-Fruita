// API tests: accounts, sessions and role guards (spec 14.2 T01-T06, F01-F03).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../../src/app.js';
import { client, insertUser, loggedIn, pool, resetTestDb, validCustomer } from './helpers.js';

beforeAll(async () => {
  await resetTestDb();
});
afterAll(async () => pool.end());

// The Set-Cookie header that clears the session (empty value, expiry in the past).
const clearsSession = (res) =>
  (res.headers['set-cookie'] ?? []).some((c) => c.startsWith('fruita_session=;'));

describe('register (F01)', () => {
  it('creates a CUSTOMER, logs them in and never returns the password hash', async () => {
    const c = client();
    const res = await c
      .post('/api/auth/register')
      .send(validCustomer({ email: 'Ali@Student.NUST.edu.pk ' }));
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'ali@student.nust.edu.pk', role: 'CUSTOMER' });
    expect(res.body.user).not.toHaveProperty('password_hash');
    expect(res.headers['set-cookie'][0]).toMatch(/^fruita_session=.+; .*HttpOnly.*SameSite=Lax/i);

    const me = await c.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.email).toBe('ali@student.nust.edu.pk');

    const [[row]] = await pool.query(
      'SELECT password_hash, last_login_at FROM users WHERE user_id = ?',
      [res.body.user.user_id]
    );
    expect(row.password_hash).toMatch(/^\$2[aby]\$12\$/); // bcrypt, cost 12 (BR13)
  });

  it('T01 refuses an email that is already registered (409)', async () => {
    const res = await client()
      .post('/api/auth/register')
      .send(validCustomer({ phone: '03129999999' }));
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'ERR_DUPLICATE',
      message: 'Email already registered',
    });
  });

  it("T02 ignores role: 'ADMIN' and creates a CUSTOMER (BR18)", async () => {
    const res = await client()
      .post('/api/auth/register')
      .send({ ...validCustomer({ email: 'sneaky@example.com' }), role: 'ADMIN' });
    expect(res.status).toBe(201);
    const [[row]] = await pool.query("SELECT role FROM users WHERE email = 'sneaky@example.com'");
    expect(row.role).toBe('CUSTOMER');
  });

  it('rejects bad input with 422 and a message per field', async () => {
    const res = await client()
      .post('/api/auth/register')
      .send(
        validCustomer({ email: 'not-an-email', phone: '12345', password: 'short', full_name: 'A' })
      );
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('ERR_VALIDATION');
    expect(Object.keys(res.body.error.details.fields).sort()).toEqual([
      'email',
      'full_name',
      'password',
      'phone',
    ]);
  });

  it('refuses a duplicate NUST registration number', async () => {
    const reg = { nust_reg_no: '2023-NUST-0001' };
    expect(
      (
        await client()
          .post('/api/auth/register')
          .send(validCustomer({ email: 'a1@x.com', ...reg }))
      ).status
    ).toBe(201);
    const res = await client()
      .post('/api/auth/register')
      .send(validCustomer({ email: 'a2@x.com', ...reg }));
    expect(res.status).toBe(409);
    expect(res.body.error.details.field).toBe('nust_reg_no');
  });
});

describe('login and logout (F02, spec 2.2)', () => {
  it('T03 wrong password and unknown email give the same 401; a blocked user gets 403', async () => {
    const wrongPassword = await client()
      .post('/api/auth/login')
      .send({ email: 'ali@student.nust.edu.pk', password: 'Wrong1234' });
    const unknownEmail = await client()
      .post('/api/auth/login')
      .send({ email: 'nobody@x.com', password: 'Wrong1234' });
    for (const res of [wrongPassword, unknownEmail]) {
      expect(res.status).toBe(401);
      expect(res.body.error).toEqual({
        code: 'ERR_BAD_CREDENTIALS',
        message: 'Email or password is incorrect.',
      });
    }

    await insertUser({ email: 'blocked@x.com', status: 'BLOCKED' });
    const blocked = await client()
      .post('/api/auth/login')
      .send({ email: 'blocked@x.com', password: 'Password123' });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error).toEqual({
      code: 'ERR_BLOCKED',
      message: 'Your account is blocked. Contact the store.',
    });
  });

  it('logs in with any letter case in the email, sets last_login_at, returns the role', async () => {
    const id = await insertUser({ email: 'rider.one@fruita.local', role: 'RIDER' });
    const res = await client()
      .post('/api/auth/login')
      .send({ email: 'RIDER.ONE@fruita.local', password: 'Password123' });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('RIDER');
    const [[row]] = await pool.query('SELECT last_login_at FROM users WHERE user_id = ?', [id]);
    expect(row.last_login_at).not.toBeNull();
  });

  it('logout clears the cookie; afterwards /me is 401', async () => {
    const c = await loggedIn('rider.one@fruita.local');
    const out = await c.post('/api/auth/logout');
    expect(out.status).toBe(204);
    expect(clearsSession(out)).toBe(true);
    expect((await c.get('/api/auth/me')).status).toBe(401);
  });

  it('ignores a tampered session cookie (treated as a guest)', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', 'fruita_session=not.a.valid.token');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('ERR_UNAUTHENTICATED');
  });
});

describe('role guards (spec 2.3, BR10)', () => {
  it('T04 a customer gets 403 on /api/admin, a rider gets 403 on /api/cart, a guest gets 401', async () => {
    await insertUser({ email: 'cust@x.com' });
    const customer = await loggedIn('cust@x.com');
    const rider = await loggedIn('rider.one@fruita.local');

    expect((await customer.get('/api/admin/orders')).status).toBe(403);
    expect((await rider.get('/api/cart')).status).toBe(403);
    expect((await customer.get('/api/rider/available')).status).toBe(403);
    expect((await client().get('/api/cart')).status).toBe(401);
    // The right role passes the guard (that route itself is built in a later phase, so 404).
    expect((await customer.get('/api/cart')).status).toBe(404);
  });

  it('T05 blocking a logged-in user ends the session at once: 401 and the cookie is cleared', async () => {
    const id = await insertUser({ email: 'soon.blocked@x.com' });
    const c = await loggedIn('soon.blocked@x.com');
    expect((await c.get('/api/auth/me')).status).toBe(200);

    await pool.query(
      "UPDATE users SET status = 'BLOCKED', blocked_at = NOW(), blocked_reason = 'Test' WHERE user_id = ?",
      [id]
    );

    const res = await c.get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(clearsSession(res)).toBe(true);
  });
});

describe('password change (F03, F04)', () => {
  it('T06 after an admin reset, everything except /api/auth is 403 until the password is changed', async () => {
    // The admin reset screen comes in Phase 6; here the reset is done directly in the database.
    await insertUser({ email: 'reset.me@x.com', password: 'TempPass123' });
    await pool.query("UPDATE users SET must_change_password = TRUE WHERE email = 'reset.me@x.com'");
    const c = await loggedIn('reset.me@x.com', 'TempPass123');

    const blocked = await c.get('/api/cart');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('ERR_PASSWORD_CHANGE_REQUIRED');
    expect((await c.get('/api/auth/me')).body.must_change_password).toBe(true);

    const change = await c
      .post('/api/auth/change-password')
      .send({ current_password: 'TempPass123', new_password: 'MyNewPass1' });
    expect(change.status).toBe(204);
    expect((await c.get('/api/auth/me')).body.must_change_password).toBe(false);
    expect((await c.get('/api/cart')).status).toBe(404); // past the guard; route comes in Phase 4

    // The new password works, the old one does not.
    expect(
      (
        await client()
          .post('/api/auth/login')
          .send({ email: 'reset.me@x.com', password: 'MyNewPass1' })
      ).status
    ).toBe(200);
    expect(
      (
        await client()
          .post('/api/auth/login')
          .send({ email: 'reset.me@x.com', password: 'TempPass123' })
      ).status
    ).toBe(401);
  });

  it('needs the correct current password and a different new password', async () => {
    const c = await loggedIn('cust@x.com');
    const wrong = await c
      .post('/api/auth/change-password')
      .send({ current_password: 'Nope12345', new_password: 'Another123' });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.details.field).toBe('current_password');

    const same = await c
      .post('/api/auth/change-password')
      .send({ current_password: 'Password123', new_password: 'Password123' });
    expect(same.status).toBe(422);
    expect(same.body.error.details.field).toBe('new_password');
  });
});

describe('request protection (spec 11)', () => {
  it('refuses a change without the X-Requested-With header (CSRF)', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'cust@x.com', password: 'Password123' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ERR_CSRF');
  });

  it('answers malformed JSON with 400, and unknown routes with the standard 404 shape', async () => {
    const bad = await request(app)
      .post('/api/auth/login')
      .set('X-Requested-With', 'fruita')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('ERR_BAD_JSON');
    expect((await request(app).get('/api/nope')).body.error.code).toBe('ERR_NOT_FOUND');
  });
});
