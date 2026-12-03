// Account logic: register, log in, change password (F01-F03, spec 2.2).
import bcrypt from 'bcryptjs';
import { pool } from '../../db.js';
import { AppError } from '../../utils/appError.js';
import { closeOpenRequests } from '../passwordResets/service.js';

const BCRYPT_COST = 12; // BR13
const BAD_CREDENTIALS = 'Email or password is incorrect.';
// Compared against when the email does not exist, so that a wrong email takes as long as a
// wrong password and attackers cannot find out which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_COST);

// The user fields the API sends to the browser. Never includes the password hash.
const PUBLIC_FIELDS = 'user_id, full_name, email, phone, role, user_type, must_change_password';

function toPublicUser(row) {
  return { ...row, must_change_password: Boolean(row.must_change_password) };
}

export async function findPublicUser(userId) {
  const [rows] = await pool.query(`SELECT ${PUBLIC_FIELDS} FROM users WHERE user_id = ?`, [userId]);
  return rows[0] ? toPublicUser(rows[0]) : null;
}

// F01: public signup ALWAYS creates a CUSTOMER (BR18). A duplicate email is caught by the
// UNIQUE key uq_users_email and becomes 409 "Email already registered" (test T01).
export async function register({ full_name, email, phone, password, user_type, nust_reg_no }) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const [result] = await pool.query(
    `INSERT INTO users (full_name, email, phone, password_hash, role, user_type, nust_reg_no, last_login_at)
     VALUES (?, ?, ?, ?, 'CUSTOMER', ?, ?, NOW())`,
    [full_name, email, phone, passwordHash, user_type, nust_reg_no ?? null]
  );
  return findPublicUser(result.insertId);
}

// Spec 2.2: wrong email and wrong password give the same message. The blocked message is
// shown only after the password is correct, so it does not reveal which emails exist.
export async function login({ email, password }) {
  const [rows] = await pool.query(
    'SELECT user_id, password_hash, status FROM users WHERE email = ?',
    [email]
  );
  const user = rows[0];
  const passwordOk = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !passwordOk) throw new AppError(401, 'ERR_BAD_CREDENTIALS', BAD_CREDENTIALS);
  if (user.status === 'BLOCKED') {
    throw new AppError(403, 'ERR_BLOCKED', 'Your account is blocked. Contact the store.');
  }
  await pool.query('UPDATE users SET last_login_at = NOW() WHERE user_id = ?', [user.user_id]);
  // They are in, so a reset request (D81) is no longer needed; a temporary password they
  // logged in with must still be changed (must_change_password).
  await closeOpenRequests(pool, user.user_id);
  return findPublicUser(user.user_id);
}

// F03 / F04: needs the current password; clears the "must change password" flag.
export async function changePassword(userId, { current_password, new_password }) {
  const [rows] = await pool.query('SELECT password_hash FROM users WHERE user_id = ?', [userId]);
  if (!rows[0] || !(await bcrypt.compare(current_password, rows[0].password_hash))) {
    throw new AppError(422, 'ERR_VALIDATION', 'Your current password is incorrect', {
      field: 'current_password',
    });
  }
  const newHash = await bcrypt.hash(new_password, BCRYPT_COST);
  await pool.query(
    'UPDATE users SET password_hash = ?, must_change_password = FALSE WHERE user_id = ?',
    [newHash, userId]
  );
  await closeOpenRequests(pool, userId);
}

// F03: a user edits their own name and phone. The email cannot change (it is the login).
export async function updateProfile(userId, { full_name, phone }) {
  const fields = Object.entries({ full_name, phone }).filter(([, value]) => value !== undefined);
  await pool.query(
    `UPDATE users SET ${fields.map(([name]) => `${name} = ?`).join(', ')} WHERE user_id = ?`,
    [...fields.map(([, value]) => value), userId]
  );
  return findPublicUser(userId);
}
