// API tests: reviews (F37, F38, T33, T34) and the wishlist (F12), against the demo data.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, loggedIn, pool, resetTestDb } from './helpers.js';

const PASSWORD = 'Customer@123';
let sara;
beforeAll(async () => {
  await resetTestDb({ withSeed: true });
  sara = await loggedIn('sara@student.nust.edu.pk', PASSWORD);
});
afterAll(async () => pool.end());

// An order line in this status, without a review, and its owner.
async function line(status) {
  const [[row]] = await pool.query(
    `SELECT oi.order_item_id, oi.order_id, oi.product_id, u.user_id, u.email
     FROM order_items oi JOIN orders o ON o.order_id = oi.order_id
     JOIN users u ON u.user_id = o.user_id
     LEFT JOIN reviews r ON r.order_item_id = oi.order_item_id
     WHERE o.order_status = ? AND r.review_id IS NULL AND u.status = 'ACTIVE'
     ORDER BY oi.order_item_id LIMIT 1`,
    [status]
  );
  return { ...row, owner: await loggedIn(row.email, PASSWORD) };
}
const review = (c, id, body = { rating: 5 }) => c.post(`/api/orders/items/${id}/review`).send(body);

describe('reviews (F37)', () => {
  it('T33 not before delivery, not for someone else, only once', async () => {
    const early = await line('CONFIRMED');
    const before = await review(early.owner, early.order_item_id);
    expect(before.status).toBe(409);
    expect(before.body.error.code).toBe('ERR_REVIEW_NOT_ALLOWED');

    const item = await line('DELIVERED');
    const [[other]] = await pool.query(
      "SELECT email FROM users WHERE role = 'CUSTOMER' AND status = 'ACTIVE' AND user_id <> ? LIMIT 1",
      [item.user_id]
    );
    const stranger = await loggedIn(other.email, PASSWORD);
    expect((await review(stranger, item.order_item_id)).body.error.code).toBe(
      'ERR_REVIEW_NOT_ALLOWED'
    );
    expect((await review(sara, 999999)).body.error.code).toBe('ERR_REVIEW_NOT_ALLOWED');

    const ok = await review(item.owner, item.order_item_id, { rating: 4, comment: '  Sweet  ' });
    expect(ok.status).toBe(201);
    const again = await review(item.owner, item.order_item_id);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ERR_DUPLICATE');

    // The order page knows it is reviewed; the product shows it.
    const order = (await item.owner.get(`/api/orders/${item.order_id}`)).body;
    expect(order.items.find((i) => i.order_item_id === item.order_item_id).review_id).toBe(
      ok.body.review_id
    );
    const [[saved]] = await pool.query('SELECT rating, comment FROM reviews WHERE review_id = ?', [
      ok.body.review_id,
    ]);
    expect(saved).toEqual({ rating: 4, comment: 'Sweet' });
  });

  it('T34 the product comes from the order item, whatever the client sends', async () => {
    const item = await line('DELIVERED');
    const wrong = item.product_id === 1 ? 2 : 1;
    const res = await review(item.owner, item.order_item_id, { rating: 5, product_id: wrong });
    const [[saved]] = await pool.query('SELECT product_id FROM reviews WHERE review_id = ?', [
      res.body.review_id,
    ]);
    expect(saved.product_id).toBe(item.product_id);
  });

  it('checks the rating and the comment length; only customers', async () => {
    const item = await line('DELIVERED');
    for (const body of [{}, { rating: 0 }, { rating: 6 }, { rating: 4.5 }]) {
      const res = await review(item.owner, item.order_item_id, body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(res.body.error.details.field).toBe('rating');
    }
    const long = await review(item.owner, item.order_item_id, {
      rating: 5,
      comment: 'x'.repeat(501),
    });
    expect(long.body.error.details.field).toBe('comment');
    expect((await review(client(), item.order_item_id)).status).toBe(401);
    const rider = await loggedIn('rider1@fruita.local', 'Rider@12345');
    expect((await review(rider, item.order_item_id)).status).toBe(403);
  });
});

describe('wishlist (F12)', () => {
  const ids = async (c) => (await c.get('/api/me/wishlist')).body.map((p) => p.product_id);

  it('saves once, lists cards without exact stock, removes', async () => {
    expect((await sara.put('/api/me/wishlist/6')).status).toBe(204);
    expect((await sara.put('/api/me/wishlist/6')).status).toBe(204);
    expect((await sara.put('/api/me/wishlist/1')).status).toBe(204);
    expect((await ids(sara)).sort()).toEqual([1, 6]);
    const [card] = (await sara.get('/api/me/wishlist')).body;
    expect(card).toMatchObject({ is_active: true, stock_status: expect.any(String) });
    expect(card).not.toHaveProperty('stock_qty');
    expect((await sara.delete('/api/me/wishlist/1')).status).toBe(204);
    expect((await sara.delete('/api/me/wishlist/1')).status).toBe(204);
    expect(await ids(sara)).toEqual([6]);
  });

  it('is private; unknown and hidden fruits cannot be saved; hidden ones stay listed', async () => {
    const ali = await loggedIn('ali@student.nust.edu.pk', PASSWORD);
    expect(await ids(ali)).not.toContain(6);
    expect((await sara.put('/api/me/wishlist/9999')).status).toBe(404);
    expect((await sara.put('/api/me/wishlist/24')).status).toBe(404); // inactive
    expect((await client().get('/api/me/wishlist')).status).toBe(401);
    await pool.query('UPDATE products SET is_active = FALSE WHERE product_id = 6');
    expect((await sara.get('/api/me/wishlist')).body[0]).toMatchObject({
      product_id: 6,
      is_active: false,
    });
  });
});
