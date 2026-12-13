// Checkout (F17, F19, F21, spec 10.7). All the rules of placing an order live in the stored
// procedure place_order (one transaction: re-check stock and slot, copy prices and address,
// reduce stock, create the payment, empty the cart). This file only checks that the store is
// open, calls the procedure and returns the new order id.
import { pool } from '../../db.js';
import { AppError } from '../../utils/appError.js';

// GET /orders/slots: v_available_slots (active, starts in the future, not full), grouped by
// date: [{ date: '2026-12-02', slots: [{ slot_id, start_time: '16:00', end_time, remaining }] }]
export async function availableSlots() {
  const [rows] = await pool.query(
    `SELECT slot_id, DATE_FORMAT(slot_date, '%Y-%m-%d') AS date,
            TIME_FORMAT(start_time, '%H:%i') AS start_time, TIME_FORMAT(end_time, '%H:%i') AS end_time,
            CAST(remaining AS SIGNED) AS remaining
     FROM v_available_slots ORDER BY slot_date, start_time`
  );
  const days = new Map();
  for (const { date, ...slot } of rows) {
    if (!days.has(date)) days.set(date, { date, slots: [] });
    days.get(date).slots.push(slot);
  }
  return [...days.values()];
}

async function storeIsOpen() {
  const [[row]] = await pool.query(
    "SELECT setting_value FROM site_settings WHERE setting_key = 'store_open'"
  );
  return row?.setting_value !== 'false';
}

// POST /orders: 201 { order_id }. Any failure inside place_order rolls everything back and
// comes out as its ERR_ code (stock, slot full, inactive product, ...), see utils/dbErrors.js.
export async function placeOrder(userId, data) {
  if (!(await storeIsOpen())) {
    throw new AppError(409, 'ERR_STORE_CLOSED', 'Ordering is paused. Please try again later.');
  }
  const conn = await pool.getConnection();
  try {
    await conn.query('CALL place_order(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, @order_id)', [
      userId,
      data.slot_id,
      data.whatsapp_number,
      data.delivery_type,
      data.hostel_id,
      data.block_or_wing,
      data.room_no,
      data.house_no,
      data.street_area,
      data.city,
      data.landmark,
      data.customer_note,
    ]);
    // @order_id belongs to this connection, so it is read on the same one.
    const [[{ order_id: orderId }]] = await conn.query('SELECT @order_id AS order_id');
    return { order_id: orderId };
  } finally {
    conn.release();
  }
}

// ---------------------------------------------------------------------------------------
// The customer's own orders (F23, F24, F25, spec 10.7). Another customer's order id always
// answers 404, so ids cannot be probed (spec 11).
// ---------------------------------------------------------------------------------------

const FINAL = ['DELIVERED', 'CANCELLED'];

// GET /orders: newest first, {data: [{order_id, placed_at, total_amount, order_status,
// item_count, slot: {date, start_time, end_time}}], page, page_size, total}
export async function listOrders(userId, { page, page_size }) {
  const [rows] = await pool.query(
    `SELECT o.order_id, o.placed_at, o.total_amount, o.order_status,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.order_id) AS item_count,
            DATE_FORMAT(s.slot_date, '%Y-%m-%d') AS slot_date,
            TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(s.end_time, '%H:%i') AS end_time
     FROM orders o JOIN delivery_slots s ON s.slot_id = o.slot_id
     WHERE o.user_id = ?
     ORDER BY o.placed_at DESC, o.order_id DESC LIMIT ? OFFSET ?`,
    [userId, page_size, (page - 1) * page_size]
  );
  const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM orders WHERE user_id = ?', [
    userId,
  ]);
  const data = rows.map(({ slot_date: date, start_time, end_time, ...order }) => ({
    ...order,
    slot: { date, start_time, end_time },
  }));
  return { data, page, page_size, total };
}

// GET /orders/:id: everything the order page shows. The delivery code is included only
// while the order is OUT_FOR_DELIVERY (the customer reads it to the rider, F34); the rider's
// first name once a rider holds the order.
export async function getOrder(userId, orderId) {
  const [[order]] = await pool.query(
    `SELECT o.order_id, o.order_status, o.placed_at, o.total_amount, o.whatsapp_number,
            o.delivery_type, o.hostel_id, h.hostel_name, o.block_or_wing, o.room_no, o.house_no,
            o.street_area, o.city, o.landmark, o.customer_note,
            DATE_FORMAT(s.slot_date, '%Y-%m-%d') AS slot_date,
            TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(s.end_time, '%H:%i') AS end_time,
            p.status AS payment_status, p.collected_at
     FROM orders o
     JOIN delivery_slots s ON s.slot_id = o.slot_id
     JOIN payments p ON p.order_id = o.order_id
     LEFT JOIN hostels h ON h.hostel_id = o.hostel_id
     WHERE o.order_id = ? AND o.user_id = ?`,
    [orderId, userId]
  );
  if (!order) throw new AppError(404, 'ERR_NOT_FOUND', 'Order not found');

  const [items] = await pool.query(
    `SELECT oi.order_item_id, oi.product_id, pr.product_name, pr.image_url, pr.unit,
            oi.quantity, oi.unit_price, oi.line_total, r.review_id
     FROM order_items oi
     JOIN products pr ON pr.product_id = oi.product_id
     LEFT JOIN reviews r ON r.order_item_id = oi.order_item_id
     WHERE oi.order_id = ? ORDER BY oi.order_item_id`,
    [orderId]
  );
  // The timeline says who made each change by role ("You", "The store", "Your rider"),
  // not by name: staff names are not shown to customers.
  const [history] = await pool.query(
    `SELECT h.status, h.changed_at, IF(h.changed_by = ?, 'YOU', u.role) AS changed_by
     FROM order_status_history h JOIN users u ON u.user_id = h.changed_by
     WHERE h.order_id = ? ORDER BY h.changed_at, h.history_id`,
    [userId, orderId]
  );
  const [[delivery]] = await pool.query(
    `SELECT d.delivery_status, d.delivery_code, SUBSTRING_INDEX(u.full_name, ' ', 1) AS rider_first_name
     FROM deliveries d JOIN users u ON u.user_id = d.rider_id
     WHERE d.order_id = ? AND d.delivery_status <> 'FAILED'`,
    [orderId]
  );

  // If the store moved the order to another slot, the customer sees from which one, when
  // and why (the reason is NULL for moves made before V110).
  const [slotChanges] = await pool.query(
    `SELECT c.changed_at, c.reason, DATE_FORMAT(s.slot_date, '%Y-%m-%d') AS date,
            TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
            TIME_FORMAT(s.end_time, '%H:%i') AS end_time
     FROM order_slot_changes c JOIN delivery_slots s ON s.slot_id = c.old_slot_id
     WHERE c.order_id = ? ORDER BY c.change_id`,
    [orderId]
  );

  const { slot_date: date, start_time, end_time, ...rest } = order;
  return {
    ...rest,
    slot: { date, start_time, end_time },
    slot_changes: slotChanges.map(({ changed_at, reason, ...from }) => ({
      changed_at,
      reason,
      from,
    })),
    items,
    history,
    rider_first_name: delivery?.rider_first_name ?? null,
    delivery_code:
      order.order_status === 'OUT_FOR_DELIVERY' ? (delivery?.delivery_code ?? null) : null,
    can_cancel: ['PLACED', 'CONFIRMED'].includes(order.order_status),
    is_final: FINAL.includes(order.order_status),
  };
}

// POST /orders/:id/cancel: cancel_order with is_admin = FALSE. The procedure checks that the
// order is the customer's and still PLACED or CONFIRMED (BR3), puts the stock back and
// cancels the payment, all in one transaction (F25, T21, T22).
export async function cancelOrder(userId, orderId) {
  await pool.query('CALL cancel_order(?, ?, FALSE)', [orderId, userId]);
  return getOrder(userId, orderId);
}

// POST /orders/items/:id/review. Trigger trg_reviews_bi checks that the item is the customer's
// and delivered (BR9) and fills product_id (the 0 is never stored); the UNIQUE key allows one
// review per item (T33, T34).
export async function reviewItem(userId, orderItemId, { rating, comment }) {
  const [result] = await pool.query(
    'INSERT INTO reviews (order_item_id, user_id, product_id, rating, comment) VALUES (?, ?, 0, ?, ?)',
    [orderItemId, userId, rating, comment]
  );
  return { review_id: result.insertId };
}
