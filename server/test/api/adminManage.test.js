// API tests: the admin's management screens (F04, F44, F46, F48, spec 10.9): riders, users,
// hostels and slots, against the demo data. T32 for riders is in adminOrders.test.js.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, insertUser, loggedIn, pool, resetTestDb } from './helpers.js';

let admin;
const field = (res) => res.body.error.details?.field;
const idOf = async (email) =>
  (await pool.query('SELECT user_id FROM users WHERE email = ?', [email]))[0][0].user_id;
// A date `days` from now in Pakistan, as YYYY-MM-DD.
const day = async (days) =>
  (
    await pool.query("SELECT DATE_FORMAT(CURDATE() + INTERVAL ? DAY, '%Y-%m-%d') AS d", [days])
  )[0][0].d;

beforeAll(async () => {
  await resetTestDb({ withSeed: true });
  admin = await loggedIn('admin@fruita.local', 'Admin@12345');
});
afterAll(async () => pool.end());

describe('only the admin', () => {
  it('guest 401, customer and rider 403', async () => {
    const customer = await loggedIn('ali@student.nust.edu.pk', 'Customer@123');
    const rider = await loggedIn('rider1@fruita.local', 'Rider@12345');
    for (const path of ['users', 'riders', 'hostels', 'slots']) {
      expect((await client().get(`/api/admin/${path}`)).status).toBe(401);
      expect((await customer.get(`/api/admin/${path}`)).status).toBe(403);
      expect((await rider.get(`/api/admin/${path}`)).status).toBe(403);
    }
  });
});

describe('riders (F46)', () => {
  const body = (o = {}) => ({
    full_name: 'Bilal Khan',
    email: 'bilal@fruita.local',
    phone: '03111234567',
    vehicle_type: 'Motorbike',
    temp_password: 'Temp12345',
    ...o,
  });

  it('creates a rider who must choose a new password at the first login', async () => {
    const res = await admin.post('/api/admin/riders').send(body());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      full_name: 'Bilal Khan',
      status: 'ACTIVE',
      is_available: true,
      open_deliveries: 0,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/password|Temp12345/);
    const rider = await loggedIn('bilal@fruita.local', 'Temp12345');
    const blocked = await rider.get('/api/rider/available');
    expect(blocked.body.error.code).toBe('ERR_PASSWORD_CHANGE_REQUIRED');
    await rider
      .post('/api/auth/change-password')
      .send({ current_password: 'Temp12345', new_password: 'MyOwn1234' });
    expect((await rider.get('/api/rider/available')).status).toBe(200);
  });

  it('refuses a duplicate email and bad fields, and leaves no half-made account', async () => {
    const dup = await admin.post('/api/admin/riders').send(body());
    expect(dup.status).toBe(409);
    expect(field(dup)).toBe('email');
    expect(field(await admin.post('/api/admin/riders').send(body({ phone: '1' })))).toBe('phone');
    expect(
      field(await admin.post('/api/admin/riders').send(body({ temp_password: 'short' })))
    ).toBe('temp_password');
    const [[{ n }]] = await pool.query(
      `SELECT COUNT(*) AS n FROM users u LEFT JOIN riders r ON r.rider_id = u.user_id
       WHERE u.role = 'RIDER' AND r.rider_id IS NULL`
    );
    expect(n).toBe(0);
  });

  it('edits only what is sent; customers are not riders', async () => {
    const id = await idOf('bilal@fruita.local');
    const res = await admin.patch(`/api/admin/riders/${id}`).send({ phone: '03119999999' });
    expect(res.body).toMatchObject({ phone: '03119999999', vehicle_type: 'Motorbike' });
    const cleared = await admin.patch(`/api/admin/riders/${id}`).send({ vehicle_type: '' });
    expect(cleared.body).toMatchObject({ vehicle_type: null, full_name: 'Bilal Khan' });
    const customer = await idOf('ali@student.nust.edu.pk');
    expect(
      (await admin.patch(`/api/admin/riders/${customer}`).send({ phone: '03110000000' })).status
    ).toBe(404);
  });
});

describe('users (F48)', () => {
  it('lists with search and filters, never with a password hash', async () => {
    const all = await admin.get('/api/admin/users?page_size=100');
    expect(all.status).toBe(200);
    expect(JSON.stringify(all.body)).not.toMatch(/password_hash|\$2[aby]\$/);
    const riders = await admin.get('/api/admin/users?role=RIDER&page_size=100');
    expect(riders.body.data.every((u) => u.role === 'RIDER')).toBe(true);
    const blocked = await admin.get('/api/admin/users?status=BLOCKED');
    expect(blocked.body.data.map((u) => u.email)).toContain('blocked@example.com');
    const search = await admin.get('/api/admin/users?q=sara');
    expect(search.body.data.map((u) => u.email)).toEqual(['sara@student.nust.edu.pk']);
    expect((await admin.get('/api/admin/users?role=BOSS')).status).toBe(422);
  });

  it('shows the profile with saved addresses and orders', async () => {
    const id = await idOf('ali@student.nust.edu.pk');
    const res = await admin.get(`/api/admin/users/${id}`);
    expect(res.body.addresses).toHaveLength(2);
    expect(res.body.orders.length).toBeGreaterThan(0);
    expect(JSON.stringify(res.body)).not.toMatch(/password_hash|\$2[aby]\$/);
    expect((await admin.get('/api/admin/users/999999')).status).toBe(404);
  });

  it('blocks with a reason (the session ends at once) and unblocks', async () => {
    const id = await idOf('hamza@gmail.com');
    const hamza = await loggedIn('hamza@gmail.com', 'Customer@123');
    expect(field(await admin.post(`/api/admin/users/${id}/block`).send({}))).toBe('reason');
    const res = await admin.post(`/api/admin/users/${id}/block`).send({ reason: 'Fake orders' });
    expect(res.body).toMatchObject({ status: 'BLOCKED', blocked_reason: 'Fake orders' });
    expect((await hamza.get('/api/auth/me')).status).toBe(401);
    const back = await admin.post(`/api/admin/users/${id}/unblock`);
    expect(back.body).toMatchObject({ status: 'ACTIVE', blocked_reason: null });
    expect((await loggedIn('hamza@gmail.com', 'Customer@123')).get).toBeTypeOf('function');
  });

  it('T32 the users screen cannot block a rider with an open delivery either', async () => {
    const [[busy]] = await pool.query(
      "SELECT rider_id FROM deliveries WHERE delivery_status IN ('ASSIGNED','PICKED_UP') LIMIT 1"
    );
    const res = await admin
      .post(`/api/admin/users/${busy.rider_id}/block`)
      .send({ reason: 'Trying anyway' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_IN_USE');
  });

  it('resets a password: generated or given, shown once, must be changed', async () => {
    const id = await idOf('sara@student.nust.edu.pk');
    const url = `/api/admin/users/${id}/reset-password`;
    const gen = await admin.post(url).send({});
    expect(gen.body.temp_password).toMatch(/^[a-z2-9]{10}$/);
    const sara = await loggedIn('sara@student.nust.edu.pk', gen.body.temp_password);
    expect((await sara.get('/api/cart')).body.error.code).toBe('ERR_PASSWORD_CHANGE_REQUIRED');
    const given = await admin.post(url).send({ temp_password: 'Chosen123' });
    expect(given.body).toEqual({ temp_password: 'Chosen123' });
    expect(field(await admin.post(url).send({ temp_password: 'weak' }))).toBe('temp_password');
    const [[row]] = await pool.query('SELECT password_hash FROM users WHERE user_id = ?', [id]);
    expect(row.password_hash).toMatch(/^\$2[aby]\$12\$/);
  });

  it('an admin cannot block or reset an admin, not even themselves', async () => {
    const other = await insertUser({ email: 'second.admin@x.com', role: 'ADMIN' });
    for (const id of [other, await idOf('admin@fruita.local')]) {
      const base = `/api/admin/users/${id}`;
      expect((await admin.post(`${base}/block`).send({ reason: 'No reason' })).status).toBe(403);
      expect((await admin.post(`${base}/unblock`)).status).toBe(403);
      expect((await admin.post(`${base}/reset-password`).send({})).status).toBe(403);
    }
  });
});

describe('hostels (F44)', () => {
  it('adds, renames, switches off and refuses duplicates', async () => {
    const made = await admin
      .post('/api/admin/hostels')
      .send({ hostel_name: 'Attar', gender_type: 'MALE' });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ is_active: true });
    const url = `/api/admin/hostels/${made.body.hostel_id}`;
    expect((await admin.patch(url).send({ hostel_name: 'Attar 1' })).body.hostel_name).toBe(
      'Attar 1'
    );
    const publicNames = async () =>
      (await client().get('/api/catalog/hostels')).body.map((h) => h.hostel_name);
    expect(await publicNames()).toContain('Attar 1');
    await admin.patch(url).send({ is_active: false });
    expect(await publicNames()).not.toContain('Attar 1');
    const list = (await admin.get('/api/admin/hostels')).body;
    expect(list.find((h) => h.hostel_name === 'Attar 1').is_active).toBe(false);

    const dup = await admin
      .post('/api/admin/hostels')
      .send({ hostel_name: 'Ghazali', gender_type: 'MALE' });
    expect(dup.status).toBe(409);
    expect(field(dup)).toBe('hostel_name');
    expect((await admin.patch('/api/admin/hostels/9999').send({ is_active: true })).status).toBe(
      404
    );
  });
});

describe('slots (F44)', () => {
  it('adds a slot; refuses past, reversed and duplicate times', async () => {
    const date = await day(20);
    const slot = { date, start_time: '08:00', end_time: '09:30', max_orders: 12 };
    const res = await admin.post('/api/admin/slots').send(slot);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ ...slot, used_count: 0, remaining: 12, is_active: true });
    expect((await admin.post('/api/admin/slots').send(slot)).status).toBe(409);
    expect(field(await admin.post('/api/admin/slots').send({ ...slot, date: await day(-1) }))).toBe(
      'start_time'
    );
    expect(field(await admin.post('/api/admin/slots').send({ ...slot, end_time: '07:00' }))).toBe(
      'end_time'
    );
  });

  it('the capacity cannot go below the orders already in the slot (409)', async () => {
    const [[s]] = await pool.query(
      `SELECT slot_id, COUNT(*) AS used FROM orders WHERE order_status <> 'CANCELLED'
       GROUP BY slot_id HAVING used >= 2 LIMIT 1`
    );
    const url = `/api/admin/slots/${s.slot_id}`;
    const low = await admin.patch(url).send({ max_orders: s.used - 1 });
    expect(low.status).toBe(409);
    expect(field(low)).toBe('max_orders');
    expect((await admin.patch(url).send({ max_orders: s.used })).body.remaining).toBe(0);
    const off = await admin.patch(url).send({ is_active: false });
    expect(off.body).toMatchObject({ is_active: false, max_orders: s.used });
    expect((await admin.patch(url).send({})).status).toBe(422);
  });

  it('deletes a slot no order has used; a used slot is refused and kept (D79)', async () => {
    const date = await day(21);
    const made = await admin
      .post('/api/admin/slots')
      .send({ date, start_time: '06:00', end_time: '07:00', max_orders: 5 });
    const url = `/api/admin/slots/${made.body.slot_id}`;
    expect((await admin.delete(url)).status).toBe(204);
    expect((await admin.get(`/api/admin/slots?from=${date}&to=${date}`)).body).toEqual([]);
    expect((await admin.delete(url)).status).toBe(404);

    const [[used]] = await pool.query('SELECT slot_id FROM orders LIMIT 1');
    const refused = await admin.delete(`/api/admin/slots/${used.slot_id}`);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('ERR_IN_USE');
    const [[kept]] = await pool.query(
      'SELECT COUNT(*) AS n FROM delivery_slots WHERE slot_id = ?',
      [used.slot_id]
    );
    expect(kept.n).toBe(1);
  });

  it('copies a week, skipping start times that already exist', async () => {
    const [[{ monday, next }]] = await pool.query(
      `SELECT DATE_FORMAT(CURDATE() - INTERVAL WEEKDAY(CURDATE()) DAY + INTERVAL 70 DAY, '%Y-%m-%d') AS monday,
              DATE_FORMAT(CURDATE() - INTERVAL WEEKDAY(CURDATE()) DAY + INTERVAL 77 DAY, '%Y-%m-%d') AS next`
    );
    const add = (date, start_time, end_time) =>
      admin.post('/api/admin/slots').send({ date, start_time, end_time, max_orders: 7 });
    await add(monday, '10:00', '12:00');
    await add(monday, '17:00', '19:00');
    await add(next, '10:00', '11:00'); // already there
    const copy = { from_monday: monday, to_monday: next };
    const res = await admin.post('/api/admin/slots/copy-week').send(copy);
    expect(res.body).toEqual({ created: 1, skipped: 1 });
    const list = (await admin.get(`/api/admin/slots?from=${next}&to=${next}`)).body;
    expect(list.map((s) => [s.start_time, s.end_time, s.max_orders])).toEqual([
      ['10:00', '11:00', 7],
      ['17:00', '19:00', 7],
    ]);
    expect((await admin.post('/api/admin/slots/copy-week').send(copy)).body.created).toBe(0);
    const notMonday = await admin
      .post('/api/admin/slots/copy-week')
      .send({ from_monday: '2026-12-02', to_monday: next });
    expect(field(notMonday)).toBe('from_monday');
  });
});
