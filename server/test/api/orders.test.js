// API tests: the customer's orders, order page and cancel (F23, F24, F25, spec 10.7, T21,
// T22), against the demo data, which has orders in every status.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, loggedIn, pool, resetTestDb } from './helpers.js';

const PASSWORD = 'Customer@123';

beforeAll(async () => resetTestDb({ withSeed: true }));
afterAll(async () => pool.end());

// An order in this status, with its owner logged in.
async function orderWith(status) {
  const [[row]] = await pool.query(
    `SELECT o.order_id, u.email, u.user_id FROM orders o JOIN users u ON u.user_id = o.user_id
     WHERE o.order_status = ? ORDER BY o.order_id LIMIT 1`,
    [status]
  );
  return { id: row.order_id, userId: row.user_id, owner: await loggedIn(row.email, PASSWORD) };
}
const someoneElse = async (userId) => {
  const [[row]] = await pool.query(
    "SELECT email FROM users WHERE role = 'CUSTOMER' AND status = 'ACTIVE' AND user_id <> ? LIMIT 1",
    [userId]
  );
  return loggedIn(row.email, PASSWORD);
};

describe('my orders (F23)', () => {
  it("lists only the customer's own orders, newest first, with the slot", async () => {
    const ali = await loggedIn('ali@student.nust.edu.pk', PASSWORD);
    const res = await ali.get('/api/orders?page_size=100');
    expect(res.status).toBe(200);
    const [[{ mine }]] = await pool.query(
      `SELECT COUNT(*) AS mine FROM orders o JOIN users u ON u.user_id = o.user_id
       WHERE u.email = 'ali@student.nust.edu.pk'`
    );
    expect(res.body.total).toBe(mine);
    expect(res.body.data).toHaveLength(mine);
    const times = res.body.data.map((o) => new Date(o.placed_at).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(res.body.data[0]).toEqual({
      order_id: expect.any(Number),
      placed_at: expect.any(String),
      total_amount: expect.stringMatching(/^\d+\.\d{2}$/),
      order_status: expect.any(String),
      item_count: expect.any(Number),
      slot: {
        date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        start_time: expect.stringMatching(/^\d{2}:\d{2}$/),
        end_time: expect.stringMatching(/^\d{2}:\d{2}$/),
      },
    });
  });
});

describe('order page (F23, F24)', () => {
  it('shows items, address, slot, payment and the timeline', async () => {
    const { id, owner } = await orderWith('PLACED');
    const res = await owner.get(`/api/orders/${id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      order_id: id,
      order_status: 'PLACED',
      payment_status: 'PENDING',
      delivery_code: null,
      rider_first_name: null,
      can_cancel: true,
      is_final: false,
    });
    expect(res.body.items[0]).toMatchObject({
      product_name: expect.any(String),
      unit_price: expect.any(String),
      line_total: expect.any(String),
      review_id: null,
    });
    expect(res.body.history).toEqual([
      { status: 'PLACED', changed_at: expect.any(String), changed_by: 'YOU' },
    ]);
  });

  it('shows the delivery code only while OUT_FOR_DELIVERY, with the rider first name', async () => {
    const out = await orderWith('OUT_FOR_DELIVERY');
    const res = await out.owner.get(`/api/orders/${out.id}`);
    expect(res.body.delivery_code).toMatch(/^\d{4}$/);
    expect(res.body.rider_first_name).toEqual(expect.any(String));
    expect(res.body.rider_first_name).not.toContain(' ');
    expect(res.body.history.map((h) => h.status)).toEqual([
      'PLACED',
      'CONFIRMED',
      'PACKED',
      'OUT_FOR_DELIVERY',
    ]);
    expect(res.body.history[1].changed_by).toBe('ADMIN');
    expect(res.body.history[3].changed_by).toBe('RIDER');

    const delivered = await orderWith('DELIVERED');
    const done = (await delivered.owner.get(`/api/orders/${delivered.id}`)).body;
    expect(done).toMatchObject({
      delivery_code: null,
      payment_status: 'COLLECTED',
      is_final: true,
    });
  });

  it("another customer's order, an unknown id and a bad id", async () => {
    const { id, userId } = await orderWith('PLACED');
    const other = await someoneElse(userId);
    expect((await other.get(`/api/orders/${id}`)).status).toBe(404);
    expect((await other.get('/api/orders/999999')).status).toBe(404);
    expect((await other.get('/api/orders/abc')).status).toBe(422);
    expect((await client().get(`/api/orders/${id}`)).status).toBe(401);
  });
});

describe('cancelling (F25)', () => {
  it('T21 cancelling a CONFIRMED order restores stock and cancels the payment', async () => {
    const { id, owner } = await orderWith('CONFIRMED');
    const [items] = await pool.query(
      `SELECT oi.product_id, oi.quantity, p.stock_qty FROM order_items oi
       JOIN products p ON p.product_id = oi.product_id WHERE oi.order_id = ?`,
      [id]
    );
    const res = await owner.post(`/api/orders/${id}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      order_status: 'CANCELLED',
      payment_status: 'CANCELLED',
      can_cancel: false,
      is_final: true,
    });
    expect(res.body.history.at(-1)).toMatchObject({ status: 'CANCELLED', changed_by: 'YOU' });
    for (const item of items) {
      const [[{ stock_qty: now }]] = await pool.query(
        'SELECT stock_qty FROM products WHERE product_id = ?',
        [item.product_id]
      );
      expect(Number(now)).toBeCloseTo(Number(item.stock_qty) + Number(item.quantity), 2);
    }
    const again = await owner.post(`/api/orders/${id}/cancel`);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ERR_BAD_TRANSITION');
  });

  it('T22 a PACKED order cannot be cancelled by the customer; nothing changes', async () => {
    const { id, owner } = await orderWith('PACKED');
    const res = await owner.post(`/api/orders/${id}/cancel`);
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'ERR_BAD_TRANSITION',
      message: 'Orders can be cancelled only before they are packed',
    });
    const [[o]] = await pool.query(
      `SELECT o.order_status, p.status AS payment FROM orders o
       JOIN payments p ON p.order_id = o.order_id WHERE o.order_id = ?`,
      [id]
    );
    expect(o).toEqual({ order_status: 'PACKED', payment: 'PENDING' });
  });

  it("another customer's order answers 404 and stays as it was", async () => {
    const { id, userId } = await orderWith('PLACED');
    const other = await someoneElse(userId);
    expect((await other.post(`/api/orders/${id}/cancel`)).status).toBe(404);
    const [[{ order_status: status }]] = await pool.query(
      'SELECT order_status FROM orders WHERE order_id = ?',
      [id]
    );
    expect(status).toBe('PLACED');
  });
});
