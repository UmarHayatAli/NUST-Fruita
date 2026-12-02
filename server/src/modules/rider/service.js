// Rider portal (F32-F36, F52, spec 10.8). Every change goes through its stored procedure,
// which also checks that the delivery belongs to this rider.
// BR16: the delivery code is NEVER selected here, so no rider reply can contain it.
import { pool } from '../../db.js';
import { AppError } from '../../utils/appError.js';
import { callProcedure } from '../../utils/procedures.js';

const SLOT_COLUMNS = `DATE_FORMAT(s.slot_date, '%Y-%m-%d') AS slot_date,
  TIME_FORMAT(s.start_time, '%H:%i') AS start_time, TIME_FORMAT(s.end_time, '%H:%i') AS end_time`;

const withSlot = ({ slot_date: date, start_time, end_time, ...row }) => ({
  ...row,
  slot: { date, start_time, end_time },
});

// GET /rider/available: PACKED orders nobody holds, earliest slot first. Only the area is
// shown: no name, phone, room or house number until the order is claimed.
export async function availableOrders() {
  const [rows] = await pool.query(
    `SELECT o.order_id, ${SLOT_COLUMNS}, o.delivery_type, h.hostel_name, o.block_or_wing,
            IF(o.delivery_type = 'HOME', o.street_area, NULL) AS area, o.total_amount,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.order_id) AS item_count
     FROM orders o
     JOIN delivery_slots s ON s.slot_id = o.slot_id
     LEFT JOIN hostels h ON h.hostel_id = o.hostel_id
     WHERE o.order_status = 'PACKED'
       AND NOT EXISTS (SELECT 1 FROM deliveries d
                       WHERE d.order_id = o.order_id AND d.delivery_status <> 'FAILED')
     ORDER BY s.slot_date, s.start_time, o.order_id`
  );
  return rows.map(withSlot);
}

// POST /rider/orders/:id/claim
export async function claimOrder(riderId, orderId) {
  return callProcedure('CALL claim_order(?, ?, @delivery_id)', [orderId, riderId], ['delivery_id']);
}

const STATUSES = { active: ['ASSIGNED', 'PICKED_UP'], done: ['DELIVERED', 'FAILED'] };

// Once a delivery is finished the rider no longer needs the customer's contact details.
const finished = (d) => ({
  delivery_id: d.delivery_id,
  order_id: d.order_id,
  delivery_status: d.delivery_status,
  assigned_at: d.assigned_at,
  picked_up_at: d.picked_up_at,
  delivered_at: d.delivered_at,
  failure_reason: d.failure_reason,
  slot: d.slot,
  total_amount: d.total_amount,
});

async function findDeliveries(riderId, where, params) {
  const [rows] = await pool.query(
    `SELECT d.delivery_id, d.order_id, d.delivery_status, d.assigned_at, d.picked_up_at,
            d.delivered_at, d.failure_reason, 5 - d.code_attempts AS attempts_left,
            ${SLOT_COLUMNS}, u.full_name AS customer_name, u.phone AS customer_phone,
            o.whatsapp_number, o.delivery_type, h.hostel_name, o.block_or_wing, o.room_no,
            o.house_no, o.street_area, o.city, o.landmark, o.customer_note, o.total_amount
     FROM deliveries d
     JOIN orders o ON o.order_id = d.order_id
     JOIN users u ON u.user_id = o.user_id
     JOIN delivery_slots s ON s.slot_id = o.slot_id
     LEFT JOIN hostels h ON h.hostel_id = o.hostel_id
     WHERE d.rider_id = ? AND ${where}`,
    [riderId, ...params]
  );
  if (rows.length === 0) return [];
  const [items] = await pool.query(
    `SELECT oi.order_id, p.product_name, p.unit, oi.quantity
     FROM order_items oi JOIN products p ON p.product_id = oi.product_id
     WHERE oi.order_id IN (?) ORDER BY oi.order_item_id`,
    [rows.map((r) => r.order_id)]
  );
  return rows.map(withSlot).map((d) =>
    STATUSES.done.includes(d.delivery_status)
      ? finished(d)
      : {
          ...d,
          items: items
            .filter((i) => i.order_id === d.order_id)
            .map(({ order_id: _order, ...item }) => item),
        }
  );
}

// GET /rider/deliveries?status=active|done
export async function listDeliveries(riderId, status) {
  const order =
    status === 'active'
      ? 'ORDER BY s.slot_date, s.start_time, d.delivery_id'
      : 'ORDER BY d.delivery_id DESC LIMIT 100';
  return findDeliveries(riderId, `d.delivery_status IN (?) ${order}`, [STATUSES[status]]);
}

async function getDelivery(riderId, deliveryId) {
  const [delivery] = await findDeliveries(riderId, 'd.delivery_id = ?', [deliveryId]);
  if (!delivery) throw new AppError(404, 'ERR_NOT_FOUND', 'Delivery not found');
  return delivery;
}

// POST /rider/deliveries/:id/pickup
export async function pickUp(riderId, deliveryId) {
  await callProcedure('CALL start_delivery(?, ?)', [deliveryId, riderId]);
  return getDelivery(riderId, deliveryId);
}

// POST /rider/deliveries/:id/complete: {result: OK | WRONG_CODE | LOCKED, attempts_left}.
// A wrong code is a normal answer (200), not an error: the attempt has been saved.
export async function complete(riderId, deliveryId, code) {
  return callProcedure(
    'CALL complete_delivery(?, ?, ?, @result, @attempts_left)',
    [deliveryId, riderId, code],
    ['result', 'attempts_left']
  );
}

// POST /rider/deliveries/:id/fail
export async function fail(riderId, deliveryId, reason) {
  await callProcedure('CALL fail_delivery(?, ?, ?)', [deliveryId, riderId, reason]);
  return getDelivery(riderId, deliveryId);
}

// GET /rider/me: the state of the availability switch.
export async function getMe(riderId) {
  const [[row]] = await pool.query('SELECT is_available FROM riders WHERE rider_id = ?', [riderId]);
  return { is_available: Boolean(row?.is_available) };
}

// PATCH /rider/me
export async function setAvailability(riderId, isAvailable) {
  await pool.query('UPDATE riders SET is_available = ? WHERE rider_id = ?', [isAvailable, riderId]);
}

// GET /rider/me/stats?from&to (both optional). Delivered counts on its delivered date, failed
// on its pickup date (a FAILED row has no other time), cash on the date it was collected.
export async function getStats(riderId, { from, to }) {
  const range = (column) =>
    `(? IS NULL OR ${column} >= ?) AND (? IS NULL OR ${column} < DATE_ADD(?, INTERVAL 1 DAY))`;
  const bounds = [from ?? null, from ?? null, to ?? null, to ?? null];
  const [[stats]] = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM v_rider_deliveries
        WHERE rider_id = ? AND delivery_status = 'DELIVERED' AND ${range('delivered_at')}) AS delivered,
       (SELECT COUNT(*) FROM v_rider_deliveries
        WHERE rider_id = ? AND delivery_status = 'FAILED' AND ${range('picked_up_at')}) AS failed,
       (SELECT COALESCE(SUM(amount), 0) FROM payments
        WHERE collected_by = ? AND status = 'COLLECTED' AND ${range('collected_at')}) AS cash_collected`,
    [riderId, ...bounds, riderId, ...bounds, riderId, ...bounds]
  );
  return stats;
}
