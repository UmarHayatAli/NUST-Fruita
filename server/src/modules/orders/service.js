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
    throw new AppError(
      409,
      'ERR_STORE_CLOSED',
      'The store is not taking orders right now. Please try again later.'
    );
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
