// API tests: live updates (GET /api/events). A real HTTP server, because the streams stay open.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../src/app.js';
import { countStreams, heartbeat, MAX_STREAMS_PER_USER } from '../../src/modules/events/hub.js';
import { pool, resetTestDb } from './helpers.js';

let server;
let base;
const open = [];
const people = {
  admin: ['admin@fruita.local', 'Admin@12345'],
  rider: ['rider1@fruita.local', 'Rider@12345'],
  ali: ['ali@student.nust.edu.pk', 'Customer@123'],
  sara: ['sara@student.nust.edu.pk', 'Customer@123'],
};
const cookies = {};
const ids = {};

const call = (who, method, path, body) =>
  fetch(`${base}${path}`, {
    method,
    headers: {
      'X-Requested-With': 'fruita',
      ...(body && { 'Content-Type': 'application/json' }),
      ...(who && { Cookie: cookies[who] }),
    },
    body: body && JSON.stringify(body),
  });

// Opens a stream and collects what it sends.
async function listen(who) {
  const controller = new AbortController();
  const res = await fetch(`${base}/api/events`, {
    headers: { Cookie: cookies[who] },
    signal: controller.signal,
  });
  const stream = { res, text: '', ended: false, controller };
  open.push(stream);
  (async () => {
    const decoder = new TextDecoder();
    for await (const chunk of res.body) stream.text += decoder.decode(chunk);
  })()
    .catch(() => {})
    .finally(() => (stream.ended = true));
  stream.topics = () => [...stream.text.matchAll(/^event: (\w+)$/gm)].map((m) => m[1]);
  return stream;
}
const until = (check) => expect.poll(check, { timeout: 3000, interval: 20 });
const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

beforeAll(async () => {
  await resetTestDb({ withSeed: true });
  await new Promise((resolve) => (server = app.listen(0, resolve)));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const [who, [email, password]] of Object.entries(people)) {
    const res = await call(null, 'POST', '/api/auth/login', { email, password });
    cookies[who] = res.headers.get('set-cookie').split(';')[0];
    ids[who] = (await res.json()).user.user_id;
  }
});
afterEach(async () => {
  for (const stream of open.splice(0)) stream.controller.abort();
  await until(() => Object.values(ids).reduce((n, id) => n + countStreams(id), 0)).toBe(0);
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

describe('GET /api/events', () => {
  it('needs a logged-in user, and is never cached', async () => {
    expect((await call(null, 'GET', '/api/events')).status).toBe(401);
    const { res } = await listen('ali');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/^text\/event-stream/);
    expect(res.headers.get('cache-control')).toContain('no-cache');
  });

  it('an order change reaches staff and its own customer only, without any data', async () => {
    const [[order]] = await pool.query(
      "SELECT order_id, user_id FROM orders WHERE order_status = 'PLACED' ORDER BY order_id LIMIT 1"
    );
    const owner = Object.keys(ids).find((who) => ids[who] === order.user_id);
    await pool.query('UPDATE orders SET user_id = ? WHERE order_id = ?', [ids.ali, order.order_id]);
    const [admin, rider, ali, sara] = [
      await listen('admin'),
      await listen('rider'),
      await listen('ali'),
      await listen('sara'),
    ];
    const res = await call('admin', 'POST', `/api/admin/orders/${order.order_id}/status`, {
      status: 'CONFIRMED',
    });
    expect(res.status, owner).toBe(200);
    for (const s of [admin, rider, ali]) await until(s.topics).toEqual(['orders']);
    await settle();
    expect(sara.topics()).toEqual([]);
    expect(ali.text.replace(/^(: connected|event: orders|data: changed)?$/gm, '').trim()).toBe('');
  });

  it("a rider's claim reaches the admin and the order's customer", async () => {
    const [[order]] = await pool.query(
      `SELECT o.order_id FROM orders o WHERE o.order_status = 'PACKED'
       AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.order_id = o.order_id) LIMIT 1`
    );
    await pool.query('UPDATE orders SET user_id = ? WHERE order_id = ?', [
      ids.sara,
      order.order_id,
    ]);
    const [admin, ali, sara] = [await listen('admin'), await listen('ali'), await listen('sara')];
    const res = await call('rider', 'POST', `/api/rider/orders/${order.order_id}/claim`);
    expect(res.status).toBe(201);
    await until(admin.topics).toEqual(['orders']);
    await until(sara.topics).toEqual(['orders']);

    const { delivery_id: id } = (
      await pool.query('SELECT delivery_id FROM deliveries WHERE order_id = ?', [order.order_id])
    )[0][0];
    await call('rider', 'POST', `/api/rider/deliveries/${id}/pickup`);
    await until(sara.topics).toEqual(['orders', 'orders']);
    expect(ali.topics()).toEqual([]);
  });

  it('a stock change reaches everyone; a cart change only its owner; a refused change nobody', async () => {
    const [ali, sara] = [await listen('ali'), await listen('sara')];
    await call('ali', 'POST', '/api/cart/items', { product_id: 1, quantity: 1 });
    await until(ali.topics).toEqual(['me']);
    expect(
      (await call('ali', 'POST', '/api/cart/items', { product_id: 999999, quantity: 1 })).ok
    ).toBe(false);
    await call('admin', 'PATCH', '/api/admin/products/1/stock', { adjust_by: 5 });
    await until(ali.topics).toEqual(['me', 'catalog']);
    await until(sara.topics).toEqual(['catalog']);
  });

  it('blocking an account, by the admin or directly in MySQL, closes its stream', async () => {
    const ali = await listen('ali');
    await call('admin', 'POST', `/api/admin/users/${ids.ali}/block`, { reason: 'Test block' });
    await until(() => ali.ended).toBe(true);
    expect(ali.topics()).toContain('me'); // the page asks who is logged in, and logs out
    expect((await call('ali', 'GET', '/api/events')).status).toBe(401);

    const sara = await listen('sara');
    await heartbeat();
    await settle();
    expect(sara.ended).toBe(false);
    await pool.query(
      "UPDATE users SET status = 'BLOCKED', blocked_at = NOW(), blocked_reason = 'x' WHERE user_id = ?",
      [ids.sara]
    );
    await heartbeat();
    await until(() => sara.ended).toBe(true);
  });

  it('refuses more streams than one user needs', async () => {
    for (let i = 0; i < MAX_STREAMS_PER_USER; i += 1) await listen('admin');
    const { res } = await listen('admin');
    expect(res.status).toBe(429);
  });
});
