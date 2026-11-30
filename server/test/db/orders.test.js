// Database tests: place_order, admin_set_order_status and cancel_order (spec 14.2).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectApp,
  createFixtures,
  expectDbError,
  fillCart,
  one,
  orderAt,
  placeOrder,
  resetTestDb,
} from './helpers.js';

let conn;
let ids;

beforeAll(async () => {
  await resetTestDb();
  conn = await connectApp();
  ids = await createFixtures(conn);
});
afterAll(async () => conn?.end());

const count = async (sql, params) => (await one(conn, `SELECT COUNT(*) AS n ${sql}`, params)).n;

describe('place_order (BR3, BR5, BR6, BR22)', () => {
  it('T11 refuses an empty cart', async () => {
    await expectDbError(placeOrder(conn, ids, { userId: ids.sara }), 'ERR_CART_EMPTY');
  });

  it('T12 refuses when stock dropped below the cart quantity, and writes nothing', async () => {
    await fillCart(conn, ids.ali, [[ids.mango, 3]]);
    await conn.query('UPDATE products SET stock_qty = 2 WHERE product_id = ?', [ids.mango]);
    const ordersBefore = await count('FROM orders');

    await expectDbError(placeOrder(conn, ids), 'ERR_STOCK');

    expect(await count('FROM orders')).toBe(ordersBefore);
    expect(await count('FROM payments')).toBe(0);
    expect(await count('FROM cart_items WHERE product_id = ?', [ids.mango])).toBe(1); // cart kept
    expect(
      (await one(conn, 'SELECT stock_qty FROM products WHERE product_id = ?', [ids.mango]))
        .stock_qty
    ).toBe('2.00');

    await conn.query('UPDATE products SET stock_qty = 1000 WHERE product_id = ?', [ids.mango]);
  });

  it('T13 refuses a full, a past and an inactive slot', async () => {
    // The cart from T12 is still there (3 kg mango).
    await expectDbError(placeOrder(conn, ids, { slotId: ids.slotPast }), 'ERR_SLOT_UNAVAILABLE');
    await expectDbError(placeOrder(conn, ids, { slotId: ids.slotOff }), 'ERR_SLOT_UNAVAILABLE');
    // slotSmall has capacity 1: Sara takes it, then Ali finds it full.
    await fillCart(conn, ids.sara, [[ids.kiwi, 1]]);
    await placeOrder(conn, ids, { userId: ids.sara, slotId: ids.slotSmall });
    await expectDbError(placeOrder(conn, ids, { slotId: ids.slotSmall }), 'ERR_SLOT_FULL');
  });

  it('refuses a paused hostel (ERR_INACTIVE) and a bad WhatsApp number (T14)', async () => {
    await expectDbError(placeOrder(conn, ids, { hostelId: ids.hostelOff }), 'ERR_INACTIVE');
    await expectDbError(placeOrder(conn, ids, { whatsapp: '12345' }), 'ck_orders_whatsapp');
  });

  it('T15 creates the order, items, payment, history; reduces stock; empties the cart', async () => {
    await conn.query(
      'DELETE ci FROM cart_items ci JOIN carts c USING (cart_id) WHERE c.user_id = ?',
      [ids.ali]
    );
    await fillCart(conn, ids.ali, [
      [ids.mango, 1.5],
      [ids.kiwi, 2],
    ]);
    const stockBefore = await one(
      conn,
      'SELECT (SELECT stock_qty FROM products WHERE product_id = ?) AS mango, (SELECT stock_qty FROM products WHERE product_id = ?) AS kiwi',
      [ids.mango, ids.kiwi]
    );

    const orderId = await placeOrder(conn, ids);

    // 1.5 kg x 350 + 2 x 90 = 705 (BR5)
    expect(
      (await one(conn, 'SELECT total_amount FROM orders WHERE order_id = ?', [orderId]))
        .total_amount
    ).toBe('705.00');
    const items = await one(
      conn,
      'SELECT COUNT(*) AS n, SUM(line_total) AS total, MIN(unit_price) AS kiwiPrice FROM order_items WHERE order_id = ?',
      [orderId]
    );
    expect(items).toEqual({ n: 2, total: '705.00', kiwiPrice: '90.00' });
    expect(
      await one(conn, 'SELECT status, amount FROM payments WHERE order_id = ?', [orderId])
    ).toEqual({ status: 'PENDING', amount: '705.00' });
    expect(
      await one(conn, 'SELECT status, changed_by FROM order_status_history WHERE order_id = ?', [
        orderId,
      ])
    ).toEqual({ status: 'PLACED', changed_by: ids.ali });
    const stockAfter = await one(
      conn,
      'SELECT (SELECT stock_qty FROM products WHERE product_id = ?) AS mango, (SELECT stock_qty FROM products WHERE product_id = ?) AS kiwi',
      [ids.mango, ids.kiwi]
    );
    expect(Number(stockBefore.mango) - Number(stockAfter.mango)).toBe(1.5);
    expect(Number(stockBefore.kiwi) - Number(stockAfter.kiwi)).toBe(2);
    expect(
      await count('FROM cart_items ci JOIN carts c USING (cart_id) WHERE c.user_id = ?', [ids.ali])
    ).toBe(0);
  });

  it('T17 keeps the purchase price after the product price changes (A5)', async () => {
    const orderId = await orderAt(conn, ids, 'PLACED', { items: [[ids.kinnow, 1]] });
    await conn.query('UPDATE products SET price = 999 WHERE product_id = ?', [ids.kinnow]);
    expect(
      (await one(conn, 'SELECT unit_price FROM order_items WHERE order_id = ?', [orderId]))
        .unit_price
    ).toBe('300.00');
    await conn.query('UPDATE products SET price = 300 WHERE product_id = ?', [ids.kinnow]);
  });
});

describe('admin_set_order_status', () => {
  it('T19 confirm and pack add two history rows by the admin', async () => {
    const orderId = await orderAt(conn, ids, 'PACKED');
    const [rows] = await conn.query(
      'SELECT status, changed_by FROM order_status_history WHERE order_id = ? ORDER BY history_id',
      [orderId]
    );
    expect(rows).toEqual([
      { status: 'PLACED', changed_by: ids.ali },
      { status: 'CONFIRMED', changed_by: ids.admin },
      { status: 'PACKED', changed_by: ids.admin },
    ]);
  });

  it('T20 refuses PLACED -> PACKED, and refuses a non-admin', async () => {
    const orderId = await orderAt(conn, ids, 'PLACED');
    await expectDbError(
      conn.query("CALL admin_set_order_status(?, 'PACKED', ?)", [orderId, ids.admin]),
      'ERR_BAD_TRANSITION'
    );
    await expectDbError(
      conn.query("CALL admin_set_order_status(?, 'CONFIRMED', ?)", [orderId, ids.ali]),
      'ERR_FORBIDDEN'
    );
  });
});

describe('cancel_order (BR4)', () => {
  it('T21 customer cancels a CONFIRMED order: stock restored, payment cancelled', async () => {
    const stockBefore = (
      await one(conn, 'SELECT stock_qty FROM products WHERE product_id = ?', [ids.mango])
    ).stock_qty;
    const orderId = await orderAt(conn, ids, 'CONFIRMED', { items: [[ids.mango, 2]] });
    await conn.query('CALL cancel_order(?, ?, FALSE)', [orderId, ids.ali]);

    expect(
      (await one(conn, 'SELECT order_status FROM orders WHERE order_id = ?', [orderId]))
        .order_status
    ).toBe('CANCELLED');
    expect(
      (await one(conn, 'SELECT status FROM payments WHERE order_id = ?', [orderId])).status
    ).toBe('CANCELLED');
    expect(
      (await one(conn, 'SELECT stock_qty FROM products WHERE product_id = ?', [ids.mango]))
        .stock_qty
    ).toBe(stockBefore);
  });

  it('T22 customer cannot cancel a PACKED order; admin can', async () => {
    const orderId = await orderAt(conn, ids, 'PACKED');
    await expectDbError(
      conn.query('CALL cancel_order(?, ?, FALSE)', [orderId, ids.ali]),
      'ERR_BAD_TRANSITION'
    );
    await conn.query('CALL cancel_order(?, ?, TRUE)', [orderId, ids.admin]);
    expect(
      (await one(conn, 'SELECT order_status FROM orders WHERE order_id = ?', [orderId]))
        .order_status
    ).toBe('CANCELLED');
  });

  it("a customer cannot cancel someone else's order (reported as not found)", async () => {
    const orderId = await orderAt(conn, ids, 'PLACED');
    await expectDbError(
      conn.query('CALL cancel_order(?, ?, FALSE)', [orderId, ids.sara]),
      'ERR_NOT_FOUND'
    );
  });
});
