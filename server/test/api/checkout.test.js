// API tests: checkout (F15, F17, F19, F21, F51, spec 10.7) and spec tests T11-T17 through the
// API, against the demo data. New customers are registered so their carts start empty.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { clearIdempotencyKeys } from '../../src/middleware/idempotency.js';
import { client, pool, resetTestDb, validCustomer } from './helpers.js';

const MANGO = 6; // KG, Rs 350, stock 50
const KINNOW = 1; // DOZEN, Rs 300
let ghazali;
let liaquat; // inactive hostel
let slot; // a future slot with room
let n = 0;

async function customer() {
  n += 1;
  const c = client();
  const res = await c
    .post('/api/auth/register')
    .send(validCustomer({ email: `checkout${n}@x.com` }));
  expect(res.status).toBe(201);
  c.userId = res.body.user.user_id;
  return c;
}
const add = (c, product_id, quantity) => c.post('/api/cart/items').send({ product_id, quantity });
const order = (overrides = {}) => ({
  slot_id: slot,
  whatsapp_number: '03001234567',
  delivery_type: 'HOSTEL',
  hostel_id: ghazali,
  block_or_wing: 'A',
  room_no: '214',
  ...overrides,
});
const place = (c, body = order(), key) => {
  const req = c.post('/api/orders');
  if (key) req.set('Idempotency-Key', key);
  return req.send(body);
};
const count = async (sql, params) => (await pool.query(sql, params))[0][0].n;

beforeAll(async () => {
  await resetTestDb({ withSeed: true });
  [[{ hostel_id: ghazali }]] = await pool.query(
    "SELECT hostel_id FROM hostels WHERE hostel_name = 'Ghazali'"
  );
  [[{ hostel_id: liaquat }]] = await pool.query(
    "SELECT hostel_id FROM hostels WHERE hostel_name = 'Liaquat'"
  );
  [[{ slot_id: slot }]] = await pool.query(
    'SELECT slot_id FROM v_available_slots WHERE remaining >= 10 LIMIT 1'
  );
});
beforeEach(() => clearIdempotencyKeys());
afterAll(async () => pool.end());

describe('delivery slots (F17)', () => {
  it('lists only open slots, grouped by date, with how many are left', async () => {
    const c = await customer();
    const res = await c.get('/api/orders/slots');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    const day = res.body[0];
    expect(day.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(day.slots[0]).toEqual({
      slot_id: expect.any(Number),
      start_time: expect.stringMatching(/^\d{2}:\d{2}$/),
      end_time: expect.stringMatching(/^\d{2}:\d{2}$/),
      remaining: expect.any(Number),
    });
    const ids = res.body.flatMap((d) => d.slots.map((s) => s.slot_id));
    const [[{ n: closed }]] = await pool.query(
      `SELECT COUNT(*) AS n FROM delivery_slots
       WHERE slot_id IN (?) AND (is_active = FALSE OR TIMESTAMP(slot_date, start_time) <= NOW())`,
      [ids]
    );
    expect(closed).toBe(0);
  });
});

describe('placing an order (F21)', () => {
  it('T15 a successful order writes everything in one go', async () => {
    const c = await customer();
    await add(c, MANGO, 1.5);
    await add(c, KINNOW, 2);
    const [[{ stock_qty: before }]] = await pool.query(
      'SELECT stock_qty FROM products WHERE product_id = ?',
      [MANGO]
    );

    const res = await place(c);
    expect(res.status).toBe(201);
    const id = res.body.order_id;
    expect(id).toEqual(expect.any(Number));

    const [[o]] = await pool.query('SELECT * FROM orders WHERE order_id = ?', [id]);
    expect(o).toMatchObject({
      user_id: c.userId,
      order_status: 'PLACED',
      total_amount: '1125.00', // 1.5 x 350 + 2 x 300
      whatsapp_number: '03001234567',
      delivery_type: 'HOSTEL',
      hostel_id: ghazali,
      room_no: '214',
      house_no: null,
    });
    const [items] = await pool.query(
      'SELECT product_id, quantity, unit_price, line_total FROM order_items WHERE order_id = ? ORDER BY product_id',
      [id]
    );
    expect(items).toEqual([
      { product_id: KINNOW, quantity: '2.00', unit_price: '300.00', line_total: '600.00' },
      { product_id: MANGO, quantity: '1.50', unit_price: '350.00', line_total: '525.00' },
    ]);
    const [[payment]] = await pool.query('SELECT * FROM payments WHERE order_id = ?', [id]);
    expect(payment).toMatchObject({ status: 'PENDING', amount: '1125.00' });
    expect(
      await count(
        "SELECT COUNT(*) AS n FROM order_status_history WHERE order_id = ? AND status = 'PLACED'",
        [id]
      )
    ).toBe(1);
    const [[{ stock_qty: after }]] = await pool.query(
      'SELECT stock_qty FROM products WHERE product_id = ?',
      [MANGO]
    );
    expect(Number(before) - Number(after)).toBe(1.5);
    expect((await c.get('/api/cart')).body.item_count).toBe(0);
  });

  it('T17 a later price change never alters an old order', async () => {
    const c = await customer();
    await add(c, MANGO, 1);
    const id = (await place(c)).body.order_id;
    await pool.query('UPDATE products SET price = 999 WHERE product_id = ?', [MANGO]);
    const [[item]] = await pool.query('SELECT unit_price FROM order_items WHERE order_id = ?', [
      id,
    ]);
    expect(item.unit_price).toBe('350.00');
    await pool.query('UPDATE products SET price = 350 WHERE product_id = ?', [MANGO]);
  });

  it('a home address is copied without hostel fields', async () => {
    const c = await customer();
    await add(c, KINNOW, 1);
    const res = await place(
      c,
      order({
        delivery_type: 'HOME',
        house_no: '12',
        street_area: 'Street 4, G-11/2',
        landmark: 'Near the park',
        customer_note: 'Please call when outside',
      })
    );
    expect(res.status).toBe(201);
    const [[o]] = await pool.query('SELECT * FROM orders WHERE order_id = ?', [res.body.order_id]);
    expect(o).toMatchObject({
      delivery_type: 'HOME',
      hostel_id: null,
      room_no: null,
      house_no: '12',
      city: 'Islamabad',
      customer_note: 'Please call when outside',
    });
  });
});

describe('every failure changes nothing and says why', () => {
  it('T11 an empty cart', async () => {
    const c = await customer();
    const res = await place(c);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_CART_EMPTY');
  });

  it('T12 the admin lowered the stock below the cart quantity', async () => {
    const c = await customer();
    await add(c, MANGO, 3);
    await pool.query('UPDATE products SET stock_qty = 2 WHERE product_id = ?', [MANGO]);
    const orders = await count('SELECT COUNT(*) AS n FROM orders');
    const res = await place(c);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_STOCK');
    expect(res.body.error.message).toContain('Sindhri Mango');
    expect(await count('SELECT COUNT(*) AS n FROM orders')).toBe(orders);
    expect((await c.get('/api/cart')).body.item_count).toBe(1); // cart untouched
    await pool.query('UPDATE products SET stock_qty = 50 WHERE product_id = ?', [MANGO]);
  });

  it('T13 a full, past, inactive or unknown slot', async () => {
    const c = await customer();
    await add(c, KINNOW, 1);
    const slotAt = async (dayOffset, capacity, active = true) =>
      (
        await pool.query(
          `INSERT INTO delivery_slots (slot_date, start_time, end_time, max_orders, is_active)
           VALUES (CURDATE() + INTERVAL ? DAY, '07:00', '08:00', ?, ?)`,
          [dayOffset, capacity, active]
        )
      )[0].insertId;

    const full = await slotAt(30, 1);
    const first = await customer();
    await add(first, KINNOW, 1);
    expect((await place(first, order({ slot_id: full }))).status).toBe(201);
    expect((await place(c, order({ slot_id: full }))).body.error.code).toBe('ERR_SLOT_FULL');

    const past = await slotAt(-1, 10);
    expect((await place(c, order({ slot_id: past }))).body.error.code).toBe('ERR_SLOT_UNAVAILABLE');
    const inactive = await slotAt(31, 10, false);
    const res = await place(c, order({ slot_id: inactive }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_SLOT_UNAVAILABLE');
    expect((await place(c, order({ slot_id: 999999 }))).body.error.code).toBe(
      'ERR_SLOT_UNAVAILABLE'
    );
    expect((await c.get('/api/cart')).body.item_count).toBe(1);
  });

  it('T14 a bad WhatsApp number, and the address rules (BR1)', async () => {
    const c = await customer();
    await add(c, KINNOW, 1);
    const bad = await place(c, order({ whatsapp_number: '12345' }));
    expect(bad.status).toBe(422);
    expect(bad.body.error).toMatchObject({
      code: 'ERR_VALIDATION',
      details: { field: 'whatsapp_number' },
    });
    const noRoom = await place(c, order({ room_no: '' }));
    expect(noRoom.body.error.details.field).toBe('room_no');
    const noStreet = await place(c, order({ delivery_type: 'HOME', house_no: '1' }));
    expect(noStreet.body.error.details.field).toBe('street_area');
  });

  it('a paused hostel and an inactive product', async () => {
    const c = await customer();
    await add(c, KINNOW, 1);
    const paused = await place(c, order({ hostel_id: liaquat }));
    expect(paused.status).toBe(409);
    expect(paused.body.error.message).toBe('Deliveries to this hostel are paused');
    await pool.query('UPDATE products SET is_active = FALSE WHERE product_id = ?', [KINNOW]);
    const inactive = await place(c);
    expect(inactive.body.error.code).toBe('ERR_INACTIVE');
    await pool.query('UPDATE products SET is_active = TRUE WHERE product_id = ?', [KINNOW]);
  });

  it('the store is closed (store_open = false): 409 ERR_STORE_CLOSED', async () => {
    const c = await customer();
    await add(c, KINNOW, 1);
    await pool.query(
      "UPDATE site_settings SET setting_value = 'false' WHERE setting_key = 'store_open'"
    );
    const res = await place(c);
    await pool.query(
      "UPDATE site_settings SET setting_value = 'true' WHERE setting_key = 'store_open'"
    );
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_STORE_CLOSED');
    expect((await c.get('/api/cart')).body.item_count).toBe(1);
  });
});

describe('idempotency: a double click never makes two orders (spec 10.7)', () => {
  it('the same key twice returns the first order again', async () => {
    const c = await customer();
    await add(c, MANGO, 1);
    const key = randomUUID();
    const first = await place(c, order(), key);
    expect(first.status).toBe(201);
    const again = await place(c, order(), key);
    expect(again.status).toBe(201);
    expect(again.body.order_id).toBe(first.body.order_id);
    expect(again.headers['idempotent-replay']).toBe('true');
    expect(await count('SELECT COUNT(*) AS n FROM orders WHERE user_id = ?', [c.userId])).toBe(1);
  });

  it('two requests with the same key at the same moment make one order', async () => {
    const c = await customer();
    await add(c, MANGO, 1);
    const key = randomUUID();
    const [a, b] = await Promise.all([place(c, order(), key), place(c, order(), key)]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.order_id).toBe(b.body.order_id);
    expect(await count('SELECT COUNT(*) AS n FROM orders WHERE user_id = ?', [c.userId])).toBe(1);
  });

  it('a failed attempt is not remembered, so the same key can try again', async () => {
    const c = await customer();
    const key = randomUUID();
    expect((await place(c, order(), key)).body.error.code).toBe('ERR_CART_EMPTY');
    await add(c, KINNOW, 1);
    expect((await place(c, order(), key)).status).toBe(201);
  });

  it('keys belong to one customer, and must be UUIDs', async () => {
    const key = randomUUID();
    const one = await customer();
    const two = await customer();
    await add(one, KINNOW, 1);
    await add(two, KINNOW, 1);
    const a = await place(one, order(), key);
    const b = await place(two, order(), key);
    expect(b.body.order_id).not.toBe(a.body.order_id);
    expect((await place(one, order(), 'not-a-uuid')).status).toBe(422);
  });
});

describe('T16 through the API: two customers buy the last stock at once', () => {
  it('exactly one succeeds; stock ends at 0, never negative', async () => {
    await pool.query('UPDATE products SET stock_qty = 2 WHERE product_id = ?', [MANGO]);
    const a = await customer();
    const b = await customer();
    await add(a, MANGO, 2);
    await add(b, MANGO, 2);
    const results = await Promise.all([place(a), place(b)]);
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409).body.error.code).toBe('ERR_STOCK');
    const [[{ stock_qty: stock }]] = await pool.query(
      'SELECT stock_qty FROM products WHERE product_id = ?',
      [MANGO]
    );
    expect(stock).toBe('0.00');
    await pool.query('UPDATE products SET stock_qty = 50 WHERE product_id = ?', [MANGO]);
  });
});

describe('only customers can check out', () => {
  it('guest 401', async () => {
    expect((await client().get('/api/orders/slots')).status).toBe(401);
    expect((await client().post('/api/orders').send(order())).status).toBe(401);
  });
});
