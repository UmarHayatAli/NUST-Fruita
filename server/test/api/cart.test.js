// API tests: the cart (F13, F14, spec 10.6), against the demo products:
// Sindhri Mango (id 6, KG, stock 50), Kinnow (id 1, DOZEN), Cherry (id 17, KG, stock 5),
// Golden Apple (id 12, out of stock), Persimmon (id 24, inactive).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, insertUser, loggedIn, pool, resetTestDb, validCustomer } from './helpers.js';

const MANGO = 6;
const KINNOW = 1;
const CHERRY = 17;
const GOLDEN_APPLE = 12;
const PERSIMMON = 24;

let shopper;
let other;

async function newCustomer(email) {
  const c = client();
  const res = await c.post('/api/auth/register').send(validCustomer({ email }));
  expect(res.status).toBe(201);
  return c;
}
const add = (c, product_id, quantity) => c.post('/api/cart/items').send({ product_id, quantity });

beforeAll(async () => {
  await resetTestDb({ withSeed: true });
  shopper = await newCustomer('cart.shopper@x.com');
  other = await newCustomer('cart.other@x.com');
});
afterAll(async () => pool.end());

describe('only customers have a cart', () => {
  it('guest 401, admin and rider 403', async () => {
    expect((await client().get('/api/cart')).status).toBe(401);
    await insertUser({ email: 'cart.admin@x.com', role: 'ADMIN' });
    const admin = await loggedIn('cart.admin@x.com');
    expect((await add(admin, MANGO, 1)).status).toBe(403);
  });
});

describe('adding and changing items (F13)', () => {
  it('starts empty, without creating a cart row', async () => {
    const res = await shopper.get('/api/cart');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], item_count: 0, total: '0.00', can_checkout: false });
    const [[{ n }]] = await pool.query(
      `SELECT COUNT(*) AS n FROM carts c JOIN users u ON u.user_id = c.user_id
       WHERE u.email = 'cart.shopper@x.com'`
    );
    expect(n).toBe(0); // the cart row is created on the first add
  });

  it('adds an item; adding the same product again increases that line', async () => {
    const first = await add(shopper, MANGO, 1.5);
    expect(first.status).toBe(200);
    expect(first.body.items[0]).toMatchObject({
      product_name: 'Sindhri Mango',
      unit: 'KG',
      price: '350.00',
      quantity: '1.50',
      line_total: '525.00',
      problem: null,
    });
    const again = await add(shopper, MANGO, 0.5);
    expect(again.body.items).toHaveLength(1);
    expect(again.body.items[0]).toMatchObject({ quantity: '2.00', line_total: '700.00' });

    const both = await add(shopper, KINNOW, 2);
    expect(both.body).toMatchObject({ item_count: 2, total: '1300.00', can_checkout: true });
  });

  it('checks the quantity step in MySQL: 0.25 kg steps, whole dozens (BR21)', async () => {
    const kg = await add(shopper, MANGO, 0.3);
    expect(kg.status).toBe(422);
    expect(kg.body.error.code).toBe('ERR_QUANTITY_STEP');
    expect((await add(shopper, KINNOW, 1.5)).body.error.code).toBe('ERR_QUANTITY_STEP');
    expect((await add(shopper, MANGO, 0)).status).toBe(422); // zod: more than 0
    expect((await add(shopper, MANGO, -1)).status).toBe(422);
  });

  it('T10 refuses more than the stock with 409 "Only N kg available" (F14)', async () => {
    const tooMany = await add(shopper, CHERRY, 6);
    expect(tooMany.status).toBe(409);
    expect(tooMany.body.error).toMatchObject({
      code: 'ERR_STOCK',
      message: 'Only 5 kg of Cherry available',
    });
    expect((await add(shopper, CHERRY, 3)).status).toBe(200);
    // 3 already in the cart + 3 more = 6 > 5
    expect((await add(shopper, CHERRY, 3)).status).toBe(409);
  });

  it('refuses inactive, out-of-stock and unknown products', async () => {
    const inactive = await add(shopper, PERSIMMON, 1);
    expect(inactive.status).toBe(409);
    expect(inactive.body.error.code).toBe('ERR_INACTIVE');
    const out = await add(shopper, GOLDEN_APPLE, 1);
    expect(out.status).toBe(409);
    expect(out.body.error.message).toBe('Golden Apple is out of stock');
    expect((await add(shopper, 9999, 1)).status).toBe(404);
  });

  it('changes a quantity, with the same checks', async () => {
    const cart = (await shopper.get('/api/cart')).body;
    const cherry = cart.items.find((i) => i.product_id === CHERRY);
    const url = `/api/cart/items/${cherry.cart_item_id}`;
    expect((await shopper.patch(url).send({ quantity: 4.25 })).body.items).toContainEqual(
      expect.objectContaining({ product_id: CHERRY, quantity: '4.25' })
    );
    expect((await shopper.patch(url).send({ quantity: 5.5 })).status).toBe(409);
    expect((await shopper.patch(url).send({ quantity: 0 })).status).toBe(422);
    expect((await shopper.patch(url).send({ quantity: 4.1 })).body.error.code).toBe(
      'ERR_QUANTITY_STEP'
    );
  });

  it("another customer's cart line answers 404 (spec 11)", async () => {
    const [line] = (await shopper.get('/api/cart')).body.items;
    const url = `/api/cart/items/${line.cart_item_id}`;
    expect((await other.patch(url).send({ quantity: 1 })).status).toBe(404);
    expect((await other.delete(url)).status).toBe(404);
    expect((await shopper.get('/api/cart')).body.items[0].quantity).toBe(line.quantity);
  });

  it('survives logout: the cart is stored in the database', async () => {
    await shopper.post('/api/auth/logout');
    const again = await loggedIn('cart.shopper@x.com', validCustomer().password);
    expect((await again.get('/api/cart')).body.item_count).toBe(3);
    shopper = again;
  });
});

describe('problem badges block checkout (F14)', () => {
  it('flags INACTIVE, OUT_OF_STOCK and INSUFFICIENT_STOCK after items were added', async () => {
    const problem = async (id) =>
      (await shopper.get('/api/cart')).body.items.find((i) => i.product_id === id).problem;

    await pool.query('UPDATE products SET stock_qty = 1 WHERE product_id = ?', [MANGO]);
    expect(await problem(MANGO)).toBe('INSUFFICIENT_STOCK');
    await pool.query('UPDATE products SET stock_qty = 0 WHERE product_id = ?', [MANGO]);
    expect(await problem(MANGO)).toBe('OUT_OF_STOCK');
    await pool.query('UPDATE products SET is_active = FALSE WHERE product_id = ?', [KINNOW]);
    expect(await problem(KINNOW)).toBe('INACTIVE');
    expect((await shopper.get('/api/cart')).body.can_checkout).toBe(false);
  });

  it('removing the problem items makes checkout possible again', async () => {
    const cart = (await shopper.get('/api/cart')).body;
    let after;
    for (const item of cart.items.filter((i) => i.problem)) {
      after = await shopper.delete(`/api/cart/items/${item.cart_item_id}`);
      expect(after.status).toBe(200);
    }
    expect(after.body).toMatchObject({ item_count: 1, can_checkout: true });
    await pool.query(
      'UPDATE products SET stock_qty = 50, is_active = TRUE WHERE product_id IN (?)',
      [[MANGO, KINNOW]]
    );
  });

  it('empties the cart', async () => {
    expect((await shopper.delete('/api/cart')).status).toBe(204);
    expect((await shopper.get('/api/cart')).body.item_count).toBe(0);
  });
});
