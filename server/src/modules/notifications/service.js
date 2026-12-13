// The customer's notifications (D83): the store moved an order to another delivery slot.
// They are the rows of order_slot_changes, read through the view v_customer_notifications.
import { pool } from '../../db.js';

const SHOWN = 20; // the newest ones are enough for the bell

// GET /me/notifications: { unseen, data: [{ change_id, order_id, reason, changed_at, seen, from, to }] }
export async function listNotifications(userId) {
  const [[{ unseen }]] = await pool.query(
    'SELECT COUNT(*) AS unseen FROM v_customer_notifications WHERE user_id = ? AND seen_at IS NULL',
    [userId]
  );
  const [rows] = await pool.query(
    `SELECT change_id, order_id, reason, changed_at, seen_at,
            DATE_FORMAT(old_date, '%Y-%m-%d') AS old_date,
            TIME_FORMAT(old_start, '%H:%i') AS old_start, TIME_FORMAT(old_end, '%H:%i') AS old_end,
            DATE_FORMAT(new_date, '%Y-%m-%d') AS new_date,
            TIME_FORMAT(new_start, '%H:%i') AS new_start, TIME_FORMAT(new_end, '%H:%i') AS new_end
     FROM v_customer_notifications WHERE user_id = ? ORDER BY change_id DESC LIMIT ?`,
    [userId, SHOWN]
  );
  return {
    unseen,
    data: rows.map((n) => ({
      change_id: n.change_id,
      order_id: n.order_id,
      reason: n.reason,
      changed_at: n.changed_at,
      seen: n.seen_at !== null,
      from: { date: n.old_date, start_time: n.old_start, end_time: n.old_end },
      to: { date: n.new_date, start_time: n.new_start, end_time: n.new_end },
    })),
  };
}

// POST /me/notifications/seen {up_to}: only this customer's own orders.
export async function markSeen(userId, upTo) {
  await pool.query(
    `UPDATE order_slot_changes c JOIN orders o ON o.order_id = c.order_id
     SET c.seen_at = NOW()
     WHERE o.user_id = ? AND c.change_id <= ? AND c.seen_at IS NULL`,
    [userId, upTo]
  );
}
