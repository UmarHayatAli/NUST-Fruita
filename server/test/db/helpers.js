// Shared helpers for the database tests (spec 14, layer "Database").
// Every test file rebuilds the empty fruita_test database, then creates the small set of
// rows below. Tests connect as fruita_app, the same limited account the API uses.
import { expect } from 'vitest';
import mysql from 'mysql2/promise';
import { reset } from '../../../db/scripts/reset.js';

const TEST_DB = process.env.DB_NAME_TEST || 'fruita_test';

// Drops and rebuilds fruita_test from the migrations; demo data only when asked for.
export async function resetTestDb({ withSeed = false } = {}) {
  const log = console.log;
  console.log = () => {}; // keep the test output short
  try {
    await reset(TEST_DB, { withSeed });
  } finally {
    console.log = log;
  }
}

export async function connectApp() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_APP_USER,
    password: process.env.DB_APP_PASSWORD,
    database: TEST_DB,
    multipleStatements: false,
    timezone: '+05:00',
  });
  await conn.query("SET time_zone = '+05:00'");
  return conn;
}

// Turns a MySQL error into the code the tests compare against:
//   'ERR_STOCK' for our SIGNAL messages ('ERR_STOCK|Only 2 kg ...'),
//   the constraint name for a failed CHECK (error 3819), 'DUPLICATE' for error 1062.
export function errorCode(err) {
  if (err.sqlMessage?.includes('|')) return err.sqlMessage.split('|')[0];
  if (err.errno === 3819) return err.sqlMessage.match(/'([^']+)'/)[1];
  if (err.errno === 1062) return 'DUPLICATE';
  return `MYSQL_${err.errno}`;
}

// Awaits a query that must fail, and checks which error it failed with.
export async function expectDbError(promise, expected) {
  try {
    await promise;
  } catch (err) {
    expect(errorCode(err)).toBe(expected);
    return err;
  }
  throw new Error(`Expected the database to reject with ${expected}, but it succeeded`);
}

// One query, first row.
export async function one(conn, sql, params = []) {
  const [rows] = await conn.query(sql, params);
  return rows[0];
}

// The rows every test file starts with. Stock is high so tests do not run out by accident;
// tests that are about stock set their own levels.
export async function createFixtures(conn) {
  const user = async (name, role, extra = '') => {
    const [r] = await conn.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role${extra ? ', status, blocked_at, blocked_reason' : ''})
       VALUES (?, ?, '03001234567', 'not-a-real-hash', ?${extra})`,
      [name, `${name.toLowerCase().replace(/ /g, '.')}@test.local`, role]
    );
    return r.insertId;
  };
  const ids = {
    admin: await user('Admin', 'ADMIN'),
    ali: await user('Ali', 'CUSTOMER'),
    sara: await user('Sara', 'CUSTOMER'),
    rider1: await user('Rider One', 'RIDER'),
    rider2: await user('Rider Two', 'RIDER'),
    riderOff: await user('Rider Off', 'RIDER'),
    riderBlocked: await user('Rider Blocked', 'RIDER', ", 'BLOCKED', NOW(), 'Test block'"),
  };
  for (const [id, available] of [
    [ids.rider1, 1],
    [ids.rider2, 1],
    [ids.riderOff, 0],
    [ids.riderBlocked, 1],
  ]) {
    await conn.query('INSERT INTO riders (rider_id, vehicle_type, is_available) VALUES (?, ?, ?)', [
      id,
      'Motorbike',
      available,
    ]);
  }

  ids.hostel = (
    await conn.query("INSERT INTO hostels (hostel_name, gender_type) VALUES ('Ghazali', 'MALE')")
  )[0].insertId;
  ids.hostelOff = (
    await conn.query(
      "INSERT INTO hostels (hostel_name, gender_type, is_active) VALUES ('Liaquat', 'MALE', FALSE)"
    )
  )[0].insertId;

  ids.category = (
    await conn.query("INSERT INTO categories (category_name) VALUES ('Tropical')")
  )[0].insertId;
  const product = async (name, unit, price, stock) =>
    (
      await conn.query(
        'INSERT INTO products (category_id, product_name, unit, price, stock_qty) VALUES (?, ?, ?, ?, ?)',
        [ids.category, name, unit, price, stock]
      )
    )[0].insertId;
  ids.mango = await product('Mango', 'KG', 350, 1000);
  ids.kinnow = await product('Kinnow', 'DOZEN', 300, 1000);
  ids.kiwi = await product('Kiwi', 'PIECE', 90, 1000);

  const slot = async (dayOffset, start, end, capacity, active = true) =>
    (
      await conn.query(
        `INSERT INTO delivery_slots (slot_date, start_time, end_time, max_orders, is_active)
       VALUES (CURDATE() + INTERVAL ? DAY, ?, ?, ?, ?)`,
        [dayOffset, start, end, capacity, active]
      )
    )[0].insertId;
  ids.slot = await slot(1, '10:00', '12:00', 100);
  ids.slotSmall = await slot(1, '17:00', '19:00', 1);
  ids.slotPast = await slot(-1, '10:00', '12:00', 30);
  ids.slotOff = await slot(2, '10:00', '12:00', 30, false);
  ids.slotLater = await slot(3, '10:00', '12:00', 100);
  return ids;
}

// Puts items into the customer's cart (the cart row is created on first use, change C11).
export async function fillCart(conn, userId, items) {
  await conn.query(
    'INSERT INTO carts (user_id) VALUES (?) ON DUPLICATE KEY UPDATE cart_id = LAST_INSERT_ID(cart_id)',
    [userId]
  );
  const { cartId } = await one(conn, 'SELECT LAST_INSERT_ID() AS cartId');
  for (const [productId, quantity] of items) {
    await conn.query('INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)', [
      cartId,
      productId,
      quantity,
    ]);
  }
  return cartId;
}

// Calls place_order for a hostel delivery. Override any argument through `options`.
export async function placeOrder(
  conn,
  ids,
  { userId = ids.ali, slotId = ids.slot, whatsapp = '03001234567', hostelId = ids.hostel } = {}
) {
  await conn.query('CALL place_order(?,?,?,?,?,?,?,?,?,?,?,?,@order_id)', [
    userId,
    slotId,
    whatsapp,
    'HOSTEL',
    hostelId,
    'A',
    '12',
    null,
    null,
    null,
    null,
    null,
  ]);
  return (await one(conn, 'SELECT @order_id AS id')).id;
}

// Creates a fresh one-item order and moves it forward to the wanted status.
export async function orderAt(
  conn,
  ids,
  status,
  { userId = ids.ali, items = [[ids.mango, 1]] } = {}
) {
  await fillCart(conn, userId, items);
  const orderId = await placeOrder(conn, ids, { userId });
  if (['CONFIRMED', 'PACKED'].includes(status)) {
    await conn.query("CALL admin_set_order_status(?, 'CONFIRMED', ?)", [orderId, ids.admin]);
  }
  if (status === 'PACKED') {
    await conn.query("CALL admin_set_order_status(?, 'PACKED', ?)", [orderId, ids.admin]);
  }
  return orderId;
}

export async function claim(conn, orderId, riderId) {
  await conn.query('CALL claim_order(?, ?, @delivery_id)', [orderId, riderId]);
  return (await one(conn, 'SELECT @delivery_id AS id')).id;
}

// A packed order that a rider has claimed and picked up (order OUT_FOR_DELIVERY).
export async function pickedUpOrder(conn, ids, riderId = ids.rider1) {
  const orderId = await orderAt(conn, ids, 'PACKED');
  const deliveryId = await claim(conn, orderId, riderId);
  await conn.query('CALL start_delivery(?, ?)', [deliveryId, riderId]);
  return { orderId, deliveryId };
}

export async function enterCode(conn, deliveryId, riderId, code) {
  await conn.query('CALL complete_delivery(?, ?, ?, @result, @left)', [deliveryId, riderId, code]);
  return one(conn, 'SELECT @result AS result, @left AS attemptsLeft');
}
