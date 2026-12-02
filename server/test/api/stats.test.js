// API tests: admin statistics (F49, F52, spec 10.10). The expected numbers come from separate
// SQL on the base tables, not from the views the API uses ("hand-checked", P6 gate).
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { splitSqlStatements } from '../../../db/scripts/lib.js';
import { client, loggedIn, pool, resetTestDb } from './helpers.js';

let admin;
const get = async (path) => {
  const res = await admin.get(`/api/admin/stats/${path}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body;
};
const one = async (sql, params) => (await pool.query(sql, params))[0][0];
const sum = (rows, key) => rows.reduce((total, r) => total + Number(r[key]), 0);

// Delivered orders of the last 30 days, straight from the base tables.
const DELIVERED = `FROM orders o JOIN deliveries d ON d.order_id = o.order_id
  WHERE o.order_status = 'DELIVERED' AND d.delivery_status = 'DELIVERED'
    AND d.delivered_at >= CURDATE() - INTERVAL 29 DAY`;

beforeAll(async () => {
  await resetTestDb({ withSeed: true });
  admin = await loggedIn('admin@fruita.local', 'Admin@12345');
});
afterAll(async () => pool.end());

describe('access and range', () => {
  it('only the admin; a bad, reversed or too long range is 422', async () => {
    const rider = await loggedIn('rider1@fruita.local', 'Rider@12345');
    expect((await client().get('/api/admin/stats/riders')).status).toBe(401);
    expect((await rider.get('/api/admin/stats/riders')).status).toBe(403);
    for (const q of ['from=2026-12-05&to=2026-12-01', 'from=soon', 'from=2001-01-01']) {
      expect((await admin.get(`/api/admin/stats/sales/daily?${q}`)).status, q).toBe(422);
    }
  });
});

describe('sales (F49)', () => {
  it('daily: 30 days by default, missing days are zero, totals match the base tables', async () => {
    const days = await get('sales/daily');
    expect(days).toHaveLength(30);
    expect(days.some((d) => d.orders_count === 0 && d.revenue === '0.00')).toBe(true);
    const real = await one(`SELECT COUNT(*) AS n, SUM(o.total_amount) AS revenue ${DELIVERED}`);
    expect(real.n).toBeGreaterThan(0);
    expect(sum(days, 'orders_count')).toBe(real.n);
    expect(sum(days, 'revenue')).toBeCloseTo(Number(real.revenue), 2);
  });

  it('weekly and monthly add up to the same totals; weeks start on Monday', async () => {
    const real = await one(`SELECT COUNT(*) AS n, SUM(o.total_amount) AS revenue ${DELIVERED}`);
    const weeks = await get('sales/weekly');
    const months = await get('sales/monthly');
    for (const rows of [weeks, months]) {
      expect(sum(rows, 'orders_count')).toBe(real.n);
      expect(sum(rows, 'revenue')).toBeCloseTo(Number(real.revenue), 2);
    }
    for (const w of weeks) expect(new Date(`${w.first_day}T00:00:00Z`).getUTCDay()).toBe(1);
    for (const m of months) expect(m.month).toMatch(/^\d{4}-\d{2}$/);
  });

  it('the range includes both of its days', async () => {
    const { day, n } = await one(
      `SELECT DATE_FORMAT(d.delivered_at, '%Y-%m-%d') AS day, COUNT(*) AS n ${DELIVERED}
       GROUP BY day ORDER BY day LIMIT 1`
    );
    expect(await get(`sales/daily?from=${day}&to=${day}`)).toEqual([
      { day, orders_count: n, revenue: expect.any(String) },
    ]);
  });
});

describe('top fruits and hostels (F49)', () => {
  it('top products match the delivered order lines, by revenue, and respect the limit', async () => {
    const top = await get('top-products');
    const [real] = await pool.query(
      `SELECT x.product_id, SUM(x.line_total) AS revenue, SUM(x.quantity) AS qty
       FROM order_items x WHERE x.order_id IN (SELECT o.order_id ${DELIVERED})
       GROUP BY x.product_id`
    );
    expect(top).toHaveLength(Math.min(10, real.length));
    for (const t of top) {
      const r = real.find((x) => x.product_id === t.product_id);
      expect([t.revenue, t.total_qty]).toEqual([r.revenue, r.qty]);
    }
    const revenues = top.map((t) => Number(t.revenue));
    expect(revenues).toEqual([...revenues].sort((a, b) => b - a));
    expect(await get('top-products?limit=3')).toHaveLength(3);
    expect((await admin.get('/api/admin/stats/top-products?limit=0')).status).toBe(422);
  });

  it('orders per hostel cover exactly the delivered hostel orders', async () => {
    const rows = await get('orders-per-hostel');
    const real = await one(
      `SELECT COUNT(*) AS n, SUM(o.total_amount) AS revenue ${DELIVERED} AND o.delivery_type = 'HOSTEL'`
    );
    expect(sum(rows, 'orders_count')).toBe(real.n);
    expect(sum(rows, 'revenue')).toBeCloseTo(Number(real.revenue), 2);
  });
});

describe('riders (F52)', () => {
  it('counts, cash and average minutes match the deliveries; idle riders show zero', async () => {
    const rows = await get('riders');
    expect(rows).toHaveLength(5);
    for (const r of rows) {
      const real = await one(
        `SELECT COALESCE(SUM(d.delivery_status = 'DELIVERED'), 0) AS delivered,
                COALESCE(SUM(d.delivery_status = 'FAILED'), 0) AS failed,
                COALESCE(SUM(IF(d.delivery_status = 'DELIVERED', o.total_amount, 0)), 0) AS cash,
                AVG(IF(d.delivery_status = 'DELIVERED',
                       TIMESTAMPDIFF(MINUTE, d.picked_up_at, d.delivered_at), NULL)) AS minutes
         FROM deliveries d JOIN orders o ON o.order_id = d.order_id
         WHERE d.rider_id = ? AND d.assigned_at >= CURDATE() - INTERVAL 29 DAY`,
        [r.rider_id]
      );
      expect(r.delivered).toBe(Number(real.delivered));
      expect(r.failed).toBe(Number(real.failed));
      expect(Number(r.cash_collected)).toBeCloseTo(Number(real.cash), 2);
      if (real.minutes === null) expect(r.avg_minutes).toBeNull();
      else expect(Number(r.avg_minutes)).toBeCloseTo(Number(real.minutes), 1);
    }
  });

  it("drill-down lists exactly that rider's delivered orders", async () => {
    const [best] = await get('riders');
    const orders = await get(`riders/${best.rider_id}/orders`);
    expect(orders).toHaveLength(best.delivered);
    expect(sum(orders, 'total_amount')).toBeCloseTo(Number(best.cash_collected), 2);
    expect((await admin.get('/api/admin/stats/riders/999999/orders')).status).toBe(404);
  });
});

describe('docs/queries.sql (spec 18.1)', () => {
  it('has at least 15 queries, every one runs, and the integrity check finds nothing', async () => {
    const file = new URL('../../../docs/queries.sql', import.meta.url);
    const statements = splitSqlStatements(await readFile(file, 'utf8'));
    const conn = await pool.getConnection(); // one session: @from_day and @to_day
    let last;
    let queries = 0;
    try {
      for (const sql of statements) {
        [last] = await conn.query(sql);
        if (!/^SET/i.test(sql)) queries += 1;
      }
    } finally {
      conn.release();
    }
    expect(queries).toBeGreaterThanOrEqual(15);
    expect(last).toEqual([]);
  });
});
