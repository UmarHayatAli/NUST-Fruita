// Admin: delivery slots (spec 10.9 GET /slots?from&to, with the used count). Phase 5 uses it
// for the "Reschedule" picker; adding, editing and copying slots come in Phase 6.
import { pool } from '../../../db.js';

// Default range: today and the next 13 days.
export async function listSlots({ from, to }) {
  const [rows] = await pool.query(
    `SELECT s.slot_id, DATE_FORMAT(s.slot_date, '%Y-%m-%d') AS date,
            TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(s.end_time, '%H:%i') AS end_time,
            s.max_orders, s.is_active,
            (SELECT COUNT(*) FROM orders o
             WHERE o.slot_id = s.slot_id AND o.order_status <> 'CANCELLED') AS used_count,
            TIMESTAMP(s.slot_date, s.start_time) > NOW() AS is_future
     FROM delivery_slots s
     WHERE s.slot_date BETWEEN COALESCE(?, CURDATE()) AND COALESCE(?, CURDATE() + INTERVAL 13 DAY)
     ORDER BY s.slot_date, s.start_time`,
    [from ?? null, to ?? null]
  );
  return rows.map((row) => ({
    ...row,
    is_active: Boolean(row.is_active),
    is_future: Boolean(row.is_future),
    remaining: row.max_orders - row.used_count,
  }));
}
