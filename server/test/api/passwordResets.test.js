// API tests: password reset requests from the login page (D81) and the admin's rescue command
// (D82). Every test account has the phone 03001234567 (helpers.insertUser).
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetAdminPassword } from '../../../db/scripts/admin-reset-password.js';
import { client, insertUser, loggedIn, pool, resetTestDb } from './helpers.js';

const TEST_DB = process.env.DB_NAME_TEST || 'fruita_test';
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const CODE = /^[A-HJKMNP-Z2-9]{4}$/;
const TEMP_PASSWORD = /^[a-hjkmnp-z2-9]{10}$/;

let admin;
let saraId;
beforeAll(async () => {
  await resetTestDb();
  await insertUser({ email: 'admin@x.com', role: 'ADMIN' });
  saraId = await insertUser({ email: 'sara@x.com' });
  await insertUser({ email: 'other@x.com' });
  await insertUser({ email: 'rider@x.com', role: 'RIDER' });
  await insertUser({ email: 'blocked@x.com', status: 'BLOCKED' });
  admin = await loggedIn('admin@x.com');
});
afterAll(async () => pool.end());

const ask = async (email, phone = '03001234567') => {
  const res = await client().post('/api/auth/reset-requests').send({ email, phone });
  expect(res.status).toBe(202);
  return res.body;
};
const status = async (token) =>
  (await client().post('/api/auth/reset-requests/status').send({ token })).body;
const list = async () => (await admin.get('/api/admin/reset-requests')).body;
const openFor = async (email) => (await list()).open.find((r) => r.email === email);
const passwordHash = async (userId) =>
  (await pool.query('SELECT password_hash FROM users WHERE user_id = ?', [userId]))[0][0]
    .password_hash;

describe('password reset requests (D81)', () => {
  let first;
  let second;

  it('stores a matching request as a hash only and answers with a token and a code', async () => {
    first = await ask('Sara@X.com', '+923001234567'); // the same number written the other way
    expect(first).toMatchObject({ token: expect.stringMatching(TOKEN), wait_days: 2 });
    expect(first.request_code).toMatch(CODE);
    const [rows] = await pool.query(
      'SELECT user_id, token_hash, request_code, status FROM password_reset_requests'
    );
    expect(rows).toEqual([
      {
        user_id: saraId,
        token_hash: sha256(first.token),
        request_code: first.request_code,
        status: 'PENDING',
      },
    ]);
    expect(await status(first.token)).toEqual({ status: 'PENDING' });
  });

  it('answers a wrong phone, an unknown email and an admin the same way; only the wrong phone is stored, marked (D86)', async () => {
    for (const [email, phone] of [
      ['nobody@x.com', '03001234567'],
      ['admin@x.com', '03001234567'], // admins use the rescue command (D82)
    ]) {
      const reply = await ask(email, phone);
      expect(Object.keys(reply).sort()).toEqual(['request_code', 'token', 'wait_days']);
      expect(await status(reply.token)).toEqual({ status: 'PENDING' });
    }
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM password_reset_requests');
    expect(n).toBe(1);
  });

  it('refuses a bad email, phone or token (422)', async () => {
    const c = client();
    const bad = await c.post('/api/auth/reset-requests').send({ email: 'x', phone: '123' });
    expect(bad.status).toBe(422);
    expect(Object.keys(bad.body.error.details.fields).sort()).toEqual(['email', 'phone']);
    const token = await c.post('/api/auth/reset-requests/status').send({ token: 'short' });
    expect(token.status).toBe(422);
  });

  it('shows the waiting request to the admin, in the list and in the alerts, and to nobody else', async () => {
    const other = await loggedIn('other@x.com');
    expect((await other.get('/api/admin/reset-requests')).status).toBe(403);
    const { open } = await list();
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({
      user_id: saraId,
      email: 'sara@x.com',
      phone: '03001234567',
      request_code: first.request_code,
      state: 'WAITING',
      account_status: 'ACTIVE',
    });
    expect(open[0]).not.toHaveProperty('token_hash');
    const alerts = (await admin.get('/api/admin/alerts')).body;
    expect(alerts.reset_requests).toEqual([
      expect.objectContaining({ request_id: open[0].request_id, full_name: 'Test User' }),
    ]);
  });

  it('asking again replaces the waiting request; the first browser sees CLOSED', async () => {
    second = await ask('sara@x.com');
    expect(await status(first.token)).toEqual({ status: 'CLOSED' });
    const { open, recent } = await list();
    expect(open.map((r) => r.request_code)).toEqual([second.request_code]);
    expect(recent.map((r) => r.state)).toEqual(['CLOSED']);
  });

  it('approving sets a temporary password that only the asking browser sees; logging in closes it', async () => {
    const { request_id: id } = await openFor('sara@x.com');
    const approved = await admin.post(`/api/admin/reset-requests/${id}/approve`);
    expect(approved.status).toBe(200);
    expect(approved.body).toEqual({ request_id: id, status: 'APPROVED' }); // the admin never sees it

    const res = await client()
      .post('/api/auth/reset-requests/status')
      .send({ token: second.token });
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({ status: 'APPROVED', shown_until: expect.any(String) });
    const temp = res.body.temp_password;
    expect(temp).toMatch(TEMP_PASSWORD);
    expect(await status(first.token)).toEqual({ status: 'CLOSED' }); // the old browser learns nothing

    const [[row]] = await pool.query(
      `SELECT r.temp_password_enc, r.handled_by, a.email AS admin_email
       FROM password_reset_requests r JOIN users a ON a.user_id = r.handled_by
       WHERE r.request_id = ?`,
      [id]
    );
    expect(row.admin_email).toBe('admin@x.com');
    expect(row.temp_password_enc).not.toContain(temp);

    const login = await client()
      .post('/api/auth/login')
      .send({ email: 'sara@x.com', password: temp });
    expect(login.status).toBe(200);
    expect(login.body.user.must_change_password).toBe(true);
    expect(await status(second.token)).toEqual({ status: 'CLOSED' });
  });

  it('a handled request cannot be approved or rejected again (409); an unknown one is 404', async () => {
    const [[{ request_id: id }]] = await pool.query(
      'SELECT request_id FROM password_reset_requests WHERE token_hash = ?',
      [sha256(second.token)]
    );
    for (const action of ['approve', 'reject']) {
      const res = await admin.post(`/api/admin/reset-requests/${id}/${action}`);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('ERR_NOT_OPEN');
    }
    expect((await admin.post('/api/admin/reset-requests/999999/approve')).status).toBe(404);
  });

  it('rejecting keeps the password; the browser sees REJECTED', async () => {
    const before = await passwordHash(saraId);
    const reply = await ask('sara@x.com');
    const { request_id: id } = await openFor('sara@x.com');
    expect((await admin.post(`/api/admin/reset-requests/${id}/reject`)).status).toBe(200);
    expect(await status(reply.token)).toEqual({ status: 'REJECTED' });
    expect(await passwordHash(saraId)).toBe(before);
  });

  it('an expired request shows EXPIRED, leaves the list and cannot be approved', async () => {
    const reply = await ask('sara@x.com');
    const [[{ request_id: id }]] = await pool.query(
      'SELECT request_id FROM password_reset_requests WHERE token_hash = ?',
      [sha256(reply.token)]
    );
    await pool.query(
      'UPDATE password_reset_requests SET expires_at = NOW() - INTERVAL 1 MINUTE WHERE request_id = ?',
      [id]
    );
    expect(await status(reply.token)).toEqual({ status: 'EXPIRED' });
    expect(await openFor('sara@x.com')).toBeUndefined();
    const res = await admin.post(`/api/admin/reset-requests/${id}/approve`);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/expired/);
  });

  it('a blocked account cannot be approved (409), only rejected', async () => {
    await ask('blocked@x.com');
    const request = await openFor('blocked@x.com');
    expect(request.account_status).toBe('BLOCKED');
    const res = await admin.post(`/api/admin/reset-requests/${request.request_id}/approve`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_BLOCKED');
    const rejected = await admin.post(`/api/admin/reset-requests/${request.request_id}/reject`);
    expect(rejected.status).toBe(200);
  });

  it("the admin's reset from the user page answers a waiting request too", async () => {
    const reply = await ask('sara@x.com');
    const res = await admin.post(`/api/admin/users/${saraId}/reset-password`).send({});
    expect(res.status).toBe(200);
    expect(await status(reply.token)).toEqual({ status: 'CLOSED' });
  });

  it('changing the password closes an approved request', async () => {
    const reply = await ask('other@x.com');
    const { request_id: id } = await openFor('other@x.com');
    await admin.post(`/api/admin/reset-requests/${id}/approve`);
    const { temp_password: temp } = await status(reply.token);
    const c = client();
    await c.post('/api/auth/login').send({ email: 'other@x.com', password: temp });
    const changed = await c
      .post('/api/auth/change-password')
      .send({ current_password: temp, new_password: 'NewPassword1' });
    expect(changed.status).toBe(204);
    expect(await status(reply.token)).toEqual({ status: 'CLOSED' });
  });

  it("a rider's request reaches the admin too, marked as a rider, and can be approved", async () => {
    const reply = await ask('rider@x.com');
    const request = await openFor('rider@x.com');
    expect(request).toMatchObject({ role: 'RIDER', request_code: reply.request_code });
    const alerts = (await admin.get('/api/admin/alerts')).body;
    expect(alerts.reset_requests).toContainEqual(
      expect.objectContaining({ request_id: request.request_id, role: 'RIDER' })
    );
    const approved = await admin.post(`/api/admin/reset-requests/${request.request_id}/approve`);
    expect(approved.status).toBe(200);
    const { temp_password: temp } = await status(reply.token);
    const login = await client()
      .post('/api/auth/login')
      .send({ email: 'rider@x.com', password: temp });
    expect(login.status).toBe(200);
    expect(login.body.user).toMatchObject({ role: 'RIDER', must_change_password: true });
  });

  it('a wrong phone still reaches the admin, marked, with the typed number (D86)', async () => {
    const reply = await ask('other@x.com', '03000000000');
    const request = await openFor('other@x.com');
    expect(request).toMatchObject({
      request_code: reply.request_code,
      phone_matches: false,
      typed_phone: '03000000000',
      phone: '03001234567',
    });
    expect(await status(reply.token)).toEqual({ status: 'PENDING' });
    // The right number, even written another way, matches.
    const again = await ask('other@x.com', '+923001234567');
    expect(await openFor('other@x.com')).toMatchObject({
      request_code: again.request_code,
      phone_matches: true,
    });
  });
});

describe("the admin's rescue command (D82)", () => {
  it('lists the admins, sets a temporary password that must be changed, and can change the email', async () => {
    expect(await resetAdminPassword(TEST_DB)).toEqual({ admins: ['admin@x.com'] });
    const result = await resetAdminPassword(TEST_DB, {
      email: 'Admin@X.com',
      newEmail: 'boss@x.com',
    });
    expect(result).toEqual({
      email: 'boss@x.com',
      temp_password: expect.stringMatching(TEMP_PASSWORD),
    });
    const login = await client()
      .post('/api/auth/login')
      .send({ email: 'boss@x.com', password: result.temp_password });
    expect(login.status).toBe(200);
    expect(login.body.user).toMatchObject({ role: 'ADMIN', must_change_password: true });

    await expect(resetAdminPassword(TEST_DB, { email: 'sara@x.com' })).rejects.toThrow(
      'No admin account'
    );
    await expect(
      resetAdminPassword(TEST_DB, { email: 'boss@x.com', newEmail: 'sara@x.com' })
    ).rejects.toThrow('already used');
    await expect(resetAdminPassword(TEST_DB, { email: 'not-an-email' })).rejects.toThrow(
      'not a valid email'
    );
  });
});
