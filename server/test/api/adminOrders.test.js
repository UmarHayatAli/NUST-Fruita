// API tests: the admin's orders (F47, spec 10.9, 5.2-5.5) and the parts of riders, slots and
// alerts that Phase 5 needs. Spec tests T19, T20, T29, T31, T32 (and the admin side of T30),
// against the demo data. Rider steps (pickup) are done with the stored procedures directly;
// the rider API comes in the next step.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, insertUser, loggedIn, pool, resetTestDb } from './helpers.js';

let admin;
const rider = {}; // email -> user_id

beforeAll(async () => {
  await resetTestDb({ withSeed: true });
  admin = await loggedIn('admin@fruita.local', 'Admin@12345');
  const [riders] = await pool.query("SELECT user_id, email FROM users WHERE role = 'RIDER'");
  for (const r of riders) rider[r.email.split('@')[0]] = r.user_id;
});
afterAll(async () => pool.end());

// The first order (by id) matching the condition.
async function orderWhere(sql, params = []) {
  const [[row]] = await pool.query(
    `SELECT o.order_id FROM orders o WHERE ${sql} ORDER BY o.order_id LIMIT 1`,
    params
  );
  return row?.order_id;
}
// A PACKED order that no rider holds and that never failed.
const freePacked = () =>
  orderWhere(
    "o.order_status = 'PACKED' AND NOT EXISTS (SELECT 1 FROM deliveries d WHERE d.order_id = o.order_id)"
  );
const pickup = async (orderId) => {
  const [[d]] = await pool.query(
    "SELECT delivery_id, rider_id FROM deliveries WHERE order_id = ? AND delivery_status = 'ASSIGNED'",
    [orderId]
  );
  await pool.query('CALL start_delivery(?, ?)', [d.delivery_id, d.rider_id]);
  return d;
};
const url = (id, action = '') => `/api/admin/orders/${id}${action ? `/${action}` : ''}`;

describe('only the admin', () => {
  it('customer and rider get 403, guest 401', async () => {
    await insertUser({ email: 'ao.customer@x.com' });
    expect((await (await loggedIn('ao.customer@x.com')).get('/api/admin/orders')).status).toBe(403);
    const r = await loggedIn('rider1@fruita.local', 'Rider@12345');
    expect((await r.post(url(1, 'status')).send({ status: 'CONFIRMED' })).status).toBe(403);
    expect((await client().get('/api/admin/alerts')).status).toBe(401);
  });
});

describe('orders list (F47)', () => {
  it('lists every order, newest first, with customer, slot, payment and rider', async () => {
    const res = await admin.get('/api/admin/orders?page_size=100');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(30);
    const times = res.body.data.map((o) => new Date(o.placed_at).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
    expect(res.body.data[0]).toMatchObject({
      order_id: expect.any(Number),
      customer_name: expect.any(String),
      order_status: expect.any(String),
      payment_status: expect.any(String),
      slot: { date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
    });
  });

  it('filters by status, search (order number or customer) and date range', async () => {
    const packed = await admin.get('/api/admin/orders?status=PACKED');
    expect(packed.body.total).toBe(4);
    expect(packed.body.data.every((o) => o.order_status === 'PACKED')).toBe(true);

    const one = await admin.get('/api/admin/orders?q=%237'); // "#7"
    expect(one.body.data.map((o) => o.order_id)).toEqual([7]);
    const byName = await admin.get('/api/admin/orders?q=sara&page_size=100');
    expect(byName.body.total).toBeGreaterThan(0);
    expect(byName.body.data.every((o) => o.customer_email.startsWith('sara'))).toBe(true);

    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
    const future = await admin.get('/api/admin/orders?from=2099-01-01');
    expect(future.body.total).toBe(0);
    const upToToday = await admin.get(`/api/admin/orders?to=${today}`);
    expect(upToToday.body.total).toBe(30);
  });

  it('rejects bad filters with 422', async () => {
    expect((await admin.get('/api/admin/orders?status=LOST')).status).toBe(422);
    expect((await admin.get('/api/admin/orders?from=2026-12-05&to=2026-12-01')).status).toBe(422);
  });
});

describe('order page (F47)', () => {
  it('shows everything, the code while out for delivery, history with names, valid actions', async () => {
    const id = await orderWhere("o.order_status = 'OUT_FOR_DELIVERY'");
    const res = await admin.get(url(id));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      order_id: id,
      order_status: 'OUT_FOR_DELIVERY',
      customer_phone: expect.any(String),
      payment_status: 'PENDING',
      delivery_code: expect.stringMatching(/^\d{4}$/),
      can_confirm: false,
      can_pack: false,
      can_cancel: false,
      can_assign: false,
      can_reschedule: false,
      can_admin_complete: true,
    });
    expect(res.body.history.map((h) => h.status)).toEqual([
      'PLACED',
      'CONFIRMED',
      'PACKED',
      'OUT_FOR_DELIVERY',
    ]);
    expect(res.body.history[1]).toMatchObject({
      changed_by_name: 'Store Admin',
      changed_by_role: 'ADMIN',
    });
    expect(res.body.deliveries.at(-1)).toMatchObject({ delivery_status: 'PICKED_UP' });
    expect(res.body.deliveries.at(-1)).not.toHaveProperty('delivery_code');
    expect((await admin.get(url(999999))).status).toBe(404);
  });
});

describe('status changes (spec 5.2)', () => {
  it('T19 confirm, then pack: two more history rows with the admin as changed_by', async () => {
    const id = await orderWhere("o.order_status = 'PLACED'");
    const confirmed = await admin.post(url(id, 'status')).send({ status: 'CONFIRMED' });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body).toMatchObject({ order_status: 'CONFIRMED', can_pack: true });
    const packed = await admin.post(url(id, 'status')).send({ status: 'PACKED' });
    expect(packed.body).toMatchObject({ order_status: 'PACKED', can_assign: true });
    const [rows] = await pool.query(
      `SELECT h.status, u.role FROM order_status_history h JOIN users u ON u.user_id = h.changed_by
       WHERE h.order_id = ? ORDER BY h.history_id`,
      [id]
    );
    expect(rows).toEqual([
      { status: 'PLACED', role: 'CUSTOMER' },
      { status: 'CONFIRMED', role: 'ADMIN' },
      { status: 'PACKED', role: 'ADMIN' },
    ]);
  });

  it('T20 PLACED straight to PACKED is refused; other targets are not allowed at all', async () => {
    const id = await orderWhere("o.order_status = 'PLACED'");
    const res = await admin.post(url(id, 'status')).send({ status: 'PACKED' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_BAD_TRANSITION');
    expect((await admin.post(url(id, 'status')).send({ status: 'DELIVERED' })).status).toBe(422);
    expect((await admin.post(url(999999, 'status')).send({ status: 'CONFIRMED' })).status).toBe(
      404
    );
  });
});

describe('cancel (admin)', () => {
  it('cancels a PACKED order nobody holds: stock back, payment cancelled', async () => {
    const id = await freePacked();
    const res = await admin.post(url(id, 'cancel'));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ order_status: 'CANCELLED', payment_status: 'CANCELLED' });
    expect(res.body.history.at(-1)).toMatchObject({
      status: 'CANCELLED',
      changed_by_role: 'ADMIN',
    });
  });

  it('refuses while a rider holds the order, and after delivery', async () => {
    const held = await orderWhere(
      "o.order_status = 'PACKED' AND EXISTS (SELECT 1 FROM deliveries d WHERE d.order_id = o.order_id AND d.delivery_status = 'ASSIGNED')"
    );
    expect((await admin.post(url(held, 'cancel'))).body.error.code).toBe('ERR_BAD_TRANSITION');
    const done = await orderWhere("o.order_status = 'DELIVERED'");
    expect((await admin.post(url(done, 'cancel'))).status).toBe(409);
  });
});

describe('assign and reassign (spec 5.3)', () => {
  it('T31 reassigning an ASSIGNED order replaces the old row; after pickup it is refused', async () => {
    // Make a fresh PACKED order from a PLACED one.
    const id = await orderWhere("o.order_status = 'PLACED'");
    await admin.post(url(id, 'status')).send({ status: 'CONFIRMED' });
    await admin.post(url(id, 'status')).send({ status: 'PACKED' });

    const first = await admin.post(url(id, 'assign')).send({ rider_id: rider.rider1 });
    expect(first.status).toBe(200);
    expect(first.body.deliveries).toHaveLength(1);
    expect(first.body.deliveries[0]).toMatchObject({
      rider_id: rider.rider1,
      delivery_status: 'ASSIGNED',
    });
    const oldId = first.body.deliveries[0].delivery_id;

    // A page that still showed "no rider" cannot take the order away (D72).
    const stale = await admin.post(url(id, 'assign')).send({ rider_id: rider.rider2 });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('ERR_ALREADY_CLAIMED');

    const second = await admin
      .post(url(id, 'assign'))
      .send({ rider_id: rider.rider2, current_delivery_id: oldId });
    expect(second.body.deliveries).toHaveLength(1); // the old row is gone
    expect(second.body.deliveries[0]).toMatchObject({ rider_id: rider.rider2 });
    const [[{ n }]] = await pool.query(
      'SELECT COUNT(*) AS n FROM deliveries WHERE delivery_id = ?',
      [oldId]
    );
    expect(n).toBe(0);

    await pickup(id); // rider2 picks it up
    const late = await admin.post(url(id, 'assign')).send({
      rider_id: rider.rider3,
      current_delivery_id: second.body.deliveries[0].delivery_id,
    });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('ERR_BAD_TRANSITION'); // now OUT_FOR_DELIVERY
  });

  it('only available, active riders; only PACKED orders', async () => {
    const id = await freePacked();
    const off = await admin.post(url(id, 'assign')).send({ rider_id: rider.rider5 }); // unavailable
    expect(off.status).toBe(409);
    expect(off.body.error.code).toBe('ERR_RIDER_UNAVAILABLE');
    const confirmed = await orderWhere("o.order_status = 'CONFIRMED'");
    expect(
      (await admin.post(url(confirmed, 'assign')).send({ rider_id: rider.rider1 })).body.error.code
    ).toBe('ERR_BAD_TRANSITION');
    expect((await admin.post(url(id, 'assign')).send({})).status).toBe(422);
  });
});

describe('reschedule (spec 5.5)', () => {
  const WHY = 'The rider was ill';
  const freeSlot = async (excludeSlot) => {
    const [[s]] = await pool.query(
      'SELECT slot_id FROM v_available_slots WHERE slot_id <> ? ORDER BY remaining DESC LIMIT 1',
      [excludeSlot]
    );
    return s.slot_id;
  };

  // As if the slot the customer chose has passed.
  const missSlot = (id) =>
    pool.query(
      `UPDATE orders SET slot_id = (SELECT MIN(slot_id) FROM delivery_slots WHERE slot_date < CURDATE())
       WHERE order_id = ?`,
      [id]
    );

  it("the customer's slot stays while it can still be used (D73)", async () => {
    const [slot] = await pool.query(
      `INSERT INTO delivery_slots (slot_date, start_time, end_time)
       VALUES (CURDATE() + INTERVAL 41 DAY, '06:00', '07:00')`
    );
    const id = await orderWhere("o.order_status = 'CONFIRMED'");
    await pool.query('UPDATE orders SET slot_id = ? WHERE order_id = ?', [slot.insertId, id]);
    expect((await admin.get(url(id))).body.can_reschedule).toBe(false);
    const to = await freeSlot(slot.insertId);
    const refused = await admin.post(url(id, 'reschedule')).send({ slot_id: to, reason: WHY });
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('ERR_BAD_TRANSITION');

    await pool.query('UPDATE delivery_slots SET is_active = FALSE WHERE slot_id = ?', [
      slot.insertId,
    ]);
    expect((await admin.get(url(id))).body.can_reschedule).toBe(true);
    const moved = await admin.post(url(id, 'reschedule')).send({ slot_id: to, reason: WHY });
    expect(moved.body.slot_changes).toMatchObject([
      { changed_by_name: expect.any(String), reason: WHY, from: { start_time: '06:00' } },
    ]);
  });

  it('moves an order to another slot with room; no history row is written', async () => {
    const id = await orderWhere("o.order_status = 'CONFIRMED'");
    await missSlot(id);
    const [[{ slot_id: from, n_rows: rows }]] = await pool.query(
      `SELECT o.slot_id, (SELECT COUNT(*) FROM order_status_history h WHERE h.order_id = o.order_id) AS n_rows
       FROM orders o WHERE o.order_id = ?`,
      [id]
    );
    const to = await freeSlot(from);
    const res = await admin.post(url(id, 'reschedule')).send({ slot_id: to, reason: WHY });
    expect(res.status).toBe(200);
    expect(res.body.slot_id).toBe(to);
    expect(res.body.history).toHaveLength(rows);
  });

  it('refuses a full or past slot, and an order a rider holds', async () => {
    const id = await orderWhere("o.order_status = 'CONFIRMED'");
    const [full] = await pool.query(
      `INSERT INTO delivery_slots (slot_date, start_time, end_time, max_orders)
       VALUES (CURDATE() + INTERVAL 40 DAY, '06:00', '07:00', 1)`
    );
    const other = await orderWhere("o.order_status = 'PLACED'");
    await missSlot(id);
    await missSlot(other);
    expect(
      (await admin.post(url(other, 'reschedule')).send({ slot_id: full.insertId, reason: WHY }))
        .status
    ).toBe(200);
    const toFull = await admin
      .post(url(id, 'reschedule'))
      .send({ slot_id: full.insertId, reason: WHY });
    expect(toFull.body.error.code).toBe('ERR_SLOT_FULL');
    const [[past]] = await pool.query(
      'SELECT MAX(slot_id) AS slot_id FROM delivery_slots WHERE slot_date < CURDATE()'
    );
    const [[{ current }]] = await pool.query(
      'SELECT slot_id AS current FROM orders WHERE order_id = ?',
      [id]
    );
    expect(past.slot_id).not.toBe(current);
    expect(
      (await admin.post(url(id, 'reschedule')).send({ slot_id: past.slot_id, reason: WHY })).body
        .error.code
    ).toBe('ERR_SLOT_UNAVAILABLE');
    const held = await orderWhere(
      "EXISTS (SELECT 1 FROM deliveries d WHERE d.order_id = o.order_id AND d.delivery_status = 'ASSIGNED')"
    );
    expect(
      (await admin.post(url(held, 'reschedule')).send({ slot_id: full.insertId, reason: WHY }))
        .status
    ).toBe(409);
  });
});

// D83: the customer is told about the new slot and the reason.
describe('slot change notifications', () => {
  const REASON = 'Heavy rain, riders could not go out';
  const bell = async (agent) => (await agent.get('/api/me/notifications')).body;
  let customer;
  let orderId;
  let to;

  beforeAll(async () => {
    const userId = await insertUser({ email: 'moved@x.com' });
    await insertUser({ email: 'other@x.com' });
    customer = await loggedIn('moved@x.com');
    orderId = await orderWhere("o.order_status = 'CONFIRMED'");
    await pool.query(
      `UPDATE orders SET user_id = ?,
         slot_id = (SELECT MIN(slot_id) FROM delivery_slots WHERE slot_date < CURDATE())
       WHERE order_id = ?`,
      [userId, orderId]
    );
    await pool.query('DELETE FROM order_slot_changes WHERE order_id = ?', [orderId]);
    [[{ slot_id: to }]] = await pool.query(
      'SELECT slot_id FROM v_available_slots ORDER BY remaining DESC LIMIT 1'
    );
  });

  it('a move needs a reason of at least 5 characters', async () => {
    for (const reason of [undefined, '', '    a    ']) {
      const res = await admin.post(url(orderId, 'reschedule')).send({ slot_id: to, reason });
      expect(res.status).toBe(422);
    }
    expect(await bell(customer)).toEqual({ unseen: 0, data: [] });
  });

  it('the customer sees the new slot, the old slot and the reason, without the admin name', async () => {
    const moved = await admin
      .post(url(orderId, 'reschedule'))
      .send({ slot_id: to, reason: `  ${REASON} ` });
    expect(moved.status).toBe(200);
    expect(moved.body.slot_changes).toMatchObject([{ reason: REASON, seen_at: null }]);

    const { unseen, data } = await bell(customer);
    expect(unseen).toBe(1);
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({ order_id: orderId, reason: REASON, seen: false });
    expect(data[0].to).toEqual(moved.body.slot);
    expect(data[0].from).toEqual(moved.body.slot_changes[0].from);
    expect(JSON.stringify(data)).not.toContain(moved.body.slot_changes[0].changed_by_name);
    const page = await customer.get(`/api/orders/${orderId}`);
    expect(page.body.slot_changes).toMatchObject([{ reason: REASON }]);
  });

  it('only the customer of the order sees it and can mark it as seen', async () => {
    const other = await loggedIn('other@x.com');
    const id = (await bell(customer)).data[0].change_id;
    expect(await bell(other)).toEqual({ unseen: 0, data: [] });
    expect((await other.post('/api/me/notifications/seen').send({ up_to: id })).status).toBe(204);
    expect((await bell(customer)).unseen).toBe(1);
    expect((await client().get('/api/me/notifications')).status).toBe(401);

    // One that the page has not shown yet stays new.
    if (id > 1) await customer.post('/api/me/notifications/seen').send({ up_to: id - 1 });
    expect((await bell(customer)).unseen).toBe(1);
    expect((await customer.post('/api/me/notifications/seen').send({})).status).toBe(422);
    await customer.post('/api/me/notifications/seen').send({ up_to: id });
    expect(await bell(customer)).toMatchObject({ unseen: 0, data: [{ seen: true }] });
    expect((await admin.get(url(orderId))).body.slot_changes[0].seen_at).not.toBeNull();
  });
});

describe('admin complete (BR16, F35)', () => {
  it('T29 a 5-character reason is refused; 15 characters completes and collects the cash', async () => {
    const id = await orderWhere("o.order_status = 'OUT_FOR_DELIVERY'");
    const [[d]] = await pool.query(
      "SELECT rider_id FROM deliveries WHERE order_id = ? AND delivery_status = 'PICKED_UP'",
      [id]
    );
    const short = await admin.post(url(id, 'complete')).send({ reason: 'Short' });
    expect(short.status).toBe(422);
    expect(short.body.error.code).toBe('ERR_VALIDATION');

    const res = await admin.post(url(id, 'complete')).send({ reason: 'Customer phoned' });
    expect(res.status).toBe(200);
    const [[riderRow]] = await pool.query('SELECT full_name FROM users WHERE user_id = ?', [
      d.rider_id,
    ]);
    expect(res.body).toMatchObject({
      order_status: 'DELIVERED',
      payment_status: 'COLLECTED',
      collected_by_name: riderRow.full_name, // the rider who carried the cash, not the admin
      delivery_code: null,
    });
    expect(res.body.deliveries.at(-1)).toMatchObject({
      delivery_status: 'DELIVERED',
      override_reason: 'Customer phoned',
    });
    expect(res.body.history.at(-1)).toMatchObject({
      status: 'DELIVERED',
      changed_by_role: 'ADMIN',
    });
  });

  it('refuses an order that is not out for delivery', async () => {
    const id = await orderWhere("o.order_status = 'PLACED'");
    const res = await admin.post(url(id, 'complete')).send({ reason: 'Customer phoned us' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_BAD_TRANSITION');
  });
});

describe('riders: list and block (BR17)', () => {
  it('lists riders with availability and open deliveries', async () => {
    const res = await admin.get('/api/admin/riders');
    expect(res.status).toBe(200);
    const five = res.body.find((r) => r.email === 'rider5@fruita.local');
    expect(five).toMatchObject({ is_available: false, status: 'ACTIVE' });
    expect(res.body.every((r) => typeof r.open_deliveries === 'number')).toBe(true);
  });

  it('T32 a rider with an open delivery cannot be blocked (409)', async () => {
    const [[busy]] = await pool.query(
      "SELECT rider_id FROM deliveries WHERE delivery_status IN ('ASSIGNED','PICKED_UP') LIMIT 1"
    );
    const res = await admin
      .post(`/api/admin/riders/${busy.rider_id}/status`)
      .send({ status: 'BLOCKED', reason: 'Testing the rule' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ERR_IN_USE');
  });

  it('blocks a free rider (who is logged out at once) and unblocks them', async () => {
    const riderSession = await loggedIn('rider5@fruita.local', 'Rider@12345');
    const blocked = await admin
      .post(`/api/admin/riders/${rider.rider5}/status`)
      .send({ status: 'BLOCKED', reason: 'Lost the bike' });
    expect(blocked.status).toBe(200);
    expect(blocked.body).toMatchObject({ status: 'BLOCKED', blocked_reason: 'Lost the bike' });
    expect((await riderSession.get('/api/auth/me')).status).toBe(401);

    const unblocked = await admin
      .post(`/api/admin/riders/${rider.rider5}/status`)
      .send({ status: 'ACTIVE' });
    expect(unblocked.body).toMatchObject({ status: 'ACTIVE', blocked_reason: null });
  });

  it('needs a reason to block; only riders', async () => {
    const noReason = await admin
      .post(`/api/admin/riders/${rider.rider4}/status`)
      .send({ status: 'BLOCKED' });
    expect(noReason.status).toBe(422);
    expect(noReason.body.error.details.field).toBe('reason');
    const [[customer]] = await pool.query(
      "SELECT user_id FROM users WHERE role = 'CUSTOMER' LIMIT 1"
    );
    expect(
      (await admin.post(`/api/admin/riders/${customer.user_id}/status`).send({ status: 'ACTIVE' }))
        .status
    ).toBe(404);
  });
});

describe('slots and alerts', () => {
  it('lists the coming slots with how many places are used', async () => {
    const res = await admin.get('/api/admin/slots');
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0]).toMatchObject({
      slot_id: expect.any(Number),
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      used_count: expect.any(Number),
      remaining: expect.any(Number),
      is_active: expect.any(Boolean),
    });
    expect((await admin.get('/api/admin/slots?from=2026-12-09&to=2026-12-01')).status).toBe(422);
  });

  it('T30 (admin side): a failed delivery shows in the alerts until it is reassigned', async () => {
    const res = await admin.get('/api/admin/alerts');
    expect(res.status).toBe(200);
    const [[{ placed }]] = await pool.query(
      "SELECT COUNT(*) AS placed FROM orders WHERE order_status = 'PLACED'"
    );
    expect(res.body.new_orders_count).toBe(placed);
    expect(res.body.low_stock.length).toBeGreaterThan(0);
    expect(res.body.failed_deliveries.length).toBeGreaterThan(0);
    const failed = res.body.failed_deliveries[0];
    expect(failed).toMatchObject({
      failure_reason: expect.any(String),
      rider_name: expect.any(String),
    });

    const page = await admin.get(url(failed.order_id));
    expect(page.body).toMatchObject({ needs_action: true, can_assign: true });
    await admin.post(url(failed.order_id, 'assign')).send({ rider_id: rider.rider3 });
    const after = await admin.get('/api/admin/alerts');
    expect(after.body.failed_deliveries.map((f) => f.order_id)).not.toContain(failed.order_id);
  });
});
