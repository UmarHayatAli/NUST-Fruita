// Admin: riders (F46, spec 10.9). Phase 5 needs the list (for the "Assign rider" dropdown,
// with each rider's open deliveries) and block / unblock (BR17, test T32). Creating riders
// and the riders page come in Phase 6.
import { pool } from '../../../db.js';
import { AppError } from '../../../utils/appError.js';

const OPEN_COUNT = `(SELECT COUNT(*) FROM deliveries d
  WHERE d.rider_id = u.user_id AND d.delivery_status IN ('ASSIGNED','PICKED_UP'))`;

const toRider = (row) => ({ ...row, is_available: Boolean(row.is_available) });

const RIDER_COLUMNS = `u.user_id AS rider_id, u.full_name, u.email, u.phone, u.status,
  u.blocked_reason, r.vehicle_type, r.is_available, ${OPEN_COUNT} AS open_deliveries`;

// GET /riders
export async function listRiders() {
  const [rows] = await pool.query(
    `SELECT ${RIDER_COLUMNS} FROM users u JOIN riders r ON r.rider_id = u.user_id
     ORDER BY u.status, u.full_name`
  );
  return rows.map(toRider);
}

async function getRider(riderId) {
  const [[row]] = await pool.query(
    `SELECT ${RIDER_COLUMNS} FROM users u JOIN riders r ON r.rider_id = u.user_id
     WHERE u.user_id = ?`,
    [riderId]
  );
  if (!row) throw new AppError(404, 'ERR_NOT_FOUND', 'Rider not found');
  return toRider(row);
}

// POST /riders/:id/status {status, reason?}. A rider who holds an ASSIGNED or PICKED_UP
// delivery cannot be blocked until it is reassigned or finished (BR17): 409.
// The rider's row is locked first. claim_order checks the rider with a locking read, so a
// claim at the same moment either finishes before this (and is counted below) or waits and
// then sees BLOCKED (test "blocking a rider while that rider claims").
export async function setRiderStatus(riderId, { status, reason }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [[rider]] = await conn.query(
      "SELECT user_id FROM users WHERE user_id = ? AND role = 'RIDER' FOR UPDATE",
      [riderId]
    );
    if (!rider) throw new AppError(404, 'ERR_NOT_FOUND', 'Rider not found');

    if (status === 'BLOCKED') {
      const [[{ open }]] = await conn.query(
        `SELECT COUNT(*) AS open FROM deliveries
         WHERE rider_id = ? AND delivery_status IN ('ASSIGNED','PICKED_UP') FOR SHARE`,
        [riderId]
      );
      if (open > 0) {
        throw new AppError(
          409,
          'ERR_IN_USE',
          `This rider has ${open} open deliver${open === 1 ? 'y' : 'ies'}. Reassign or finish ${
            open === 1 ? 'it' : 'them'
          } first.`
        );
      }
      await conn.query(
        "UPDATE users SET status = 'BLOCKED', blocked_at = NOW(), blocked_reason = ? WHERE user_id = ?",
        [reason, riderId]
      );
    } else {
      await conn.query(
        "UPDATE users SET status = 'ACTIVE', blocked_at = NULL, blocked_reason = NULL WHERE user_id = ?",
        [riderId]
      );
    }
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  return getRider(riderId);
}
