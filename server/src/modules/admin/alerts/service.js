// Admin notification panel data (F43, spec 10.9 GET /alerts): low-stock products
// (v_low_stock), PLACED orders waiting for confirmation, and PACKED orders whose last
// delivery FAILED (v_failed_needing_action), customers waiting for a password reset (D81), and
// riders still holding cash from an earlier day (v_rider_cash, D84).
// The dashboard lists them; the bell shows the count.
import { pool } from '../../../db.js';

export async function getAlerts() {
  const [lowStock] = await pool.query(
    'SELECT product_id, product_name, unit, stock_qty, low_stock_threshold, low_stock_since FROM v_low_stock'
  );
  const [[{ count: newOrdersCount }]] = await pool.query(
    "SELECT COUNT(*) AS count FROM orders WHERE order_status = 'PLACED'"
  );
  // The oldest waiting first: they need confirming first.
  const [newOrders] = await pool.query(
    `SELECT o.order_id, o.placed_at, u.full_name AS customer_name, o.total_amount
     FROM orders o JOIN users u ON u.user_id = o.user_id
     WHERE o.order_status = 'PLACED' ORDER BY o.placed_at, o.order_id LIMIT 10`
  );
  const [failed] = await pool.query(
    `SELECT f.order_id, f.failed_delivery_id, f.rider_name, f.failure_reason, f.picked_up_at,
            DATE_FORMAT(s.slot_date, '%Y-%m-%d') AS slot_date,
            TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(s.end_time, '%H:%i') AS end_time
     FROM v_failed_needing_action f JOIN delivery_slots s ON s.slot_id = f.slot_id
     ORDER BY f.order_id`
  );
  const [resetRequests] = await pool.query(
    `SELECT r.request_id, r.requested_at, u.full_name, u.role
     FROM password_reset_requests r JOIN users u ON u.user_id = r.user_id
     WHERE r.status = 'PENDING' AND r.expires_at > NOW()
     ORDER BY r.requested_at, r.request_id`
  );
  // Riders still holding cash collected before today (D84).
  const [cashHeld] = await pool.query(
    `SELECT rider_id, rider_name, holding_amount, holding_orders, holding_since
     FROM v_rider_cash WHERE holding_since < CURDATE() ORDER BY holding_since`
  );
  return {
    cash_held: cashHeld,
    low_stock: lowStock,
    new_orders_count: newOrdersCount,
    new_orders: newOrders,
    failed_deliveries: failed.map(({ slot_date: date, start_time, end_time, ...row }) => ({
      ...row,
      slot: { date, start_time, end_time },
    })),
    reset_requests: resetRequests,
    count:
      lowStock.length + newOrdersCount + failed.length + resetRequests.length + cashHeld.length,
  };
}
