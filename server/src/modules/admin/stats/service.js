// Admin statistics (F49, F52, spec 10.10). Sales count only DELIVERED orders, on the date of
// their DELIVERED delivery (BR19, view v_delivered_orders). Every query here is also in
// docs/queries.sql with a comment, for the report.
import { pool } from '../../../db.js';
import { AppError } from '../../../utils/appError.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAYS = 731; // two years

// The asked range, or the last 30 days. "Today" is the database's (Pakistan time).
async function resolveRange({ from, to }) {
  const [[range]] = await pool.query(
    `SELECT DATE_FORMAT(COALESCE(?, CURDATE()), '%Y-%m-%d') AS \`to\`,
            DATE_FORMAT(COALESCE(?, COALESCE(?, CURDATE()) - INTERVAL 29 DAY), '%Y-%m-%d') AS \`from\``,
    [to ?? null, from ?? null, to ?? null]
  );
  const days = (Date.parse(range.to) - Date.parse(range.from)) / DAY_MS + 1;
  if (days < 1 || days > MAX_DAYS) {
    throw new AppError(422, 'ERR_VALIDATION', `Choose a range of 1 to ${MAX_DAYS} days`, {
      field: 'from',
    });
  }
  return range;
}

// A timestamp column inside the range, both days included.
const inRange = (column) => `${column} >= ? AND ${column} < DATE_ADD(?, INTERVAL 1 DAY)`;

// GET /sales/daily: days without sales are filled with zero.
export async function dailySales(query) {
  const { from, to } = await resolveRange(query);
  const [rows] = await pool.query(
    `SELECT DATE_FORMAT(delivered_at, '%Y-%m-%d') AS day, COUNT(*) AS orders_count,
            SUM(total_amount) AS revenue
     FROM v_delivered_orders WHERE ${inRange('delivered_at')} GROUP BY day`,
    [from, to]
  );
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const days = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += DAY_MS) {
    const day = new Date(t).toISOString().slice(0, 10);
    days.push(byDay.get(day) ?? { day, orders_count: 0, revenue: '0.00' });
  }
  return days;
}

// GET /sales/weekly: ISO weeks, Monday first.
export async function weeklySales(query) {
  const { from, to } = await resolveRange(query);
  const [rows] = await pool.query(
    `SELECT YEARWEEK(delivered_at, 1) AS year_week,
            DATE_FORMAT(MIN(DATE(delivered_at) - INTERVAL WEEKDAY(delivered_at) DAY), '%Y-%m-%d') AS first_day,
            COUNT(*) AS orders_count, SUM(total_amount) AS revenue
     FROM v_delivered_orders WHERE ${inRange('delivered_at')}
     GROUP BY year_week ORDER BY year_week`,
    [from, to]
  );
  return rows;
}

// GET /sales/monthly
export async function monthlySales(query) {
  const { from, to } = await resolveRange(query);
  const [rows] = await pool.query(
    `SELECT DATE_FORMAT(delivered_at, '%Y-%m') AS month, COUNT(*) AS orders_count,
            SUM(total_amount) AS revenue
     FROM v_delivered_orders WHERE ${inRange('delivered_at')} GROUP BY month ORDER BY month`,
    [from, to]
  );
  return rows;
}

// GET /top-products?limit=10: ordered by revenue, because quantities mix kg, dozens and pieces.
export async function topProducts({ limit, ...query }) {
  const { from, to } = await resolveRange(query);
  const [rows] = await pool.query(
    `SELECT p.product_id, p.product_name, p.unit, SUM(oi.quantity) AS total_qty,
            SUM(oi.line_total) AS revenue
     FROM v_delivered_orders v
     JOIN order_items oi ON oi.order_id = v.order_id
     JOIN products p ON p.product_id = oi.product_id
     WHERE ${inRange('v.delivered_at')}
     GROUP BY p.product_id, p.product_name, p.unit
     ORDER BY revenue DESC, p.product_name LIMIT ?`,
    [from, to, limit]
  );
  return rows;
}

// GET /orders-per-hostel
export async function ordersPerHostel(query) {
  const { from, to } = await resolveRange(query);
  const [rows] = await pool.query(
    `SELECT h.hostel_name, COUNT(*) AS orders_count, SUM(v.total_amount) AS revenue
     FROM v_delivered_orders v JOIN hostels h ON h.hostel_id = v.hostel_id
     WHERE ${inRange('v.delivered_at')}
     GROUP BY h.hostel_id, h.hostel_name ORDER BY orders_count DESC, h.hostel_name`,
    [from, to]
  );
  return rows;
}

// GET /riders: every rider. Each number counts on its own day, the same as the rider's own
// stats (D84): a delivery on the day it was delivered, a failure on its pickup day (a FAILED
// row has no other time), cash on the day it was collected.
export async function riderStats(query) {
  const { from, to } = await resolveRange(query);
  const [rows] = await pool.query(
    `SELECT u.user_id AS rider_id, u.full_name AS rider_name,
            (SELECT COUNT(*) FROM v_rider_deliveries v WHERE v.rider_id = r.rider_id
             AND v.delivery_status = 'DELIVERED' AND ${inRange('v.delivered_at')}) AS delivered,
            (SELECT COUNT(*) FROM v_rider_deliveries v WHERE v.rider_id = r.rider_id
             AND v.delivery_status = 'FAILED' AND ${inRange('v.picked_up_at')}) AS failed,
            (SELECT COALESCE(SUM(p.amount), 0) FROM payments p WHERE p.collected_by = r.rider_id
             AND p.status = 'COLLECTED' AND ${inRange('p.collected_at')}) AS cash_collected,
            (SELECT ROUND(AVG(v.minutes_to_deliver), 1) FROM v_rider_deliveries v
             WHERE v.rider_id = r.rider_id AND v.delivery_status = 'DELIVERED'
             AND ${inRange('v.delivered_at')}) AS avg_minutes
     FROM riders r
     JOIN users u ON u.user_id = r.rider_id
     ORDER BY delivered DESC, u.full_name`,
    [from, to, from, to, from, to, from, to]
  );
  return rows;
}

// GET /riders/:id/orders: that rider's delivered orders in the range.
export async function riderOrders(riderId, query) {
  const { from, to } = await resolveRange(query);
  const [[rider]] = await pool.query('SELECT rider_id FROM riders WHERE rider_id = ?', [riderId]);
  if (!rider) throw new AppError(404, 'ERR_NOT_FOUND', 'Rider not found');
  const [rows] = await pool.query(
    `SELECT order_id, delivered_at, total_amount, minutes_to_deliver
     FROM v_rider_deliveries
     WHERE rider_id = ? AND delivery_status = 'DELIVERED' AND ${inRange('delivered_at')}
     ORDER BY delivered_at DESC`,
    [riderId, from, to]
  );
  return rows;
}
