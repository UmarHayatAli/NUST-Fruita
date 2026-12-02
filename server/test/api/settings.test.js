// API tests: landing page editor, featured fruits and dashboard (F53, F43, spec 9.7, 10.9).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, loggedIn, pool, resetTestDb } from './helpers.js';

let admin;
const put = (key, value) => admin.put(`/api/admin/settings/${key}`).send({ value });
const publicSettings = async () => (await client().get('/api/catalog/settings/public')).body;
const featured = async () =>
  (await client().get('/api/catalog/featured')).body.map((p) => p.product_id).sort((a, b) => a - b);

beforeAll(async () => {
  await resetTestDb({ withSeed: true });
  admin = await loggedIn('admin@fruita.local', 'Admin@12345');
});
afterAll(async () => pool.end());

describe('only the admin', () => {
  it('guest 401, customer 403', async () => {
    const customer = await loggedIn('ali@student.nust.edu.pk', 'Customer@123');
    for (const path of ['settings', 'dashboard']) {
      expect((await client().get(`/api/admin/${path}`)).status).toBe(401);
      expect((await customer.get(`/api/admin/${path}`)).status).toBe(403);
    }
    expect((await customer.put('/api/admin/featured').send({ product_ids: [] })).status).toBe(403);
  });
});

describe('settings (F53)', () => {
  it('lists the editable settings; a change is public at once and records who did it', async () => {
    expect((await admin.get('/api/admin/settings')).body).toHaveLength(7);
    const res = await put('hero_title', '  Mango season is here  ');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      setting_value: 'Mango season is here',
      updated_by_name: 'Store Admin',
    });
    expect((await publicSettings()).hero_title).toBe('Mango season is here');
  });

  it('checks every value and refuses unknown settings', async () => {
    const bad = [
      ['hero_title', ''],
      ['hero_title', 'x'.repeat(101)],
      ['hero_title', undefined],
      ['support_whatsapp', '12345'],
      ['default_slot_capacity', '0'],
      ['store_open', 'maybe'],
      ['badge_fresh_product_ids', '5;DROP'],
    ];
    for (const [key, value] of bad) {
      const res = await put(key, value);
      expect(res.status, `${key}=${value}`).toBe(422);
      expect(res.body.error.details.field).toBe(key);
    }
    expect((await put('banner_text', '')).status).toBe(200);
    expect((await put('badge_fresh_product_ids', '5, 6 ,23')).body.setting_value).toBe('5,6,23');
    for (const key of ['secret', 'constructor', '__proto__']) {
      expect((await put(key, 'x')).status, key).toBe(404);
    }
  });

  it('a new slot without a capacity uses default_slot_capacity', async () => {
    await put('default_slot_capacity', '17');
    const [[{ date }]] = await pool.query(
      "SELECT DATE_FORMAT(CURDATE() + INTERVAL 25 DAY, '%Y-%m-%d') AS date"
    );
    const slot = { date, start_time: '06:00', end_time: '07:00' };
    expect((await admin.post('/api/admin/slots').send(slot)).body.max_orders).toBe(17);
  });

  it('closing the store stops checkout', async () => {
    await put('store_open', 'false');
    expect((await publicSettings()).store_open).toBe(false);
    const sara = await loggedIn('sara@student.nust.edu.pk', 'Customer@123');
    const order = {
      slot_id: 1,
      whatsapp_number: '03001234567',
      delivery_type: 'HOME',
      house_no: '1',
      street_area: 'G-11',
    };
    expect((await sara.post('/api/orders').send(order)).body.error.code).toBe('ERR_STORE_CLOSED');
    await put('store_open', 'true');
    expect((await publicSettings()).store_open).toBe(true);
  });
});

describe('featured fruits (F53)', () => {
  const set = (product_ids) => admin.put('/api/admin/featured').send({ product_ids });

  it('replaces the list; an empty list features nothing', async () => {
    expect((await set([1, 6, 6, 17])).body).toEqual({ product_ids: [1, 6, 17] });
    expect(await featured()).toEqual([1, 6, 17]);
    await set([]);
    expect(await featured()).toEqual([]);
  });

  it('refuses unknown products and too many, and then changes nothing', async () => {
    await set([1]);
    expect((await set([6, 9999])).status).toBe(422);
    expect((await set(Array.from({ length: 13 }, (_, i) => i + 1))).status).toBe(422);
    expect(await featured()).toEqual([1]);
  });
});

describe('dashboard (spec 10.9)', () => {
  it('matches the base tables', async () => {
    const res = await admin.get('/api/admin/dashboard');
    expect(res.status).toBe(200);
    const [[real]] = await pool.query(
      `SELECT (SELECT COUNT(*) FROM orders WHERE DATE(placed_at) = CURDATE()) AS orders_today,
              (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o JOIN deliveries d USING (order_id)
               WHERE d.delivery_status = 'DELIVERED' AND DATE(d.delivered_at) = CURDATE()) AS revenue_today,
              (SELECT COALESCE(SUM(o.total_amount), 0) FROM orders o JOIN deliveries d USING (order_id)
               WHERE d.delivery_status = 'DELIVERED'
                 AND YEAR(d.delivered_at) = YEAR(CURDATE())
                 AND MONTH(d.delivered_at) = MONTH(CURDATE())) AS revenue_month,
              (SELECT COUNT(*) FROM orders WHERE order_status = 'PLACED') AS placed_waiting,
              4 AS active_riders`
    );
    expect(res.body).toEqual(real);
  });
});
