// API tests: the public catalog (F07-F10, spec 10.4, T39) against the full demo data.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, insertUser, loggedIn, pool, resetTestDb } from './helpers.js';

let guest;

beforeAll(async () => {
  await resetTestDb({ withSeed: true }); // 25 fruits, 8 categories, reviews, orders
  guest = client();
});
afterAll(async () => pool.end());

const names = (res) => res.body.data.map((p) => p.product_name);

describe('categories (F07)', () => {
  it('returns a tree with Mangoes inside Tropical', async () => {
    const res = await guest.get('/api/catalog/categories');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(7); // 7 top-level categories
    const tropical = res.body.find((c) => c.category_name === 'Tropical');
    expect(tropical.children.map((c) => c.category_name)).toEqual(['Mangoes']);
  });
});

describe('product list (F07, F09, F10)', () => {
  it('lists only active products, 20 per page by default, with the total', async () => {
    const res = await guest.get('/api/catalog/products');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, page_size: 20, total: 24 }); // 25 minus the inactive Persimmon
    expect(res.body.data).toHaveLength(20);
    expect(names(res)).not.toContain('Persimmon (Japani Phal)');
    const second = await guest.get('/api/catalog/products?page=2');
    expect(second.body.data).toHaveLength(4);
  });

  it('never exposes exact stock; only LOW items show how many are left', async () => {
    const res = await guest.get('/api/catalog/products?page_size=100');
    const card = (name) => res.body.data.find((p) => p.product_name === name);
    expect(card('Kinnow')).toMatchObject({
      stock_status: 'IN_STOCK',
      stock_left: null,
      price: '300.00',
      unit: 'DOZEN',
    });
    expect(card('Cherry')).toMatchObject({ stock_status: 'LOW', stock_left: '5.00' });
    expect(card('Golden Apple')).toMatchObject({ stock_status: 'OUT', stock_left: null });
    expect(card('Kinnow')).not.toHaveProperty('stock_qty');
    expect(card('Kinnow').is_featured).toBe(true);
  });

  it('a parent category includes its children: Tropical has the mangoes', async () => {
    const tree = (await guest.get('/api/catalog/categories')).body;
    const tropical = tree.find((c) => c.category_name === 'Tropical');
    const res = await guest.get(`/api/catalog/products?category_id=${tropical.category_id}`);
    expect(names(res)).toEqual(
      expect.arrayContaining(['Banana', 'Sindhri Mango', 'Chaunsa Mango'])
    );
    expect(names(res)).not.toContain('Kinnow');
  });

  it('searches names and descriptions (FULLTEXT), and short terms with LIKE', async () => {
    expect(names(await guest.get('/api/catalog/products?q=mango'))).toEqual([
      'Chaunsa Mango',
      'Sindhri Mango',
    ]);
    expect(names(await guest.get('/api/catalog/products?q=juice'))).toEqual(['Malta']); // only in the description
    expect(names(await guest.get('/api/catalog/products?q=ki'))).toEqual(['Kinnow', 'Kiwi']); // 2 letters: LIKE
  });

  it('combines filters with AND: price range and in stock only', async () => {
    const res = await guest.get(
      '/api/catalog/products?min_price=300&max_price=400&in_stock=true&page_size=100'
    );
    for (const p of res.body.data) {
      expect(Number(p.price)).toBeGreaterThanOrEqual(300);
      expect(Number(p.price)).toBeLessThanOrEqual(400);
      expect(p.stock_status).not.toBe('OUT');
    }
    expect(names(res)).not.toContain('Golden Apple'); // 320 but out of stock
  });

  it('sorts by price, rating and newest; rejects unknown sort values', async () => {
    const asc = (
      await guest.get('/api/catalog/products?sort=price_asc&page_size=100')
    ).body.data.map((p) => Number(p.price));
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    const desc = (await guest.get('/api/catalog/products?sort=price_desc&page_size=3')).body.data;
    expect(desc[0].product_name).toBe('Cherry'); // Rs 1200
    const rated = (await guest.get('/api/catalog/products?sort=rating&page_size=100')).body.data;
    expect(rated[0].avg_rating).not.toBeNull(); // reviewed products first
    expect((await guest.get('/api/catalog/products?sort=product_name;DROP')).status).toBe(422);
  });

  it('rejects bad query values with 422', async () => {
    expect((await guest.get('/api/catalog/products?page=0')).status).toBe(422);
    expect((await guest.get('/api/catalog/products?page_size=500')).status).toBe(422);
    expect((await guest.get('/api/catalog/products?min_price=abc')).status).toBe(422);
  });
});

describe('product page (F08, F38)', () => {
  it('returns the full product with stock for the stepper, rating and category', async () => {
    const res = await guest.get('/api/catalog/products/6');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      product_name: 'Sindhri Mango',
      category_name: 'Mangoes',
      health_tip: 'Rich in vitamin A',
      origin: 'Mirpur Khas',
      stock_qty: '50.00',
    });
  });

  it('hides an inactive product (404), and answers 404 for unknown ids and 422 for bad ones', async () => {
    expect((await guest.get('/api/catalog/products/24')).status).toBe(404); // Persimmon, inactive
    expect((await guest.get('/api/catalog/products/9999')).status).toBe(404);
    expect((await guest.get('/api/catalog/products/abc')).status).toBe(422);
  });

  it("lists a product's reviews with the reviewer's first name only", async () => {
    const [[{ product_id: reviewed }]] = await pool.query('SELECT product_id FROM reviews LIMIT 1');
    const res = await guest.get(`/api/catalog/products/${reviewed}/reviews`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBeGreaterThan(0);
    const review = res.body.data[0];
    expect(review).toHaveProperty('rating');
    expect(review.reviewer_first_name).not.toContain(' ');
    expect(review).not.toHaveProperty('user_id');
  });
});

describe('featured, hostels and public settings', () => {
  it('returns the 6 featured fruits with their health tips, descriptions and origins', async () => {
    const res = await guest.get('/api/catalog/featured');
    expect(res.body.map((p) => p.product_name).sort()).toEqual(
      ['Aseel Dates', 'Cherry', 'Kinnow', 'Pineapple', 'Sindhri Mango', 'Strawberry'].sort()
    );
    expect(res.body[0].health_tip).toBeTruthy();
    expect(res.body.find((p) => p.product_name === 'Sindhri Mango')).toMatchObject({
      origin: 'Mirpur Khas',
      description: expect.stringContaining('Sindhri'),
    });
  });

  it('returns the shop-wide rating and the 4 newest good reviews with a comment (landing page)', async () => {
    const res = await guest.get('/api/catalog/reviews/latest');
    expect(res.status).toBe(200);
    const [[all]] = await pool.query(
      'SELECT ROUND(AVG(rating), 1) AS average, COUNT(*) AS total FROM reviews'
    );
    expect(res.body.total).toBe(Number(all.total));
    expect(res.body.average).toBe(Number(all.average));
    expect(res.body.reviews.length).toBeGreaterThan(0);
    expect(res.body.reviews.length).toBeLessThanOrEqual(4);
    for (const r of res.body.reviews) {
      expect(r.rating).toBeGreaterThanOrEqual(4);
      expect(r.comment.trim()).not.toBe('');
      expect(r.reviewer_first_name).not.toContain(' '); // first name only
      expect(r).toHaveProperty('product_name');
      expect(r).not.toHaveProperty('user_id');
    }
    const times = res.body.reviews.map((r) => new Date(r.created_at).getTime());
    expect(times).toEqual([...times].sort((x, y) => y - x)); // newest first
  });

  it('lists only active hostels (Liaquat is paused)', async () => {
    const res = await guest.get('/api/catalog/hostels');
    expect(res.body).toHaveLength(8);
    expect(res.body.map((h) => h.hostel_name)).not.toContain('Liaquat');
  });

  it('returns only the public settings, with store_open as true/false', async () => {
    const res = await guest.get('/api/catalog/settings/public');
    expect(res.body).toEqual({
      hero_title: 'Fresh fruit, delivered to your hostel door',
      hero_subtitle: expect.any(String),
      banner_text: 'Cash on delivery · No delivery fee',
      support_whatsapp: '923001234567',
      store_open: true,
    });
  });

  it('is public: works for a guest and for any logged-in role', async () => {
    await insertUser({ email: 'catalog.rider@x.com', role: 'RIDER' });
    const rider = await loggedIn('catalog.rider@x.com');
    expect((await rider.get('/api/catalog/products')).status).toBe(200);
  });
});

describe('T39 SQL injection attempts', () => {
  const attacks = [
    "' OR 1=1 --",
    "mango' UNION SELECT password_hash FROM users --",
    '"); DROP TABLE products; --',
    '+-><()~*"@ mango',
    '%',
    '_',
  ];

  it('search text is only ever data: no error, no leaked rows, tables intact', async () => {
    for (const q of attacks) {
      const res = await guest.get(`/api/catalog/products?q=${encodeURIComponent(q)}`);
      expect(res.status, q).toBe(200);
      expect(JSON.stringify(res.body), q).not.toMatch(/password|\$2[aby]\$|SQL|syntax/i);
      expect(res.body.total, q).toBeLessThan(24); // never "all rows" from a broken WHERE
    }
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM products');
    expect(n).toBe(25);
  });

  it('login email injection is rejected without leaking anything', async () => {
    const res = await client()
      .post('/api/auth/login')
      .send({ email: "admin@fruita.local' OR '1'='1", password: 'x' });
    expect([401, 422]).toContain(res.status);
    expect(JSON.stringify(res.body)).not.toMatch(/SQL|syntax|password_hash/i);
  });
});
