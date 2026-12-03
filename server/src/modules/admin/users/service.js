// Admin: users (F48, F04, spec 10.9). Passwords are never readable (BR13): a reset stores a new
// hash and makes the user choose their own password at the next login.
import bcrypt from 'bcryptjs';
import { generateTempPassword } from '@fruita/shared';
import { pool } from '../../../db.js';
import { AppError } from '../../../utils/appError.js';
import { offsetOf, pageOf } from '../../../utils/pagination.js';
import { closeOpenRequests } from '../../passwordResets/service.js';
import { inTransaction, lockUser, setAccountStatus } from '../accountStatus.js';

const BCRYPT_COST = 12; // BR13

const COLUMNS = `u.user_id, u.full_name, u.email, u.phone, u.role, u.user_type, u.nust_reg_no,
  u.status, u.blocked_reason, u.blocked_at, u.must_change_password, u.created_at, u.last_login_at`;

const toUser = (row) => ({ ...row, must_change_password: Boolean(row.must_change_password) });

// GET /users?role&status&q&page
export async function listUsers({ role, status, q, page, page_size }) {
  const where = ['TRUE'];
  const params = [];
  if (role) {
    where.push('u.role = ?');
    params.push(role);
  }
  if (status) {
    where.push('u.status = ?');
    params.push(status);
  }
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    where.push('(u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ?)');
    params.push(like, like, like);
  }
  const whereSql = where.join(' AND ');
  const [rows] = await pool.query(
    `SELECT ${COLUMNS}, (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.user_id) AS order_count
     FROM users u WHERE ${whereSql} ORDER BY u.full_name, u.user_id LIMIT ? OFFSET ?`,
    [...params, page_size, offsetOf({ page, page_size })]
  );
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM users u WHERE ${whereSql}`,
    params
  );
  return pageOf(rows.map(toUser), total, { page, page_size });
}

// GET /users/:id: profile, saved addresses and orders (newest 100).
export async function getUser(userId) {
  const [[user]] = await pool.query(`SELECT ${COLUMNS} FROM users u WHERE u.user_id = ?`, [userId]);
  if (!user) throw new AppError(404, 'ERR_NOT_FOUND', 'User not found');
  const [addresses] = await pool.query(
    `SELECT a.address_id, a.address_type, h.hostel_name, a.block_or_wing, a.room_no, a.house_no,
            a.street_area, a.city, a.landmark, a.is_default
     FROM addresses a LEFT JOIN hostels h ON h.hostel_id = a.hostel_id
     WHERE a.user_id = ? ORDER BY a.is_default DESC, a.address_id DESC`,
    [userId]
  );
  const [orders] = await pool.query(
    `SELECT order_id, placed_at, total_amount, order_status, item_count
     FROM v_order_summary WHERE user_id = ? ORDER BY placed_at DESC, order_id DESC LIMIT 100`,
    [userId]
  );
  return {
    ...toUser(user),
    addresses: addresses.map((a) => ({ ...a, is_default: Boolean(a.is_default) })),
    orders,
  };
}

// POST /users/:id/block and /unblock
export async function setStatus(userId, change) {
  await setAccountStatus(userId, change);
  return getUser(userId);
}

// POST /users/:id/reset-password: the temporary password is returned once and never stored
// in readable form.
export async function resetPassword(userId, tempPassword = generateTempPassword()) {
  const hash = await bcrypt.hash(tempPassword, BCRYPT_COST);
  await inTransaction(async (conn) => {
    await lockUser(conn, userId); // 404 unknown, 403 admin
    await conn.query(
      'UPDATE users SET password_hash = ?, must_change_password = TRUE WHERE user_id = ?',
      [hash, userId]
    );
    await closeOpenRequests(conn, userId); // a request from the login page is answered too
  });
  return { temp_password: tempPassword };
}
