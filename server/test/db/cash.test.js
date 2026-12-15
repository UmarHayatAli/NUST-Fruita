// Database tests: riders hand their collected cash over to the admin (D84). Procedure
// receive_rider_cash, trigger trg_payments_bu and view v_rider_cash.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectApp,
  createFixtures,
  enterCode,
  errorCode,
  expectDbError,
  one,
  pickedUpOrder,
  resetTestDb,
} from './helpers.js';

let conn;
let other;
let ids;

beforeAll(async () => {
  await resetTestDb();
  conn = await connectApp();
  other = await connectApp();
  ids = await createFixtures(conn);
});
afterAll(async () => {
  await conn?.end();
  await other?.end();
});

// A delivered order: the rider now holds its cash.
async function delivered(riderId = ids.rider1) {
  const { orderId, deliveryId } = await pickedUpOrder(conn, ids, riderId);
  const { delivery_code: code } = await one(
    conn,
    'SELECT delivery_code FROM deliveries WHERE delivery_id = ?',
    [deliveryId]
  );
  expect((await enterCode(conn, deliveryId, riderId, code)).result).toBe('OK');
  return orderId;
}
const cash = (riderId) => one(conn, 'SELECT * FROM v_rider_cash WHERE rider_id = ?', [riderId]);
const receive = (c, riderId, amount, adminId = ids.admin) =>
  c.query('CALL receive_rider_cash(?, ?, ?, @h)', [riderId, amount, adminId]);

describe('v_rider_cash', () => {
  it('shows collected cash as held until it is handed over', async () => {
    await delivered();
    await delivered();
    const c = await cash(ids.rider1);
    expect(Number(c.holding_amount)).toBe(700); // two orders of 1 kg mango at Rs 350
    expect(c.holding_orders).toBe(2);
    expect(Number(c.handed_over_total)).toBe(0);
    expect(c.holding_since).not.toBeNull();
  });

  it('a rider who collected nothing is listed with zeros', async () => {
    const c = await cash(ids.riderOff);
    expect(Number(c.collected_total)).toBe(0);
    expect(Number(c.holding_amount)).toBe(0);
  });
});

describe('receive_rider_cash', () => {
  it('receives everything held, in one handover linked to each payment', async () => {
    const before = await cash(ids.rider1);
    await receive(conn, ids.rider1, before.holding_amount);
    const { h } = await one(conn, 'SELECT @h AS h');
    const handover = await one(conn, 'SELECT * FROM cash_handovers WHERE handover_id = ?', [h]);
    expect(Number(handover.amount)).toBe(Number(before.holding_amount));
    expect(handover.orders_count).toBe(before.holding_orders);
    expect(handover.received_by).toBe(ids.admin);
    const linked = await one(conn, 'SELECT COUNT(*) AS n FROM payments WHERE handover_id = ?', [h]);
    expect(linked.n).toBe(before.holding_orders);
    const after = await cash(ids.rider1);
    expect(Number(after.holding_amount)).toBe(0);
    expect(Number(after.handed_over_total)).toBe(Number(before.collected_total));
  });

  it('refuses when the rider holds nothing', async () => {
    await expectDbError(receive(conn, ids.rider1, 350), 'ERR_NOTHING_TO_RECEIVE');
  });

  it('refuses an amount that is not what the rider holds, and saves nothing', async () => {
    await delivered();
    await expectDbError(receive(conn, ids.rider1, 100), 'ERR_CASH_CHANGED');
    expect(Number((await cash(ids.rider1)).holding_amount)).toBe(350);
  });

  it('only an active admin can receive, and only for a real rider', async () => {
    await expectDbError(receive(conn, ids.rider1, 350, ids.ali), 'ERR_FORBIDDEN');
    await expectDbError(receive(conn, ids.ali, 350), 'ERR_NOT_FOUND');
  });

  it("one rider's handover never takes another rider's cash", async () => {
    await delivered(ids.rider2);
    await receive(conn, ids.rider1, 350);
    expect(Number((await cash(ids.rider2)).holding_amount)).toBe(350);
  });

  it('two admins receive the same cash at the same moment: only one handover is saved', async () => {
    const amount = (await cash(ids.rider2)).holding_amount;
    const blocker = await connectApp();
    await blocker.beginTransaction();
    await blocker.query('SELECT rider_id FROM riders WHERE rider_id = ? FOR UPDATE', [ids.rider2]);
    const calls = [receive(conn, ids.rider2, amount), receive(other, ids.rider2, amount)].map((p) =>
      p.then(
        () => 'OK',
        (err) => errorCode(err)
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    await blocker.commit();
    await blocker.end();
    expect((await Promise.all(calls)).sort()).toEqual(['ERR_NOTHING_TO_RECEIVE', 'OK']);
    const { n } = await one(conn, 'SELECT COUNT(*) AS n FROM cash_handovers WHERE rider_id = ?', [
      ids.rider2,
    ]);
    expect(n).toBe(1);
  });
});

describe('trg_payments_bu', () => {
  it('a handed-over payment can no longer change', async () => {
    const p = await one(
      conn,
      'SELECT payment_id FROM payments WHERE handover_id IS NOT NULL LIMIT 1'
    );
    await expectDbError(
      conn.query('UPDATE payments SET amount = 1 WHERE payment_id = ?', [p.payment_id]),
      'ERR_BAD_TRANSITION'
    );
    await expectDbError(
      conn.query('UPDATE payments SET handover_id = NULL WHERE payment_id = ?', [p.payment_id]),
      'ERR_BAD_TRANSITION'
    );
  });

  it('a payment that is not collected cannot be in a handover', async () => {
    const { orderId } = await pickedUpOrder(conn, ids);
    const { h } = await one(conn, 'SELECT MAX(handover_id) AS h FROM cash_handovers');
    await expectDbError(
      conn.query('UPDATE payments SET handover_id = ? WHERE order_id = ?', [h, orderId]),
      'ck_payments_handover'
    );
  });
});
