// Block and unblock an account (F46, F48, BR17). Used by both the riders and the users
// screens, so the rules are the same wherever the admin does it:
//   - a rider with an ASSIGNED or PICKED_UP delivery cannot be blocked (409, test T32);
//   - an admin cannot block or unblock an admin (403).
// The user's row is locked first. claim_order checks the rider with a locking read, so a claim
// at the same moment either finishes before this (and is counted) or waits and sees BLOCKED
// (DECISIONS D52).
import { pool } from '../../db.js';
import { AppError } from '../../utils/appError.js';

export async function inTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// The user's role, with the row locked. role: only accept this role (404 otherwise).
export async function lockUser(conn, userId, { role } = {}) {
  const [[user]] = await conn.query('SELECT role FROM users WHERE user_id = ? FOR UPDATE', [
    userId,
  ]);
  if (!user || (role && user.role !== role)) {
    throw new AppError(
      404,
      'ERR_NOT_FOUND',
      role === 'RIDER' ? 'Rider not found' : 'User not found'
    );
  }
  if (user.role === 'ADMIN') {
    throw new AppError(403, 'ERR_FORBIDDEN', 'Admin accounts cannot be changed here');
  }
  return user;
}

export function setAccountStatus(userId, { status, reason }, { role } = {}) {
  return inTransaction(async (conn) => {
    const user = await lockUser(conn, userId, { role });
    if (status === 'ACTIVE') {
      await conn.query(
        "UPDATE users SET status = 'ACTIVE', blocked_at = NULL, blocked_reason = NULL WHERE user_id = ?",
        [userId]
      );
      return;
    }
    if (user.role === 'RIDER') {
      const [[{ open }]] = await conn.query(
        `SELECT COUNT(*) AS open FROM deliveries
         WHERE rider_id = ? AND delivery_status IN ('ASSIGNED','PICKED_UP') FOR SHARE`,
        [userId]
      );
      if (open > 0) {
        const one = open === 1;
        throw new AppError(
          409,
          'ERR_IN_USE',
          `This rider has ${open} open deliver${one ? 'y' : 'ies'}. Reassign or finish ${one ? 'it' : 'them'} first.`
        );
      }
    }
    await conn.query(
      "UPDATE users SET status = 'BLOCKED', blocked_at = NOW(), blocked_reason = ? WHERE user_id = ?",
      [reason, userId]
    );
  });
}
