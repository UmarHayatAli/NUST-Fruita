// Database tests: CHECK and UNIQUE constraints and the simple triggers (spec 14.2).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectApp,
  createFixtures,
  expectDbError,
  fillCart,
  one,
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

const insertAddress = (fields) =>
  conn.query(
    `INSERT INTO addresses (user_id, address_type, hostel_id, room_no, house_no, street_area, is_default)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      fields.userId,
      fields.type,
      fields.hostelId ?? null,
      fields.room ?? null,
      fields.house ?? null,
      fields.street ?? null,
      fields.isDefault ?? false,
    ]
  );

describe('addresses (BR1, BR8)', () => {
  it('T07 rejects a HOSTEL address without a room and a HOME address without a street', async () => {
    await expectDbError(
      insertAddress({ userId: ids.ali, type: 'HOSTEL', hostelId: ids.hostel }),
      'ck_addresses_type'
    );
    await expectDbError(
      insertAddress({ userId: ids.ali, type: 'HOME', house: 'House 1' }),
      'ck_addresses_type'
    );
  });

  it('T08 allows only one default address; setting a new one clears the old one', async () => {
    await insertAddress({
      userId: ids.sara,
      type: 'HOSTEL',
      hostelId: ids.hostel,
      room: '1',
      isDefault: true,
    });
    // A second default directly: the unique generated column default_owner refuses it.
    await expectDbError(
      insertAddress({
        userId: ids.sara,
        type: 'HOSTEL',
        hostelId: ids.hostel,
        room: '2',
        isDefault: true,
      }),
      'DUPLICATE'
    );
    // The way the API does it: clear the old default and insert the new one in one transaction.
    await conn.beginTransaction();
    await conn.query('UPDATE addresses SET is_default = FALSE WHERE user_id = ?', [ids.sara]);
    await insertAddress({
      userId: ids.sara,
      type: 'HOME',
      house: 'House 9',
      street: 'G-11',
      isDefault: true,
    });
    await conn.commit();
    const row = await one(
      conn,
      'SELECT COUNT(*) AS defaults, MAX(house_no) AS house FROM addresses WHERE user_id = ? AND is_default',
      [ids.sara]
    );
    expect(row).toEqual({ defaults: 1, house: 'House 9' });
  });
});

describe('cart quantities (BR21)', () => {
  it('T09 rejects 1.5 PIECE and 0.3 KG, accepts 1.5 KG and 2 DOZEN', async () => {
    await expectDbError(fillCart(conn, ids.ali, [[ids.kiwi, 1.5]]), 'ERR_QUANTITY_STEP');
    await expectDbError(fillCart(conn, ids.ali, [[ids.mango, 0.3]]), 'ERR_QUANTITY_STEP');
    await fillCart(conn, ids.ali, [
      [ids.mango, 1.5],
      [ids.kinnow, 2],
    ]);
    // Changing a line to a bad quantity is caught too (BEFORE UPDATE trigger).
    await expectDbError(
      conn.query('UPDATE cart_items SET quantity = 2.5 WHERE product_id = ?', [ids.kinnow]),
      'ERR_QUANTITY_STEP'
    );
    await conn.query('DELETE FROM cart_items');
  });
});

describe('orders table checks', () => {
  it('T14 rejects WhatsApp number 12345 (BR7)', async () => {
    await expectDbError(
      conn.query(
        `INSERT INTO orders (user_id, slot_id, whatsapp_number, delivery_type, hostel_id, room_no, total_amount)
         VALUES (?, ?, '12345', 'HOSTEL', ?, '1', 100)`,
        [ids.ali, ids.slot, ids.hostel]
      ),
      'ck_orders_whatsapp'
    );
  });

  it('T18 rejects a direct status UPDATE that does not go through a procedure (BR23)', async () => {
    await conn.query(
      `INSERT INTO orders (user_id, slot_id, whatsapp_number, delivery_type, hostel_id, room_no, total_amount)
       VALUES (?, ?, '03001234567', 'HOSTEL', ?, '1', 100)`,
      [ids.ali, ids.slot, ids.hostel]
    );
    const { id } = await one(conn, 'SELECT LAST_INSERT_ID() AS id');
    await conn.query('SET @app_user_id = NULL');
    await expectDbError(
      conn.query("UPDATE orders SET order_status = 'CONFIRMED' WHERE order_id = ?", [id]),
      'ERR_NO_ACTOR'
    );
    const order = await one(conn, 'SELECT order_status FROM orders WHERE order_id = ?', [id]);
    expect(order.order_status).toBe('PLACED');
  });
});

describe('products and categories', () => {
  it('T35 sets low_stock_since at the threshold and clears it after restocking (BR20)', async () => {
    await conn.query('UPDATE products SET stock_qty = 10 WHERE product_id = ?', [ids.kiwi]); // threshold is 10
    let row = await one(conn, 'SELECT low_stock_since FROM products WHERE product_id = ?', [
      ids.kiwi,
    ]);
    expect(row.low_stock_since).not.toBeNull();
    expect(
      await one(conn, 'SELECT COUNT(*) AS n FROM v_low_stock WHERE product_id = ?', [ids.kiwi])
    ).toEqual({ n: 1 });

    await conn.query('UPDATE products SET stock_qty = 50 WHERE product_id = ?', [ids.kiwi]);
    row = await one(conn, 'SELECT low_stock_since FROM products WHERE product_id = ?', [ids.kiwi]);
    expect(row.low_stock_since).toBeNull();
    expect(
      await one(conn, 'SELECT COUNT(*) AS n FROM v_low_stock WHERE product_id = ?', [ids.kiwi])
    ).toEqual({ n: 0 });
  });

  it('T36 refuses to make a category its own grandparent', async () => {
    const add = async (name, parent) =>
      (
        await conn.query(
          'INSERT INTO categories (category_name, parent_category_id) VALUES (?, ?)',
          [name, parent]
        )
      )[0].insertId;
    const a = await add('Fruit', null);
    const b = await add('Summer', a);
    const c = await add('Melons', b);
    await expectDbError(
      conn.query('UPDATE categories SET parent_category_id = ? WHERE category_id = ?', [c, a]),
      'ERR_VALIDATION'
    );
  });

  it('T37 refuses a riders row for a CUSTOMER (BR11)', async () => {
    await expectDbError(
      conn.query('INSERT INTO riders (rider_id) VALUES (?)', [ids.ali]),
      'ERR_VALIDATION'
    );
  });
});
