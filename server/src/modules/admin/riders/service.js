// Admin: riders (F46, spec 10.9): list, create with a temporary password, edit, block.
import bcrypt from 'bcryptjs';
import { pool } from '../../../db.js';
import { AppError } from '../../../utils/appError.js';
import { inTransaction, setAccountStatus } from '../accountStatus.js';

const BCRYPT_COST = 12; // BR13

const RIDER_COLUMNS = `u.user_id AS rider_id, u.full_name, u.email, u.phone, u.status,
  u.blocked_reason, r.vehicle_type, r.is_available,
  (SELECT COUNT(*) FROM deliveries d
   WHERE d.rider_id = u.user_id AND d.delivery_status IN ('ASSIGNED','PICKED_UP')) AS open_deliveries`;

const toRider = (row) => ({ ...row, is_available: Boolean(row.is_available) });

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

// POST /riders: the only way a rider account is created (spec 2.4). The rider must choose a
// new password at the first login (F04).
export async function createRider({ full_name, email, phone, vehicle_type, temp_password }) {
  const hash = await bcrypt.hash(temp_password, BCRYPT_COST);
  const riderId = await inTransaction(async (conn) => {
    const [user] = await conn.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role, user_type, must_change_password)
       VALUES (?, ?, ?, ?, 'RIDER', 'STAFF', TRUE)`,
      [full_name, email, phone, hash]
    );
    await conn.query('INSERT INTO riders (rider_id, vehicle_type) VALUES (?, ?)', [
      user.insertId,
      vehicle_type ?? null,
    ]);
    return user.insertId;
  });
  return getRider(riderId);
}

// PATCH /riders/:id
export async function updateRider(riderId, { full_name, phone, vehicle_type }) {
  await getRider(riderId); // 404 if not a rider
  await pool.query(
    `UPDATE users u JOIN riders r ON r.rider_id = u.user_id
     SET u.full_name = COALESCE(?, u.full_name), u.phone = COALESCE(?, u.phone),
         r.vehicle_type = IF(?, ?, r.vehicle_type)
     WHERE u.user_id = ?`,
    [full_name ?? null, phone ?? null, vehicle_type !== undefined, vehicle_type ?? null, riderId]
  );
  return getRider(riderId);
}

// POST /riders/:id/status {status, reason?}
export async function setRiderStatus(riderId, change) {
  await setAccountStatus(riderId, change, { role: 'RIDER' });
  return getRider(riderId);
}
