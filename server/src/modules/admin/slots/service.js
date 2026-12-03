// Admin: delivery slots (F44, spec 10.9): list with used count, add, edit, delete an unused slot,
// copy a week.
import { pool } from '../../../db.js';
import { AppError } from '../../../utils/appError.js';
import { inTransaction } from '../accountStatus.js';

const COLUMNS = `s.slot_id, DATE_FORMAT(s.slot_date, '%Y-%m-%d') AS date,
  TIME_FORMAT(s.start_time, '%H:%i') AS start_time, TIME_FORMAT(s.end_time, '%H:%i') AS end_time,
  s.max_orders, s.is_active,
  (SELECT COUNT(*) FROM orders o
   WHERE o.slot_id = s.slot_id AND o.order_status <> 'CANCELLED') AS used_count,
  TIMESTAMP(s.slot_date, s.start_time) > NOW() AS is_future`;

const toSlot = (row) => ({
  ...row,
  is_active: Boolean(row.is_active),
  is_future: Boolean(row.is_future),
  remaining: row.max_orders - row.used_count,
});

// GET /slots?from&to. Default range: today and the next 13 days.
export async function listSlots({ from, to }) {
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} FROM delivery_slots s
     WHERE s.slot_date BETWEEN COALESCE(?, CURDATE()) AND COALESCE(?, CURDATE() + INTERVAL 13 DAY)
     ORDER BY s.slot_date, s.start_time`,
    [from ?? null, to ?? null]
  );
  return rows.map(toSlot);
}

async function getSlot(slotId) {
  const [[row]] = await pool.query(`SELECT ${COLUMNS} FROM delivery_slots s WHERE s.slot_id = ?`, [
    slotId,
  ]);
  if (!row) throw new AppError(404, 'ERR_NOT_FOUND', 'Slot not found');
  return toSlot(row);
}

// POST /slots. Without a capacity, the default_slot_capacity setting is used (spec 9.7).
export async function createSlot({ date, start_time, end_time, max_orders }) {
  const [[{ future }]] = await pool.query('SELECT TIMESTAMP(?, ?) > NOW() AS future', [
    date,
    start_time,
  ]);
  if (!future) {
    throw new AppError(422, 'ERR_VALIDATION', 'The slot must start in the future', {
      field: 'start_time',
    });
  }
  const [[setting]] = await pool.query(
    "SELECT setting_value FROM site_settings WHERE setting_key = 'default_slot_capacity'"
  );
  const [result] = await pool.query(
    'INSERT INTO delivery_slots (slot_date, start_time, end_time, max_orders) VALUES (?, ?, ?, ?)',
    [date, start_time, end_time, max_orders ?? Number(setting?.setting_value ?? 30)]
  );
  return getSlot(result.insertId);
}

// PATCH /slots/:id {max_orders?, is_active?}. The capacity may not go below the orders already
// in the slot. The slot row is locked first: place_order locks the same row, so no order can
// slip in between the count and the change (BR6).
export async function updateSlot(slotId, { max_orders, is_active }) {
  await inTransaction(async (conn) => {
    const [[slot]] = await conn.query(
      'SELECT slot_id FROM delivery_slots WHERE slot_id = ? FOR UPDATE',
      [slotId]
    );
    if (!slot) throw new AppError(404, 'ERR_NOT_FOUND', 'Slot not found');
    if (max_orders !== undefined) {
      const [[{ used }]] = await conn.query(
        `SELECT COUNT(*) AS used FROM orders
         WHERE slot_id = ? AND order_status <> 'CANCELLED' FOR SHARE`,
        [slotId]
      );
      if (max_orders < used) {
        throw new AppError(
          409,
          'ERR_IN_USE',
          `This slot already has ${used} order${used === 1 ? '' : 's'}; the capacity cannot be lower.`,
          { field: 'max_orders' }
        );
      }
    }
    await conn.query(
      `UPDATE delivery_slots SET max_orders = COALESCE(?, max_orders),
              is_active = COALESCE(?, is_active) WHERE slot_id = ?`,
      [max_orders ?? null, is_active ?? null, slotId]
    );
  });
  return getSlot(slotId);
}

// DELETE /slots/:id (D79): only a slot that no order has ever used. Orders keep their slot for
// the records (cancelled ones too, and moves in order_slot_changes), so a used slot is switched
// off instead. The row is locked first, as place_order and admin_reschedule_order lock it, so no
// order can be placed into the slot between the check and the delete.
export async function deleteSlot(slotId) {
  await inTransaction(async (conn) => {
    const [[slot]] = await conn.query(
      'SELECT slot_id FROM delivery_slots WHERE slot_id = ? FOR UPDATE',
      [slotId]
    );
    if (!slot) throw new AppError(404, 'ERR_NOT_FOUND', 'Slot not found');
    const [[{ used }]] = await conn.query(
      `SELECT (SELECT COUNT(*) FROM orders WHERE slot_id = ?)
            + (SELECT COUNT(*) FROM order_slot_changes
               WHERE old_slot_id = ? OR new_slot_id = ?) AS used`,
      [slotId, slotId, slotId]
    );
    if (used > 0) {
      throw new AppError(
        409,
        'ERR_IN_USE',
        'Orders have used this slot, so it is kept for their records. Switch it off instead: customers can then no longer choose it.'
      );
    }
    await conn.query('DELETE FROM delivery_slots WHERE slot_id = ?', [slotId]);
  });
}

// POST /slots/copy-week: the same weekdays, times, capacities and on/off state. A start time
// that already exists in the target week, or that is already past, is skipped.
export async function copyWeek({ from_monday, to_monday }) {
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM delivery_slots
     WHERE slot_date BETWEEN ? AND DATE_ADD(?, INTERVAL 6 DAY)`,
    [from_monday, from_monday]
  );
  const [result] = await pool.query(
    `INSERT INTO delivery_slots (slot_date, start_time, end_time, max_orders, is_active)
     SELECT c.new_date, c.start_time, c.end_time, c.max_orders, c.is_active
     FROM (SELECT DATE_ADD(slot_date, INTERVAL DATEDIFF(?, ?) DAY) AS new_date,
                  start_time, end_time, max_orders, is_active
           FROM delivery_slots
           WHERE slot_date BETWEEN ? AND DATE_ADD(?, INTERVAL 6 DAY)) c
     WHERE TIMESTAMP(c.new_date, c.start_time) > NOW()
       AND NOT EXISTS (SELECT 1 FROM delivery_slots x
                       WHERE x.slot_date = c.new_date AND x.start_time = c.start_time)`,
    [to_monday, from_monday, from_monday, from_monday]
  );
  return { created: result.affectedRows, skipped: total - result.affectedRows };
}
