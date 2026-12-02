// Shared helpers for the API tests (spec 14, layer "API"): supertest against the real
// Express app and the fruita_test database.
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { app } from '../../src/app.js';
import { pool } from '../../src/db.js';

export { resetTestDb } from '../db/helpers.js';

// A browser-like client: keeps the session cookie between requests and always sends the
// X-Requested-With header, exactly like the web app's API client (spec 11, CSRF).
export function client() {
  const agent = request.agent(app);
  const withHeader = (method) => (url) => agent[method](url).set('X-Requested-With', 'fruita');
  return {
    get: withHeader('get'),
    post: withHeader('post'),
    patch: withHeader('patch'),
    put: withHeader('put'),
    delete: withHeader('delete'),
  };
}

export const validCustomer = (overrides = {}) => ({
  full_name: 'Ali Raza',
  email: 'ali@student.nust.edu.pk',
  phone: '03121234567',
  password: 'Customer@123',
  user_type: 'STUDENT',
  ...overrides,
});

// Admins and riders cannot sign up through the API (BR18), so tests insert them directly.
export async function insertUser({
  email,
  role = 'CUSTOMER',
  password = 'Password123',
  status = 'ACTIVE',
}) {
  const hash = await bcrypt.hash(password, 4); // low cost: fast tests; the API uses 12
  const blocked = status === 'BLOCKED';
  const [result] = await pool.query(
    `INSERT INTO users (full_name, email, phone, password_hash, role, status, blocked_at, blocked_reason)
     VALUES ('Test User', ?, '03001234567', ?, ?, ?, ?, ?)`,
    [email, hash, role, status, blocked ? new Date() : null, blocked ? 'Test block' : null]
  );
  if (role === 'RIDER')
    await pool.query('INSERT INTO riders (rider_id) VALUES (?)', [result.insertId]);
  return result.insertId;
}

// Logs in and returns the client holding the session cookie.
export async function loggedIn(email, password = 'Password123') {
  const c = client();
  const res = await c.post('/api/auth/login').send({ email, password });
  if (res.status !== 200)
    throw new Error(`login failed for ${email}: ${res.status} ${JSON.stringify(res.body)}`);
  return c;
}

export { pool };
