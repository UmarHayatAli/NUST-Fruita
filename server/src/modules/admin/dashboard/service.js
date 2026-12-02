// GET /api/admin/dashboard (spec 10.9): the key numbers. Orders today are counted when placed;
// revenue when delivered (BR19). Active riders: not blocked and on duty.
import { pool } from '../../../db.js';

export async function getDashboard() {
  const [[row]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM orders WHERE placed_at >= CURDATE()) AS orders_today,
       (SELECT COALESCE(SUM(total_amount), 0) FROM v_delivered_orders
        WHERE delivered_at >= CURDATE()) AS revenue_today,
       (SELECT COALESCE(SUM(total_amount), 0) FROM v_delivered_orders
        WHERE delivered_at >= DATE_FORMAT(CURDATE(), '%Y-%m-01')) AS revenue_month,
       (SELECT COUNT(*) FROM orders WHERE order_status = 'PLACED') AS placed_waiting,
       (SELECT COUNT(*) FROM users u JOIN riders r ON r.rider_id = u.user_id
        WHERE u.status = 'ACTIVE' AND r.is_available = TRUE) AS active_riders`
  );
  return row;
}
