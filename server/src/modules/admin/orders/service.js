// Admin orders (F47, spec 10.9, 5.2-5.5). Every change goes through its stored procedure, so
// the order, delivery and payment can never disagree; this file only reads, calls the
// procedure, and says which actions make sense for the order right now.
import { pool } from '../../../db.js';
import { AppError } from '../../../utils/appError.js';
import { offsetOf, pageOf } from '../../../utils/pagination.js';
import { callProcedure } from '../../../utils/procedures.js';

const SLOT_COLUMNS = `DATE_FORMAT(slot_date, '%Y-%m-%d') AS slot_date,
  TIME_FORMAT(start_time, '%H:%i') AS start_time, TIME_FORMAT(end_time, '%H:%i') AS end_time`;

// Moves slot_date / start_time / end_time into slot: {date, start_time, end_time}.
const withSlot = ({ slot_date: date, start_time, end_time, ...row }) => ({
  ...row,
  slot: { date, start_time, end_time },
});

// GET /orders: the admin table, from v_order_summary, newest first.
export async function listOrders({ status, from, to, slot_id, hostel_id, q, page, page_size }) {
  const where = ['TRUE'];
  const params = [];
  if (status) {
    where.push('order_status = ?');
    params.push(status);
  }
  if (from) {
    where.push('placed_at >= ?');
    params.push(`${from} 00:00:00`);
  }
  if (to) {
    where.push('placed_at < DATE_ADD(?, INTERVAL 1 DAY)');
    params.push(to);
  }
  if (slot_id) {
    where.push('slot_id = ?');
    params.push(slot_id);
  }
  if (hostel_id) {
    where.push('hostel_id = ?');
    params.push(hostel_id);
  }
  if (q) {
    // An order number, or part of the customer's name or email.
    const like = `%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    if (/^#?\d+$/.test(q)) {
      where.push('(order_id = ? OR customer_name LIKE ? OR customer_email LIKE ?)');
      params.push(Number(q.replace('#', '')), like, like);
    } else {
      where.push('(customer_name LIKE ? OR customer_email LIKE ?)');
      params.push(like, like);
    }
  }
  const whereSql = where.join(' AND ');
  const [rows] = await pool.query(
    `SELECT order_id, customer_name, customer_email, placed_at, order_status, total_amount,
            item_count, delivery_type, hostel_name, block_or_wing, room_no, house_no,
            street_area, city, ${SLOT_COLUMNS}, payment_status, delivery_status, rider_name
     FROM v_order_summary WHERE ${whereSql}
     ORDER BY placed_at DESC, order_id DESC LIMIT ? OFFSET ?`,
    [...params, page_size, offsetOf({ page, page_size })]
  );
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM v_order_summary WHERE ${whereSql}`,
    params
  );
  return pageOf(rows.map(withSlot), total, { page, page_size });
}

const OPEN = ['ASSIGNED', 'PICKED_UP'];

// The actions that are valid now (spec 5.2): the page shows only these buttons. The
// procedures check the same rules again, so a stale page can never do a wrong change.
function actionsFor(status, deliveries, slotOpen) {
  const active = deliveries.find((d) => OPEN.includes(d.delivery_status));
  const last = deliveries[deliveries.length - 1];
  const early = ['PLACED', 'CONFIRMED', 'PACKED'].includes(status);
  return {
    can_confirm: status === 'PLACED',
    can_pack: status === 'CONFIRMED',
    can_cancel: early && !active,
    can_assign: status === 'PACKED' && active?.delivery_status !== 'PICKED_UP',
    // D73: the customer's slot stays, unless the delivery could not happen in it.
    can_reschedule: early && !active && (!slotOpen || last?.delivery_status === 'FAILED'),
    can_admin_complete: status === 'OUT_FOR_DELIVERY' && active?.delivery_status === 'PICKED_UP',
    // F36: the last attempt failed and nobody holds the order now.
    needs_action: status === 'PACKED' && !active && last?.delivery_status === 'FAILED',
  };
}

// GET /orders/:id: everything about one order, for the admin.
export async function getOrder(orderId) {
  const [[order]] = await pool.query(
    `SELECT o.order_id, o.order_status, o.placed_at, o.total_amount, o.whatsapp_number,
            o.delivery_type, o.hostel_id, h.hostel_name, o.block_or_wing, o.room_no,
            o.house_no, o.street_area, o.city, o.landmark, o.customer_note,
            o.user_id, u.full_name AS customer_name, u.email AS customer_email,
            u.phone AS customer_phone, u.status AS customer_status,
            o.slot_id, ${SLOT_COLUMNS},
            s.is_active AND TIMESTAMP(s.slot_date, s.start_time) > NOW() AS slot_open,
            p.status AS payment_status, p.amount AS payment_amount, p.collected_at,
            cu.full_name AS collected_by_name
     FROM orders o
     JOIN users u ON u.user_id = o.user_id
     JOIN delivery_slots s ON s.slot_id = o.slot_id
     JOIN payments p ON p.order_id = o.order_id
     LEFT JOIN hostels h ON h.hostel_id = o.hostel_id
     LEFT JOIN users cu ON cu.user_id = p.collected_by
     WHERE o.order_id = ?`,
    [orderId]
  );
  if (!order) throw new AppError(404, 'ERR_NOT_FOUND', 'Order not found');

  const [items] = await pool.query(
    `SELECT oi.order_item_id, oi.product_id, pr.product_name, pr.image_url, pr.unit,
            oi.quantity, oi.unit_price, oi.line_total
     FROM order_items oi JOIN products pr ON pr.product_id = oi.product_id
     WHERE oi.order_id = ? ORDER BY oi.order_item_id`,
    [orderId]
  );
  // F50 audit trail: who changed what, with names.
  const [history] = await pool.query(
    `SELECT h.status, h.changed_at, u.full_name AS changed_by_name, u.role AS changed_by_role
     FROM order_status_history h JOIN users u ON u.user_id = h.changed_by
     WHERE h.order_id = ? ORDER BY h.changed_at, h.history_id`,
    [orderId]
  );
  // Every delivery attempt, FAILED ones too (they are kept for rider statistics).
  const [deliveries] = await pool.query(
    `SELECT d.delivery_id, d.rider_id, ru.full_name AS rider_name, ru.phone AS rider_phone,
            d.delivery_status, d.assigned_at, d.picked_up_at, d.delivered_at, d.code_attempts,
            d.failure_reason, d.override_reason, d.delivery_code
     FROM deliveries d JOIN users ru ON ru.user_id = d.rider_id
     WHERE d.order_id = ? ORDER BY d.delivery_id`,
    [orderId]
  );

  // Moves to another slot: from where, to where, who and when (D73).
  const [slotChanges] = await pool.query(
    `SELECT c.changed_at, c.reason, c.seen_at, u.full_name AS changed_by_name,
            DATE_FORMAT(a.slot_date, '%Y-%m-%d') AS from_date,
            TIME_FORMAT(a.start_time, '%H:%i') AS from_start,
            TIME_FORMAT(a.end_time, '%H:%i') AS from_end,
            DATE_FORMAT(b.slot_date, '%Y-%m-%d') AS to_date,
            TIME_FORMAT(b.start_time, '%H:%i') AS to_start,
            TIME_FORMAT(b.end_time, '%H:%i') AS to_end
     FROM order_slot_changes c
     JOIN users u ON u.user_id = c.changed_by
     JOIN delivery_slots a ON a.slot_id = c.old_slot_id
     JOIN delivery_slots b ON b.slot_id = c.new_slot_id
     WHERE c.order_id = ? ORDER BY c.change_id`,
    [orderId]
  );

  // The admin sees the code of the delivery that is out now (spec 10.9 "incl. code").
  const outNow = deliveries.find((d) => d.delivery_status === 'PICKED_UP');
  const { slot_date: date, start_time, end_time, slot_open: slotOpen, ...rest } = order;
  return {
    ...rest,
    slot: { date, start_time, end_time },
    items,
    history,
    slot_changes: slotChanges.map((c) => ({
      changed_at: c.changed_at,
      changed_by_name: c.changed_by_name,
      reason: c.reason,
      seen_at: c.seen_at,
      from: { date: c.from_date, start_time: c.from_start, end_time: c.from_end },
      to: { date: c.to_date, start_time: c.to_start, end_time: c.to_end },
    })),
    deliveries: deliveries.map(({ delivery_code: _code, ...d }) => d),
    delivery_code: outNow?.delivery_code ?? null,
    ...actionsFor(order.order_status, deliveries, Boolean(slotOpen)),
  };
}

// POST /orders/:id/status {status: CONFIRMED | PACKED}
export async function setStatus(orderId, status, adminId) {
  await callProcedure('CALL admin_set_order_status(?, ?, ?)', [orderId, status, adminId]);
  return getOrder(orderId);
}

// POST /orders/:id/cancel: PLACED, CONFIRMED or PACKED with no rider holding it.
export async function cancel(orderId, adminId) {
  await callProcedure('CALL cancel_order(?, ?, TRUE)', [orderId, adminId]);
  return getOrder(orderId);
}

// POST /orders/:id/assign {rider_id, current_delivery_id}: assign, or reassign before pickup
// (spec 5.3). Refused if the order's delivery is not the one the admin saw (D72).
export async function assign(orderId, { rider_id: riderId, current_delivery_id: seen }, adminId) {
  await callProcedure(
    'CALL admin_assign_delivery(?, ?, ?, ?, @delivery_id)',
    [orderId, riderId, seen, adminId],
    ['delivery_id']
  );
  return getOrder(orderId);
}

// POST /orders/:id/reschedule {slot_id, reason}: another slot with room (spec 5.5), only after a
// failed delivery or when the customer's slot can no longer be used (D73). The customer gets
// a notification with the reason (D83).
export async function reschedule(orderId, { slot_id: slotId, reason }, adminId) {
  await callProcedure('CALL admin_reschedule_order(?, ?, ?, ?)', [
    orderId,
    slotId,
    reason,
    adminId,
  ]);
  return getOrder(orderId);
}

// POST /orders/:id/complete {reason}: the admin completes the delivery that is out without
// the code, with a reason of at least 10 characters (BR16, F35).
export async function complete(orderId, reason, adminId) {
  const [[order]] = await pool.query('SELECT order_id FROM orders WHERE order_id = ?', [orderId]);
  if (!order) throw new AppError(404, 'ERR_NOT_FOUND', 'Order not found');
  const [[delivery]] = await pool.query(
    "SELECT delivery_id FROM deliveries WHERE order_id = ? AND delivery_status = 'PICKED_UP'",
    [orderId]
  );
  if (!delivery) {
    throw new AppError(
      409,
      'ERR_BAD_TRANSITION',
      'Only an order that a rider has picked up can be completed'
    );
  }
  await callProcedure('CALL admin_complete_delivery(?, ?, ?)', [
    delivery.delivery_id,
    adminId,
    reason,
  ]);
  return getOrder(orderId);
}
