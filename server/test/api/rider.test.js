// API tests: the rider portal (F32-F36, spec 10.8). Spec tests T23-T28 and T30 through the
// API, against the demo data. The important rule everywhere: riders never receive the code.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, loggedIn, pool, resetTestDb } from './helpers.js';

const PASSWORD = 'Rider@12345';
let admin;
let r1;
let r2;
let r5; // unavailable

beforeAll(async () => {
  await resetTestDb({ withSeed: true });
  admin = await loggedIn('admin@fruita.local', 'Admin@12345');
  r1 = await loggedIn('rider1@fruita.local', PASSWORD);
  r2 = await loggedIn('rider2@fruita.local', PASSWORD);
  r5 = await loggedIn('rider5@fruita.local', PASSWORD);
});
afterAll(async () => pool.end());

const userId = async (email) =>
  (await pool.query('SELECT user_id FROM users WHERE email = ?', [email]))[0][0].user_id;

// A PACKED order nobody holds: a PLACED demo order, copied so the demo never runs out.
async function packedOrder() {
  const [[base]] = await pool.query(
    "SELECT user_id, hostel_id FROM orders WHERE delivery_type = 'HOSTEL' ORDER BY order_id LIMIT 1"
  );
  const [[slot]] = await pool.query(
    'SELECT slot_id FROM v_available_slots ORDER BY remaining DESC LIMIT 1'
  );
  await pool.query(
    'INSERT INTO carts (user_id) VALUES (?) ON DUPLICATE KEY UPDATE cart_id = cart_id',
    [base.user_id]
  );
  const [[cart]] = await pool.query('SELECT cart_id FROM carts WHERE user_id = ?', [base.user_id]);
  await pool.query('DELETE FROM cart_items WHERE cart_id = ?', [cart.cart_id]);
  await pool.query('INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, 1, 1)', [
    cart.cart_id,
  ]);
  await pool.query(
    "CALL place_order(?, ?, '03001234567', 'HOSTEL', ?, NULL, '12', NULL, NULL, NULL, NULL, NULL, @o)",
    [base.user_id, slot.slot_id, base.hostel_id]
  );
  const [[{ id }]] = await pool.query('SELECT MAX(order_id) AS id FROM orders');
  const url = `/api/admin/orders/${id}/status`;
  await admin.post(url).send({ status: 'CONFIRMED' });
  expect((await admin.post(url).send({ status: 'PACKED' })).status).toBe(200);
  return id;
}
const claim = (rider, orderId) => rider.post(`/api/rider/orders/${orderId}/claim`);
const act = (rider, id, action, body) =>
  rider.post(`/api/rider/deliveries/${id}/${action}`).send(body);
async function pickedUp(rider) {
  const orderId = await packedOrder();
  const id = (await claim(rider, orderId)).body.delivery_id;
  const res = await act(rider, id, 'pickup');
  expect(res.status).toBe(200);
  const [[d]] = await pool.query('SELECT delivery_code FROM deliveries WHERE delivery_id = ?', [
    id,
  ]);
  return { orderId, id, code: d.delivery_code, res };
}
const wrong = (code) => (code === '0000' ? '1111' : '0000');

describe('only riders', () => {
  it('guest 401, customer and admin 403', async () => {
    const customer = await loggedIn('ali@student.nust.edu.pk', 'Customer@123');
    expect((await client().get('/api/rider/available')).status).toBe(401);
    expect((await customer.get('/api/rider/available')).status).toBe(403);
    expect((await admin.get('/api/rider/deliveries')).status).toBe(403);
  });
});

describe('available orders and claiming (F32)', () => {
  it('lists unheld PACKED orders by slot, without any customer contact details', async () => {
    const res = await r1.get('/api/rider/available');
    expect(res.status).toBe(200);
    const [[{ n }]] = await pool.query(
      `SELECT COUNT(*) AS n FROM orders o WHERE o.order_status = 'PACKED' AND NOT EXISTS
         (SELECT 1 FROM deliveries d WHERE d.order_id = o.order_id AND d.delivery_status <> 'FAILED')`
    );
    expect(res.body).toHaveLength(n);
    const keys = res.body.map((o) => `${o.slot.date} ${o.slot.start_time}`);
    expect(keys).toEqual([...keys].sort());
    expect(Object.keys(res.body[0]).sort()).toEqual([
      'area',
      'block_or_wing',
      'delivery_type',
      'hostel_name',
      'item_count',
      'order_id',
      'slot',
      'total_amount',
    ]);
  });

  it('T23 two riders claim at the same moment: one 201, the other 409 ERR_ALREADY_CLAIMED', async () => {
    const orderId = await packedOrder();
    const results = await Promise.all([claim(r1, orderId), claim(r2, orderId)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const loser = results.find((r) => r.status === 409);
    expect(loser.body.error.code).toBe('ERR_ALREADY_CLAIMED');
    const list = (await r1.get('/api/rider/available')).body;
    expect(list.map((o) => o.order_id)).not.toContain(orderId);
  });

  it('T24 an unavailable rider cannot claim until the switch is on', async () => {
    const orderId = await packedOrder();
    expect((await claim(r5, orderId)).body.error.code).toBe('ERR_RIDER_UNAVAILABLE');
    expect((await r5.get('/api/rider/me')).body).toEqual({ is_available: false });
    expect((await r5.patch('/api/rider/me').send({ is_available: true })).status).toBe(204);
    expect((await r5.get('/api/rider/me')).body).toEqual({ is_available: true });
    expect((await claim(r5, orderId)).status).toBe(201);
    expect((await r5.patch('/api/rider/me').send({ is_available: 'yes' })).status).toBe(422);
  });

  it('T24 a blocked rider is logged out, so cannot claim', async () => {
    const r4 = await loggedIn('rider4@fruita.local', PASSWORD);
    const orderId = await packedOrder();
    await pool.query(
      `UPDATE users SET status = 'BLOCKED', blocked_at = NOW(), blocked_reason = 'Test block'
       WHERE email = 'rider4@fruita.local'`
    );
    expect((await claim(r4, orderId)).status).toBe(401);
  });

  it('T25 a CONFIRMED order cannot be claimed', async () => {
    const [[o]] = await pool.query(
      "SELECT order_id FROM orders WHERE order_status = 'CONFIRMED' LIMIT 1"
    );
    expect((await claim(r1, o.order_id)).body.error.code).toBe('ERR_BAD_TRANSITION');
    expect((await claim(r1, 999999)).status).toBe(404);
  });
});

describe('my deliveries (F33, F34)', () => {
  it('T26 pickup: the order goes out, the customer gets the code, the rider never does', async () => {
    const { orderId, id, code, res } = await pickedUp(r1);
    expect(code).toMatch(/^\d{4}$/);
    expect(res.body).toMatchObject({ delivery_id: id, delivery_status: 'PICKED_UP' });

    const active = await r1.get('/api/rider/deliveries?status=active');
    const mine = active.body.find((d) => d.delivery_id === id);
    expect(mine).toMatchObject({
      order_id: orderId,
      customer_name: expect.any(String),
      whatsapp_number: '03001234567',
      total_amount: expect.any(String),
      attempts_left: 5,
    });
    expect(mine.items).toHaveLength(1);
    for (const reply of [res.body, ...active.body]) {
      expect(reply).not.toHaveProperty('delivery_code');
    }

    const [[owner]] = await pool.query(
      'SELECT u.email FROM orders o JOIN users u ON u.user_id = o.user_id WHERE o.order_id = ?',
      [orderId]
    );
    const customer = await loggedIn(owner.email, 'Customer@123');
    expect((await customer.get(`/api/orders/${orderId}`)).body).toMatchObject({
      order_status: 'OUT_FOR_DELIVERY',
      delivery_code: code,
    });
  });

  it("another rider's delivery answers 404 for every action", async () => {
    const { id, code } = await pickedUp(r1);
    expect((await act(r2, id, 'pickup')).status).toBe(404);
    expect((await act(r2, id, 'complete', { code })).status).toBe(404);
    expect((await act(r2, id, 'fail', { reason: 'Not my order' })).status).toBe(404);
  });

  it('T27 the correct code delivers the order and collects the cash for this rider', async () => {
    const before = (await r1.get('/api/rider/me/stats')).body;
    const { orderId, id, code } = await pickedUp(r1);
    const res = await act(r1, id, 'complete', { code });
    expect(res.status).toBe(200);
    expect(res.body.result).toBe('OK');
    const [[o]] = await pool.query(
      `SELECT o.order_status, o.total_amount, p.status, p.collected_by FROM orders o
       JOIN payments p ON p.order_id = o.order_id WHERE o.order_id = ?`,
      [orderId]
    );
    expect(o).toMatchObject({
      order_status: 'DELIVERED',
      status: 'COLLECTED',
      collected_by: await userId('rider1@fruita.local'),
    });

    const after = (await r1.get('/api/rider/me/stats')).body;
    expect(after.delivered).toBe(before.delivered + 1);
    expect(Number(after.cash_collected)).toBeCloseTo(
      Number(before.cash_collected) + Number(o.total_amount),
      2
    );
    // Finished deliveries no longer carry the customer's contact details.
    const done = (await r1.get('/api/rider/deliveries?status=done')).body;
    const mine = done.find((d) => d.delivery_id === id);
    expect(mine).toMatchObject({ delivery_status: 'DELIVERED' });
    expect(mine).not.toHaveProperty('whatsapp_number');
    expect(mine).not.toHaveProperty('customer_phone');
  });

  it('T28 five wrong codes are each saved, then LOCKED; the right code is refused too', async () => {
    const { id, code } = await pickedUp(r2);
    for (const left of [4, 3, 2, 1]) {
      const res = await act(r2, id, 'complete', { code: wrong(code) });
      expect(res.body).toEqual({ result: 'WRONG_CODE', attempts_left: left });
    }
    const fifth = await act(r2, id, 'complete', { code: wrong(code) });
    expect(fifth.body).toEqual({ result: 'LOCKED', attempts_left: 0 });
    expect((await act(r2, id, 'complete', { code })).body.result).toBe('LOCKED');
    expect((await act(r2, id, 'complete', { code: '12' })).status).toBe(422);
  });

  it('T30 a failed delivery is kept; the order is PACKED, available, in the alerts, claimable', async () => {
    const { orderId, id } = await pickedUp(r1);
    expect((await act(r1, id, 'fail', { reason: 'No' })).status).toBe(422);
    const res = await act(r1, id, 'fail', { reason: 'Customer not answering' });
    expect(res.body).toMatchObject({
      delivery_status: 'FAILED',
      failure_reason: 'Customer not answering',
    });

    const available = (await r2.get('/api/rider/available')).body.map((o) => o.order_id);
    expect(available).toContain(orderId);
    const alerts = (await admin.get('/api/admin/alerts')).body.failed_deliveries;
    expect(alerts.map((f) => f.order_id)).toContain(orderId);

    expect((await claim(r2, orderId)).status).toBe(201);
    const [rows] = await pool.query(
      'SELECT delivery_status FROM deliveries WHERE order_id = ? ORDER BY delivery_id',
      [orderId]
    );
    expect(rows.map((r) => r.delivery_status)).toEqual(['FAILED', 'ASSIGNED']);
  });

  it('a delivery must be picked up before it can be completed or failed', async () => {
    const id = (await claim(r1, await packedOrder())).body.delivery_id;
    expect((await act(r1, id, 'complete', { code: '1234' })).body.error.code).toBe(
      'ERR_BAD_TRANSITION'
    );
    expect((await act(r1, id, 'fail', { reason: 'Too early' })).body.error.code).toBe(
      'ERR_BAD_TRANSITION'
    );
  });
});

describe('my stats (F52)', () => {
  it('respects the date range and counts only this rider', async () => {
    const id = await userId('rider1@fruita.local');
    const all = (await r1.get('/api/rider/me/stats')).body;
    const [[{ n }]] = await pool.query(
      "SELECT COUNT(*) AS n FROM deliveries WHERE rider_id = ? AND delivery_status = 'DELIVERED'",
      [id]
    );
    expect(all.delivered).toBe(n);
    const future = (await r1.get('/api/rider/me/stats?from=2099-01-01')).body;
    expect(future).toEqual({ delivered: 0, failed: 0, cash_collected: '0.00' });
    expect((await r1.get('/api/rider/me/stats?from=2026-12-05&to=2026-12-01')).status).toBe(422);
  });
});
