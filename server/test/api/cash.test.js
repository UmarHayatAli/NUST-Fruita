// API tests: cash with riders (D84). The admin receives a rider's cash; the rider sees what is
// held and what was handed over. Runs against the demo data, where riders hold delivered cash.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, loggedIn, pool, resetTestDb } from './helpers.js';

let admin;
let r1;
let riderId;

beforeAll(async () => {
  await resetTestDb({ withSeed: true });
  admin = await loggedIn('admin@fruita.local', 'Admin@12345');
  r1 = await loggedIn('rider1@fruita.local', 'Rider@12345');
  [[{ user_id: riderId }]] = await pool.query(
    "SELECT user_id FROM users WHERE email = 'rider1@fruita.local'"
  );
});
afterAll(async () => pool.end());

describe('who may see and move cash', () => {
  it('guest 401; rider and customer cannot use the admin cash pages; admin has no rider cash', async () => {
    const customer = await loggedIn('ali@student.nust.edu.pk', 'Customer@123');
    expect((await client().get('/api/admin/cash')).status).toBe(401);
    expect((await r1.get('/api/admin/cash')).status).toBe(403);
    expect(
      (
        await customer
          .post(`/api/admin/cash/riders/${riderId}/receive`)
          .send({ expected_amount: 1 })
      ).status
    ).toBe(403);
    expect((await admin.get('/api/rider/me/cash')).status).toBe(403);
  });
});

describe('the admin receives cash', () => {
  let held;

  it('lists every rider with collected, handed over and holding', async () => {
    const res = await admin.get('/api/admin/cash');
    expect(res.status).toBe(200);
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM riders');
    expect(res.body.riders).toHaveLength(n);
    held = res.body.riders.find((r) => r.rider_id === riderId);
    expect(Number(held.holding_amount)).toBeGreaterThan(0);
    expect(Number(held.collected_total)).toBe(Number(held.holding_amount));
  });

  it('the rider detail lists each held order, adding up to the held amount', async () => {
    const res = await admin.get(`/api/admin/cash/riders/${riderId}`);
    expect(res.status).toBe(200);
    const sum = res.body.held.reduce((a, p) => a + Number(p.amount), 0);
    expect(sum).toBeCloseTo(Number(held.holding_amount));
    expect(res.body.held).toHaveLength(held.holding_orders);
  });

  it('a wrong amount is refused with 409 ERR_CASH_CHANGED', async () => {
    const res = await admin
      .post(`/api/admin/cash/riders/${riderId}/receive`)
      .send({ expected_amount: Number(held.holding_amount) + 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_CASH_CHANGED');
  });

  it('a missing amount is a validation error', async () => {
    const res = await admin.post(`/api/admin/cash/riders/${riderId}/receive`).send({});
    expect(res.status).toBe(422);
  });

  it('the right amount is received; receiving again finds nothing', async () => {
    const url = `/api/admin/cash/riders/${riderId}/receive`;
    const res = await admin.post(url).send({ expected_amount: held.holding_amount });
    expect(res.status).toBe(201);
    expect(Number(res.body.amount)).toBe(Number(held.holding_amount));
    expect(res.body.orders_count).toBe(held.holding_orders);
    const again = await admin.post(url).send({ expected_amount: held.holding_amount });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ERR_NOTHING_TO_RECEIVE');
  });

  it('the handover shows in the overview with the admin who received it', async () => {
    const res = await admin.get('/api/admin/cash');
    expect(res.body.recent[0]).toMatchObject({
      rider_id: riderId,
      received_by_name: expect.any(String),
    });
    expect(Number(res.body.received_today.amount)).toBe(Number(held.holding_amount));
    const now = res.body.riders.find((r) => r.rider_id === riderId);
    expect(Number(now.holding_amount)).toBe(0);
    expect(Number(now.handed_over_total)).toBe(Number(held.holding_amount));
  });

  it('an unknown rider is 404', async () => {
    expect((await admin.get('/api/admin/cash/riders/99999')).status).toBe(404);
  });
});

describe("the rider's own cash", () => {
  it('shows holding, handed over today, totals and the handover list', async () => {
    const res = await r1.get('/api/rider/me/cash');
    expect(res.status).toBe(200);
    expect(Number(res.body.holding_amount)).toBe(0);
    expect(res.body.held).toEqual([]);
    expect(Number(res.body.handed_over_today)).toBe(Number(res.body.handed_over_total));
    expect(Number(res.body.collected_total)).toBe(Number(res.body.handed_over_total));
    expect(res.body.handovers).toHaveLength(1);
  });

  it('full-history stats match the total collected', async () => {
    const stats = await r1.get('/api/rider/me/stats');
    const cash = await r1.get('/api/rider/me/cash');
    expect(Number(stats.body.cash_collected)).toBe(Number(cash.body.collected_total));
  });
});

describe('admin rider statistics count cash on the day it was collected', () => {
  it('matches the rider stats for the same day range', async () => {
    const [[{ day }]] = await pool.query(
      "SELECT DATE_FORMAT(MAX(collected_at), '%Y-%m-%d') AS day FROM payments WHERE collected_by = ?",
      [riderId]
    );
    const q = `?from=${day}&to=${day}`;
    const adminRow = (await admin.get(`/api/admin/stats/riders${q}`)).body.find(
      (r) => r.rider_id === riderId
    );
    const own = (await r1.get(`/api/rider/me/stats${q}`)).body;
    expect(Number(adminRow.cash_collected)).toBe(Number(own.cash_collected));
    expect(adminRow.delivered).toBe(own.delivered);
  });
});

describe('dashboard alert', () => {
  it('lists riders still holding cash from an earlier day, and counts them in the bell', async () => {
    const res = await admin.get('/api/admin/alerts');
    const [[{ n }]] = await pool.query(
      'SELECT COUNT(*) AS n FROM v_rider_cash WHERE holding_since < CURDATE()'
    );
    expect(res.body.cash_held).toHaveLength(n);
    expect(res.body.cash_held.some((r) => r.rider_id === riderId)).toBe(false); // handed over above
  });
});
