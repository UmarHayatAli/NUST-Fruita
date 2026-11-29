// Database tests: two users acting at the same moment, on two separate connections
// (spec 14.2 T16 and T23). Row locks (SELECT ... FOR UPDATE) make the second caller wait
// until the first has committed, so the rules still hold.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  claim,
  connectApp,
  createFixtures,
  errorCode,
  fillCart,
  one,
  orderAt,
  placeOrder,
  resetTestDb,
} from './helpers.js';

let conn;
let other;
let ids;

beforeAll(async () => {
  await resetTestDb();
  conn = await connectApp();
  other = await connectApp(); // a second, independent session
  ids = await createFixtures(conn);
});
afterAll(async () => {
  await conn?.end();
  await other?.end();
});

// Makes two calls truly overlap. A third session first locks a row both calls need; both
// calls start and have to wait behind it; then the lock is released. Without this, each
// call finishes in a few milliseconds and the two might never meet.
async function race(lockSql, lockParams, startFirst, startSecond) {
  const blocker = await connectApp();
  await blocker.beginTransaction();
  await blocker.query(lockSql, lockParams);
  const calls = [startFirst(), startSecond()];
  await new Promise((resolve) => setTimeout(resolve, 300)); // both are now waiting
  await blocker.commit();
  await blocker.end();
  const results = await Promise.allSettled(calls);
  return {
    succeeded: results.filter((r) => r.status === 'fulfilled').length,
    errors: results.filter((r) => r.status === 'rejected').map((r) => errorCode(r.reason)),
  };
}

describe('simultaneous actions', () => {
  it('T16 two customers buy the last 2 kg at the same time: exactly one succeeds, stock never negative', async () => {
    const product = (
      await conn.query(
        "INSERT INTO products (category_id, product_name, unit, price, stock_qty) VALUES (?, 'Cherry', 'KG', 1200, 2)",
        [ids.category]
      )
    )[0].insertId;
    await fillCart(conn, ids.ali, [[product, 2]]);
    await fillCart(conn, ids.sara, [[product, 2]]);

    const outcome = await race(
      'SELECT * FROM products WHERE product_id = ? FOR UPDATE',
      [product],
      () => placeOrder(conn, ids, { userId: ids.ali }),
      () => placeOrder(other, ids, { userId: ids.sara })
    );

    expect(outcome).toEqual({ succeeded: 1, errors: ['ERR_STOCK'] });
    expect(
      (await one(conn, 'SELECT stock_qty FROM products WHERE product_id = ?', [product])).stock_qty
    ).toBe('0.00');
    expect(
      (await one(conn, 'SELECT COUNT(*) AS n FROM order_items WHERE product_id = ?', [product])).n
    ).toBe(1);
  });

  it('two customers take the last place in a slot at the same time: the slot is never overbooked', async () => {
    // ids.slotSmall has capacity 1 and no orders yet in this file. Empty both carts first:
    // the loser of the previous test still has the sold-out cherries in theirs.
    await conn.query('DELETE FROM cart_items');
    await fillCart(conn, ids.ali, [[ids.kiwi, 1]]);
    await fillCart(conn, ids.sara, [[ids.kiwi, 1]]);

    const outcome = await race(
      'SELECT * FROM delivery_slots WHERE slot_id = ? FOR UPDATE',
      [ids.slotSmall],
      () => placeOrder(conn, ids, { userId: ids.ali, slotId: ids.slotSmall }),
      () => placeOrder(other, ids, { userId: ids.sara, slotId: ids.slotSmall })
    );

    expect(outcome).toEqual({ succeeded: 1, errors: ['ERR_SLOT_FULL'] });
    expect(
      (await one(conn, 'SELECT COUNT(*) AS n FROM orders WHERE slot_id = ?', [ids.slotSmall])).n
    ).toBe(1);
  });

  it('T23 two riders claim the same order at the same moment: one gets it, the other ERR_ALREADY_CLAIMED', async () => {
    const orderId = await orderAt(conn, ids, 'PACKED');

    const outcome = await race(
      'SELECT * FROM orders WHERE order_id = ? FOR UPDATE',
      [orderId],
      () => claim(conn, orderId, ids.rider1),
      () => claim(other, orderId, ids.rider2)
    );

    expect(outcome).toEqual({ succeeded: 1, errors: ['ERR_ALREADY_CLAIMED'] });
    expect(
      (await one(conn, 'SELECT COUNT(*) AS n FROM deliveries WHERE order_id = ?', [orderId])).n
    ).toBe(1);
  });
});
