// Cash with riders (D84). A rider holds every COLLECTED payment that is not handed over yet
// (view v_rider_cash). The admin receives all of it at once through receive_rider_cash.
// The rider's own view of the same numbers is riderCash() below.
import { pool } from '../../../db.js';
import { AppError } from '../../../utils/appError.js';
import { callProcedure } from '../../../utils/procedures.js';

// The payments a rider still holds, oldest first.
async function heldPayments(riderId) {
  const [rows] = await pool.query(
    `SELECT p.order_id, p.amount, p.collected_at
     FROM payments p
     WHERE p.collected_by = ? AND p.status = 'COLLECTED' AND p.handover_id IS NULL
     ORDER BY p.collected_at, p.order_id`,
    [riderId]
  );
  return rows;
}

// Handovers, newest first, with the admin who received them.
async function handovers(where, params, limit) {
  const [rows] = await pool.query(
    `SELECT h.handover_id, h.rider_id, ru.full_name AS rider_name, h.amount, h.orders_count,
            h.received_at, a.full_name AS received_by_name
     FROM cash_handovers h
     JOIN users ru ON ru.user_id = h.rider_id
     JOIN users a  ON a.user_id = h.received_by
     WHERE ${where}
     ORDER BY h.received_at DESC, h.handover_id DESC LIMIT ?`,
    [...params, limit]
  );
  return rows;
}

// GET /api/admin/cash: every rider's numbers (most held first) and the last 30 days of handovers.
export async function cashOverview() {
  const [riders] = await pool.query(
    `SELECT rider_id, rider_name, phone, account_status, collected_orders, collected_total,
            handed_over_total, holding_orders, holding_amount, holding_since,
            holding_since < CURDATE() AS held_overnight
     FROM v_rider_cash
     ORDER BY holding_amount DESC, rider_name`
  );
  const [[today]] = await pool.query(
    `SELECT COALESCE(SUM(amount), 0) AS amount, COUNT(*) AS count
     FROM cash_handovers WHERE received_at >= CURDATE()`
  );
  return {
    riders: riders.map((r) => ({ ...r, held_overnight: Boolean(r.held_overnight) })),
    received_today: today,
    recent: await handovers('h.received_at >= CURDATE() - INTERVAL 30 DAY', [], 200),
  };
}

// GET /api/admin/cash/riders/:id: what one rider holds, order by order, and their handovers.
export async function riderCashDetail(riderId) {
  const [[rider]] = await pool.query('SELECT * FROM v_rider_cash WHERE rider_id = ?', [riderId]);
  if (!rider) throw new AppError(404, 'ERR_NOT_FOUND', 'Rider not found');
  return {
    ...rider,
    held: await heldPayments(riderId),
    handovers: await handovers('h.rider_id = ?', [riderId], 100),
  };
}

// POST /api/admin/cash/riders/:id/receive {expected_amount}
export async function receiveCash(riderId, expectedAmount, adminId) {
  const { handover_id: handoverId } = await callProcedure(
    'CALL receive_rider_cash(?, ?, ?, @handover_id)',
    [riderId, expectedAmount, adminId],
    ['handover_id']
  );
  const [[handover]] = await pool.query(
    'SELECT handover_id, rider_id, amount, orders_count, received_at FROM cash_handovers WHERE handover_id = ?',
    [handoverId]
  );
  return handover;
}

// GET /api/rider/me/cash: the rider's side. Holding now, handed over today and in total,
// collected in total, and every handover.
export async function riderCash(riderId) {
  const [[totals]] = await pool.query(
    `SELECT collected_orders, collected_total, handed_over_total, holding_orders, holding_amount,
            holding_since,
            (SELECT COALESCE(SUM(amount), 0) FROM cash_handovers
             WHERE rider_id = ? AND received_at >= CURDATE()) AS handed_over_today
     FROM v_rider_cash WHERE rider_id = ?`,
    [riderId, riderId]
  );
  return {
    ...totals,
    held: await heldPayments(riderId),
    handovers: await handovers('h.rider_id = ?', [riderId], 100),
  };
}
