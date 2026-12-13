// Database tests: claiming, pickup, the delivery code, failures and reassignment (spec 14.2).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  claim,
  connectApp,
  createFixtures,
  enterCode,
  expectDbError,
  one,
  orderAt,
  pickedUpOrder,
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

const delivery = (id) => one(conn, 'SELECT * FROM deliveries WHERE delivery_id = ?', [id]);
const orderStatus = async (id) =>
  (await one(conn, 'SELECT order_status FROM orders WHERE order_id = ?', [id])).order_status;
const payment = (orderId) =>
  one(conn, 'SELECT status, collected_by FROM payments WHERE order_id = ?', [orderId]);

describe('claim_order (BR15)', () => {
  it('T24 refuses an unavailable rider and a blocked rider', async () => {
    const orderId = await orderAt(conn, ids, 'PACKED');
    await expectDbError(claim(conn, orderId, ids.riderOff), 'ERR_RIDER_UNAVAILABLE');
    await expectDbError(claim(conn, orderId, ids.riderBlocked), 'ERR_RIDER_UNAVAILABLE');
  });

  it('T25 refuses a CONFIRMED order', async () => {
    const orderId = await orderAt(conn, ids, 'CONFIRMED');
    await expectDbError(claim(conn, orderId, ids.rider1), 'ERR_BAD_TRANSITION');
  });

  it('a second rider gets ERR_ALREADY_CLAIMED; the order stays PACKED', async () => {
    const orderId = await orderAt(conn, ids, 'PACKED');
    expect(await claim(conn, orderId, ids.rider1)).toBeGreaterThan(0);
    await expectDbError(claim(conn, orderId, ids.rider2), 'ERR_ALREADY_CLAIMED');
    expect(await orderStatus(orderId)).toBe('PACKED');
  });
});

describe('start_delivery and the code (BR14, BR16, BR24)', () => {
  it('T26 pickup creates a 4-digit code and moves the order OUT_FOR_DELIVERY', async () => {
    const { orderId, deliveryId } = await pickedUpOrder(conn, ids);
    const d = await delivery(deliveryId);
    expect(d.delivery_status).toBe('PICKED_UP');
    expect(d.delivery_code).toMatch(/^[0-9]{4}$/);
    expect(d.picked_up_at).not.toBeNull();
    expect(await orderStatus(orderId)).toBe('OUT_FOR_DELIVERY');
  });

  it("a rider cannot pick up another rider's delivery", async () => {
    const orderId = await orderAt(conn, ids, 'PACKED');
    const deliveryId = await claim(conn, orderId, ids.rider1);
    await expectDbError(
      conn.query('CALL start_delivery(?, ?)', [deliveryId, ids.rider2]),
      'ERR_NOT_FOUND'
    );
  });

  it('T27 the correct code delivers the order and collects the cash for that rider', async () => {
    const { orderId, deliveryId } = await pickedUpOrder(conn, ids, ids.rider2);
    const { delivery_code: code } = await delivery(deliveryId);

    expect(await enterCode(conn, deliveryId, ids.rider2, code)).toEqual({
      result: 'OK',
      attemptsLeft: 5,
    });
    expect((await delivery(deliveryId)).delivery_status).toBe('DELIVERED');
    expect(await orderStatus(orderId)).toBe('DELIVERED');
    expect(await payment(orderId)).toEqual({ status: 'COLLECTED', collected_by: ids.rider2 });
  });

  it('T28 five wrong codes are each saved, then LOCKED; even the right code is refused after that', async () => {
    const { orderId, deliveryId } = await pickedUpOrder(conn, ids);
    const { delivery_code: code } = await delivery(deliveryId);
    const wrong = code === '0000' ? '1111' : '0000';

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const result = await enterCode(conn, deliveryId, ids.rider1, wrong);
      expect(result).toEqual({
        result: attempt < 5 ? 'WRONG_CODE' : 'LOCKED',
        attemptsLeft: 5 - attempt,
      });
      // Saved, not rolled back: the counter really went up.
      expect((await delivery(deliveryId)).code_attempts).toBe(attempt);
    }
    expect((await enterCode(conn, deliveryId, ids.rider1, code)).result).toBe('LOCKED');
    expect(await orderStatus(orderId)).toBe('OUT_FOR_DELIVERY');
    expect((await payment(orderId)).status).toBe('PENDING');
  });

  it("T29 admin override needs a 10-character reason; the cash is still the rider's", async () => {
    const { orderId, deliveryId } = await pickedUpOrder(conn, ids);
    await expectDbError(
      conn.query('CALL admin_complete_delivery(?, ?, ?)', [deliveryId, ids.admin, 'short']),
      'ERR_VALIDATION'
    );

    await conn.query('CALL admin_complete_delivery(?, ?, ?)', [
      deliveryId,
      ids.admin,
      'Customer confirmed by phone',
    ]);
    const d = await delivery(deliveryId);
    expect(d.delivery_status).toBe('DELIVERED');
    expect(d.override_reason).toBe('Customer confirmed by phone');
    expect(await orderStatus(orderId)).toBe('DELIVERED');
    expect(await payment(orderId)).toEqual({ status: 'COLLECTED', collected_by: ids.rider1 });
    // The DELIVERED history row records the admin as the one who made the change.
    const last = await one(
      conn,
      'SELECT status, changed_by FROM order_status_history WHERE order_id = ? ORDER BY history_id DESC LIMIT 1',
      [orderId]
    );
    expect(last).toEqual({ status: 'DELIVERED', changed_by: ids.admin });
  });
});

describe('fail_delivery and admin_assign_delivery', () => {
  it('T30 a failed delivery is kept, the order returns to PACKED, shows in the alert, and can be claimed again', async () => {
    const { orderId, deliveryId } = await pickedUpOrder(conn, ids);
    await expectDbError(
      conn.query('CALL fail_delivery(?, ?, ?)', [deliveryId, ids.rider1, 'no']),
      'ERR_VALIDATION'
    );
    await conn.query('CALL fail_delivery(?, ?, ?)', [
      deliveryId,
      ids.rider1,
      'Customer not in room',
    ]);

    expect((await delivery(deliveryId)).delivery_status).toBe('FAILED');
    expect(await orderStatus(orderId)).toBe('PACKED');
    expect((await payment(orderId)).status).toBe('PENDING');
    expect(
      await one(conn, 'SELECT COUNT(*) AS n FROM v_failed_needing_action WHERE order_id = ?', [
        orderId,
      ])
    ).toEqual({ n: 1 });

    await claim(conn, orderId, ids.rider2);
    expect(
      await one(conn, 'SELECT COUNT(*) AS n FROM deliveries WHERE order_id = ?', [orderId])
    ).toEqual({ n: 2 });
    expect(
      await one(conn, 'SELECT COUNT(*) AS n FROM v_failed_needing_action WHERE order_id = ?', [
        orderId,
      ])
    ).toEqual({ n: 0 });
  });

  it('T31 admin reassigns an ASSIGNED order; after pickup it cannot be reassigned', async () => {
    const orderId = await orderAt(conn, ids, 'PACKED');
    const first = await claim(conn, orderId, ids.rider1);
    // A page that still shows "no rider", or an older rider, changes nothing (D72).
    for (const seen of [null, first + 1000]) {
      await expectDbError(
        conn.query('CALL admin_assign_delivery(?, ?, ?, ?, @delivery_id)', [
          orderId,
          ids.rider2,
          seen,
          ids.admin,
        ]),
        'ERR_ALREADY_CLAIMED'
      );
      expect((await delivery(first)).rider_id).toBe(ids.rider1);
    }
    await conn.query('CALL admin_assign_delivery(?, ?, ?, ?, @delivery_id)', [
      orderId,
      ids.rider2,
      first,
      ids.admin,
    ]);
    const { id: second } = await one(conn, 'SELECT @delivery_id AS id');

    expect(await delivery(first)).toBeUndefined(); // the old ASSIGNED row is gone
    expect((await delivery(second)).rider_id).toBe(ids.rider2);

    await conn.query('CALL start_delivery(?, ?)', [second, ids.rider2]);
    await expectDbError(
      conn.query('CALL admin_assign_delivery(?, ?, ?, ?, @delivery_id)', [
        orderId,
        ids.rider1,
        second,
        ids.admin,
      ]),
      'ERR_BAD_TRANSITION'
    );
  });

  it('the admin cannot cancel an order while a rider holds it', async () => {
    const orderId = await orderAt(conn, ids, 'PACKED');
    await claim(conn, orderId, ids.rider1);
    await expectDbError(
      conn.query('CALL cancel_order(?, ?, TRUE)', [orderId, ids.admin]),
      'ERR_BAD_TRANSITION'
    );
  });
});

describe('admin_assign_delivery against claim_order', () => {
  it('claim and assign at the same moment: exactly one wins', async () => {
    const conn2 = await connectApp();
    try {
      for (let i = 0; i < 5; i += 1) {
        const orderId = await orderAt(conn, ids, 'PACKED');
        const results = await Promise.allSettled([
          claim(conn, orderId, ids.rider1),
          conn2.query('CALL admin_assign_delivery(?, ?, NULL, ?, @delivery_id)', [
            orderId,
            ids.rider2,
            ids.admin,
          ]),
        ]);
        expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
        const [rows] = await conn.query('SELECT rider_id FROM deliveries WHERE order_id = ?', [
          orderId,
        ]);
        const winner = results[0].status === 'fulfilled' ? ids.rider1 : ids.rider2;
        expect(rows).toEqual([{ rider_id: winner }]);
      }
    } finally {
      await conn2.end();
    }
  });
});

describe('admin_reschedule_order (spec 5.5)', () => {
  const move = (orderId, slotId, reason = 'The rider was ill') =>
    conn.query('CALL admin_reschedule_order(?, ?, ?, ?)', [orderId, slotId, reason, ids.admin]);
  const changes = async (orderId) =>
    (
      await conn.query(
        'SELECT old_slot_id, new_slot_id, changed_by FROM order_slot_changes WHERE order_id = ? ORDER BY change_id',
        [orderId]
      )
    )[0];
  // As if the customer had chosen a slot that has passed or was switched off since.
  const inSlot = async (slotId) => {
    const orderId = await orderAt(conn, ids, 'CONFIRMED');
    await conn.query('UPDATE orders SET slot_id = ? WHERE order_id = ?', [slotId, orderId]);
    return orderId;
  };

  it("keeps the customer's slot while it can still be used (D73)", async () => {
    for (const status of ['PLACED', 'CONFIRMED', 'PACKED']) {
      const orderId = await orderAt(conn, ids, status);
      await expectDbError(move(orderId, ids.slotLater), 'ERR_BAD_TRANSITION');
      expect(await changes(orderId)).toEqual([]);
    }
  });

  it('allows it when the slot was switched off, and after a failed delivery', async () => {
    const off = await inSlot(ids.slotOff);
    await move(off, ids.slotLater);
    expect(await changes(off)).toEqual([
      { old_slot_id: ids.slotOff, new_slot_id: ids.slotLater, changed_by: ids.admin },
    ]);
    await expectDbError(move(off, ids.slot), 'ERR_BAD_TRANSITION'); // a usable slot again

    const { orderId, deliveryId } = await pickedUpOrder(conn, ids);
    const { rider_id: riderId } = await delivery(deliveryId);
    await expectDbError(move(orderId, ids.slotLater), 'ERR_BAD_TRANSITION');
    await conn.query('CALL fail_delivery(?, ?, ?)', [deliveryId, riderId, 'Nobody at home']);
    await move(orderId, ids.slotLater);
    expect(await changes(orderId)).toHaveLength(1);
  });

  it('needs a reason, saves it and puts it in the customer notifications (D83)', async () => {
    const orderId = await inSlot(ids.slotOff);
    for (const reason of [null, '', '  abc   ']) {
      await expectDbError(move(orderId, ids.slotLater, reason), 'ERR_VALIDATION');
    }
    expect(await changes(orderId)).toEqual([]);
    await move(orderId, ids.slotLater, '  Heavy rain ');
    expect(
      await one(conn, 'SELECT reason, seen_at FROM v_customer_notifications WHERE order_id = ?', [
        orderId,
      ])
    ).toEqual({ reason: 'Heavy rain', seen_at: null });
    await expect(
      conn.query("UPDATE order_slot_changes SET reason = 'abc' WHERE order_id = ?", [orderId])
    ).rejects.toThrow('ck_slot_changes_reason');
  });

  it('moves an order to a free slot without a history row, and refuses a full slot', async () => {
    const orderId = await inSlot(ids.slotPast);
    const historyBefore = (
      await one(conn, 'SELECT COUNT(*) AS n FROM order_status_history WHERE order_id = ?', [
        orderId,
      ])
    ).n;

    await move(orderId, ids.slotLater);
    expect(
      (await one(conn, 'SELECT slot_id FROM orders WHERE order_id = ?', [orderId])).slot_id
    ).toBe(ids.slotLater);
    expect(
      (
        await one(conn, 'SELECT COUNT(*) AS n FROM order_status_history WHERE order_id = ?', [
          orderId,
        ])
      ).n
    ).toBe(historyBefore);

    // slotSmall has capacity 1: the first order moved there fills it.
    await move(await inSlot(ids.slotPast), ids.slotSmall);
    await expectDbError(move(await inSlot(ids.slotPast), ids.slotSmall), 'ERR_SLOT_FULL');
    await expectDbError(move(await inSlot(ids.slotPast), ids.slotOff), 'ERR_SLOT_UNAVAILABLE');
  });
});

describe('statistics views (BR19)', () => {
  it('T38 an order that failed once and was then delivered counts once, on its delivered date', async () => {
    const { orderId, deliveryId } = await pickedUpOrder(conn, ids);
    await conn.query('CALL fail_delivery(?, ?, ?)', [deliveryId, ids.rider1, 'Hostel gate closed']);
    const second = await claim(conn, orderId, ids.rider2);
    await conn.query('CALL start_delivery(?, ?)', [second, ids.rider2]);
    const { delivery_code: code } = await delivery(second);
    await enterCode(conn, second, ids.rider2, code);

    const [rows] = await conn.query(
      `SELECT DATE(delivered_at) AS day, COUNT(*) AS orders_count
       FROM v_delivered_orders WHERE order_id = ? GROUP BY DATE(delivered_at)`,
      [orderId]
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].orders_count).toBe(1);
    expect(
      (await one(conn, 'SELECT rider_id FROM v_delivered_orders WHERE order_id = ?', [orderId]))
        .rider_id
    ).toBe(ids.rider2);
  });
});
