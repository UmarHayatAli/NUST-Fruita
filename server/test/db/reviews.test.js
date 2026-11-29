// Database tests: reviews only for your own delivered items (BR9, spec 14.2).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectApp,
  createFixtures,
  enterCode,
  expectDbError,
  one,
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

const review = (orderItemId, userId, productId, rating = 5) =>
  conn.query(
    'INSERT INTO reviews (order_item_id, user_id, product_id, rating) VALUES (?, ?, ?, ?)',
    [orderItemId, userId, productId, rating]
  );
const itemOf = async (orderId) =>
  (await one(conn, 'SELECT order_item_id AS id FROM order_items WHERE order_id = ?', [orderId])).id;

describe('reviews', () => {
  it("T33 refuses before delivery and for someone else's item; allows one review per item", async () => {
    const { orderId, deliveryId } = await pickedUpOrder(conn, ids);
    const itemId = await itemOf(orderId);
    await expectDbError(review(itemId, ids.ali, ids.mango), 'ERR_REVIEW_NOT_ALLOWED'); // not delivered yet

    const { delivery_code: code } = await one(
      conn,
      'SELECT delivery_code FROM deliveries WHERE delivery_id = ?',
      [deliveryId]
    );
    await enterCode(conn, deliveryId, ids.rider1, code);

    await expectDbError(review(itemId, ids.sara, ids.mango), 'ERR_REVIEW_NOT_ALLOWED'); // not Sara's order
    await review(itemId, ids.ali, ids.mango);
    await expectDbError(review(itemId, ids.ali, ids.mango, 3), 'DUPLICATE'); // second review
  });

  it('T34 stores the product from the order item, whatever the client sends', async () => {
    const { orderId, deliveryId } = await pickedUpOrder(conn, ids);
    const { delivery_code: code } = await one(
      conn,
      'SELECT delivery_code FROM deliveries WHERE delivery_id = ?',
      [deliveryId]
    );
    await enterCode(conn, deliveryId, ids.rider1, code);
    const itemId = await itemOf(orderId);

    await review(itemId, ids.ali, ids.kiwi); // the order item is mango, not kiwi
    expect(
      (await one(conn, 'SELECT product_id FROM reviews WHERE order_item_id = ?', [itemId]))
        .product_id
    ).toBe(ids.mango);
    expect(
      await one(
        conn,
        'SELECT avg_rating, review_count FROM v_product_ratings WHERE product_id = ?',
        [ids.mango]
      )
    ).toEqual({ avg_rating: '5.0', review_count: 2 });
  });
});
