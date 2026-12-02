// API tests: admin products, categories and image upload (F41, spec 10.9, 11, T40), against
// the full demo data so that products with order history exist.
import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { config } from '../../src/config.js';
import { client, insertUser, loggedIn, pool, resetTestDb } from './helpers.js';

let admin;
let guest;

beforeAll(async () => {
  await rm(config.uploadDir, { recursive: true, force: true }); // temporary test folder
  await resetTestDb({ withSeed: true }); // also copies the seed pictures into it
  admin = await loggedIn('admin@fruita.local', 'Admin@12345');
  guest = client();
});
afterAll(async () => {
  await rm(config.uploadDir, { recursive: true, force: true });
  await pool.end();
});

const categoryId = async (name) => {
  const [[row]] = await pool.query('SELECT category_id FROM categories WHERE category_name = ?', [
    name,
  ]);
  return row.category_id;
};

const newProduct = async (overrides = {}) => ({
  product_name: 'Loquat',
  category_id: await categoryId('Seasonal Specials'),
  unit: 'KG',
  price: 280,
  stock_qty: 12.5,
  description: 'Small, tangy and sweet spring fruit.',
  health_tip: 'Good source of vitamin A',
  origin: 'Swat',
  ...overrides,
});

describe('only the admin may manage the catalog (spec 2.3)', () => {
  it('guest 401, customer and rider 403', async () => {
    expect((await guest.get('/api/admin/products')).status).toBe(401);
    await insertUser({ email: 'shop.customer@x.com' });
    await insertUser({ email: 'shop.rider@x.com', role: 'RIDER' });
    const customer = await loggedIn('shop.customer@x.com');
    const rider = await loggedIn('shop.rider@x.com');
    expect((await customer.get('/api/admin/products')).status).toBe(403);
    expect((await rider.post('/api/admin/categories').send({ category_name: 'X1' })).status).toBe(
      403
    );
  });
});

describe('products (F41)', () => {
  it('lists every product, inactive ones too, with exact stock', async () => {
    const res = await admin.get('/api/admin/products?page_size=100');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(25);
    const persimmon = res.body.data.find((p) => p.product_id === 24);
    expect(persimmon).toMatchObject({ is_active: false });
    const kinnow = res.body.data.find((p) => p.product_name === 'Kinnow');
    expect(kinnow).toHaveProperty('stock_qty');
    expect(kinnow.is_low).toBe(false);
  });

  it('filters by status, low stock, out of stock, category and name', async () => {
    const inactive = await admin.get('/api/admin/products?status=inactive');
    expect(inactive.body.data.map((p) => p.product_id)).toEqual([24]);
    const out = await admin.get('/api/admin/products?stock=out');
    expect(out.body.data.map((p) => p.product_name)).toEqual(['Golden Apple']);
    const low = await admin.get('/api/admin/products?stock=low&page_size=100');
    expect(low.body.data.every((p) => p.is_low)).toBe(true);
    expect(low.body.data.map((p) => p.product_name)).toEqual(
      expect.arrayContaining(['Grapefruit', 'Chaunsa Mango', 'Apricot', 'Cherry', 'Strawberry'])
    );
    const tropical = await admin.get(
      `/api/admin/products?category_id=${await categoryId('Tropical')}`
    );
    expect(tropical.body.data.map((p) => p.product_name)).toContain('Sindhri Mango'); // in Mangoes
    const search = await admin.get('/api/admin/products?q=apple');
    expect(search.body.data.map((p) => p.product_name)).toEqual(
      expect.arrayContaining(['Golden Apple', 'Kala Kulu Apple', 'Pineapple'])
    );
  });

  it('creates a product that then appears in the public shop', async () => {
    const res = await admin.post('/api/admin/products').send(await newProduct());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      product_name: 'Loquat',
      category_name: 'Seasonal Specials',
      stock_qty: '12.50',
      low_stock_threshold: 10,
      is_active: true,
      is_featured: false,
      image_url: null,
    });
    const shop = await guest.get(`/api/catalog/products/${res.body.product_id}`);
    expect(shop.status).toBe(200);
  });

  it('rejects invalid products with 422 and the field name', async () => {
    const bad = async (overrides) =>
      admin.post('/api/admin/products').send(await newProduct(overrides));
    expect((await bad({ price: 0 })).body.error.details.field).toBe('price');
    expect((await bad({ unit: 'BOX' })).body.error.details.field).toBe('unit');
    expect((await bad({ product_name: 'x'.repeat(101) })).body.error.details.field).toBe(
      'product_name'
    );
    expect((await bad({ stock_qty: -1 })).status).toBe(422);
    const unknownCategory = await bad({ category_id: 9999 }); // foreign key, error 1452
    expect(unknownCategory.status).toBe(422);
    expect(unknownCategory.body.error).toMatchObject({
      message: 'This category does not exist',
      details: { field: 'category_id' },
    });
  });

  it('edits only the fields sent, and can clear optional text', async () => {
    const created = (
      await admin.post('/api/admin/products').send(await newProduct({ product_name: 'Jaman' }))
    ).body;
    const url = `/api/admin/products/${created.product_id}`;
    const res = await admin.patch(url).send({ price: 310.5, health_tip: '', is_featured: true });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      price: '310.50',
      health_tip: null,
      is_featured: true,
      origin: 'Swat', // unchanged
    });
    expect((await admin.patch(url).send({})).status).toBe(422);
    expect((await admin.patch('/api/admin/products/9999').send({ price: 5 })).status).toBe(404);
    // stock is not editable here: the unknown field is dropped, only the price changes
    const ignored = await admin.patch(url).send({ stock_qty: 999, price: 311 });
    expect(ignored.body).toMatchObject({ stock_qty: '12.50', price: '311.00' });
  });

  it('sets and adjusts stock; stock never goes below 0 (BR2)', async () => {
    const url = '/api/admin/products/1/stock'; // Kinnow
    expect((await admin.patch(url).send({ stock_qty: 40 })).body.stock_qty).toBe('40.00');
    expect((await admin.patch(url).send({ adjust_by: 2.5 })).body.stock_qty).toBe('42.50');
    const minus = await admin.patch(url).send({ adjust_by: -42.5 });
    expect(minus.body).toMatchObject({ stock_qty: '0.00', is_low: true });
    const tooMuch = await admin.patch(url).send({ adjust_by: -1 });
    expect(tooMuch.status).toBe(422);
    expect(tooMuch.body.error.message).toContain('below 0');
    expect((await admin.patch(url).send({})).status).toBe(422);
    expect((await admin.patch(url).send({ stock_qty: 1, adjust_by: 1 })).status).toBe(422);
    const missing = await admin.patch('/api/admin/products/9999/stock').send({ adjust_by: 1 });
    expect(missing.status).toBe(404);
    // the low-stock trigger (BR20) started counting
    const [[row]] = await pool.query('SELECT low_stock_since FROM products WHERE product_id = 1');
    expect(row.low_stock_since).not.toBeNull();
  });

  it('a deactivated product leaves the shop but stays in old orders (P3 gate)', async () => {
    const [[{ product_id: id, n_lines: lines }]] = await pool.query(
      `SELECT oi.product_id, COUNT(*) AS n_lines FROM order_items oi
       JOIN products p ON p.product_id = oi.product_id WHERE p.is_active = TRUE
       GROUP BY oi.product_id ORDER BY n_lines DESC LIMIT 1`
    );
    const url = `/api/admin/products/${id}/active`;
    expect((await admin.patch(url).send({ is_active: false })).body.is_active).toBe(false);
    expect((await guest.get(`/api/catalog/products/${id}`)).status).toBe(404);
    const shop = await guest.get('/api/catalog/products?page_size=100');
    expect(shop.body.data.map((p) => p.product_id)).not.toContain(id);
    const [[{ still }]] = await pool.query(
      `SELECT COUNT(*) AS still FROM order_items oi
       JOIN products p ON p.product_id = oi.product_id WHERE oi.product_id = ?`,
      [id]
    );
    expect(still).toBe(lines);
    expect((await admin.patch(url).send({ is_active: true })).body.is_active).toBe(true);
    expect((await guest.get(`/api/catalog/products/${id}`)).status).toBe(200);
    expect((await admin.patch(url).send({ is_active: 'no' })).status).toBe(422);
  });

  it('there is no way to delete a product', async () => {
    expect((await admin.delete('/api/admin/products/1')).status).toBe(404);
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM products WHERE product_id = 1');
    expect(n).toBe(1);
  });
});

describe('categories (F41)', () => {
  it('lists the tree with product counts', async () => {
    const res = await admin.get('/api/admin/categories');
    expect(res.status).toBe(200);
    const tropical = res.body.find((c) => c.category_name === 'Tropical');
    expect(tropical.children[0]).toMatchObject({ category_name: 'Mangoes', product_count: 2 });
  });

  it('creates, renames and moves categories', async () => {
    const top = await admin.post('/api/admin/categories').send({ category_name: 'Exotic' });
    expect(top.status).toBe(201);
    expect(top.body).toMatchObject({ category_name: 'Exotic', parent_category_id: null });
    const child = await admin
      .post('/api/admin/categories')
      .send({ category_name: 'Dragon Fruit', parent_category_id: top.body.category_id });
    expect(child.body.parent_category_id).toBe(top.body.category_id);

    const url = `/api/admin/categories/${child.body.category_id}`;
    const renamed = await admin.patch(url).send({ category_name: 'Dragon Fruits' });
    expect(renamed.body.category_name).toBe('Dragon Fruits');
    const moved = await admin.patch(url).send({ parent_category_id: null });
    expect(moved.body.parent_category_id).toBeNull();
    // and back under Exotic, for the next tests
    await admin.patch(url).send({ parent_category_id: top.body.category_id });
  });

  it('refuses duplicates, unknown parents and cycles (trigger trg_categories_bu)', async () => {
    const dup = await admin.post('/api/admin/categories').send({ category_name: 'Citrus' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.details.field).toBe('category_name');
    const noParent = await admin
      .post('/api/admin/categories')
      .send({ category_name: 'Orphans', parent_category_id: 9999 });
    expect(noParent.status).toBe(422);
    expect(noParent.body.error.details.field).toBe('parent_category_id');

    const exotic = await categoryId('Exotic');
    const dragon = await categoryId('Dragon Fruits');
    const url = `/api/admin/categories/${exotic}`;
    expect((await admin.patch(url).send({ parent_category_id: exotic })).status).toBe(422);
    const cycle = await admin.patch(url).send({ parent_category_id: dragon });
    expect(cycle.status).toBe(422);
    expect(cycle.body.error.message).toBe('A category cannot be inside itself');
    const missing = await admin.patch('/api/admin/categories/9999').send({ category_name: 'Nope' });
    expect(missing.status).toBe(404);
  });

  it('deletes only empty categories (409 with products or children)', async () => {
    const remove = async (name) => admin.delete(`/api/admin/categories/${await categoryId(name)}`);
    const withProducts = await remove('Citrus');
    expect(withProducts.status).toBe(409);
    expect(withProducts.body.error.code).toBe('ERR_IN_USE');
    const withChildren = await remove('Exotic');
    expect(withChildren.status).toBe(409);
    expect(withChildren.body.error.message).toContain('sub-categories');

    expect((await remove('Dragon Fruits')).status).toBe(204);
    expect((await remove('Exotic')).status).toBe(204);
    expect((await admin.delete('/api/admin/categories/9999')).status).toBe(404);
  });
});

describe('image upload (F41, spec 11, T40)', () => {
  const png = (width = 1200, height = 900) =>
    sharp({ create: { width, height, channels: 3, background: '#f5a524' } })
      .png()
      .toBuffer();
  const upload = (id, buffer, filename = 'photo.png', field = 'image') =>
    admin.post(`/api/admin/products/${id}/image`).attach(field, buffer, filename);
  const fileOf = (url) => path.join(config.uploadDir, 'products', path.basename(url));

  it('re-encodes a picture to an 800x800 WebP named <id>-<random>.webp', async () => {
    const res = await upload(2, await png());
    expect(res.status).toBe(200);
    expect(res.body.image_url).toMatch(/^\/uploads\/products\/2-[0-9a-f]{16}\.webp$/);
    // read into memory first: sharp keeps a file it opened by name locked on Windows
    const meta = await sharp(await readFile(fileOf(res.body.image_url))).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 800, height: 800 });

    // served as a plain file with nosniff (spec 11)
    const served = await guest.get(res.body.image_url);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/webp');
    expect(served.headers['x-content-type-options']).toBe('nosniff');
  });

  it('replacing a picture deletes the old upload', async () => {
    const first = (await upload(3, await png())).body.image_url;
    const second = (await upload(3, await png(600, 600))).body.image_url;
    expect(second).not.toBe(first);
    expect(existsSync(fileOf(first))).toBe(false);
    expect(existsSync(fileOf(second))).toBe(true);
  });

  it('T40: a .php file renamed .jpg is rejected by the magic-byte check', async () => {
    // A small PHP page. It is put together here (not written out in full) only so that
    // antivirus tools do not mistake this test file for a real web shell.
    const php = Buffer.from(['<', '?php', " echo 'not a picture'; ", '?', '>\n'].join(''));
    const res = await upload(4, php, 'shell.jpg');
    expect(res.status).toBe(422);
    expect(res.body.error).toMatchObject({
      code: 'ERR_VALIDATION',
      message: 'The file must be a JPG, PNG or WebP picture',
      details: { field: 'image' },
    });
    const [[{ image_url: url }]] = await pool.query(
      'SELECT image_url FROM products WHERE product_id = 4'
    );
    expect(url).toBe('/uploads/products/grapefruit.webp'); // unchanged
  });

  it('rejects damaged pictures, files over 2 MB, a missing file and a wrong field', async () => {
    const real = await png();
    const damaged = Buffer.concat([real.subarray(0, 40), Buffer.alloc(200)]); // PNG start, junk
    expect((await upload(5, damaged)).body.error.message).toBe(
      'This picture is damaged or cannot be read'
    );
    const tooBig = await upload(5, Buffer.concat([real, Buffer.alloc(2 * 1024 * 1024)]));
    expect(tooBig.status).toBe(422);
    expect(tooBig.body.error.message).toBe('The picture must be 2 MB or smaller');
    const none = await admin.post('/api/admin/products/5/image');
    expect(none.status).toBe(422);
    expect(none.body.error.message).toBe('Choose a picture');
    expect((await upload(5, real, 'photo.png', 'photo')).status).toBe(422);
    expect((await upload(9999, real)).status).toBe(404);
  });

  it('needs the CSRF header like every other change', async () => {
    const res = await admin
      .post('/api/admin/products/2/image')
      .unset('X-Requested-With')
      .attach('image', await png(), 'photo.png');
    expect(res.status).toBe(403);
  });
});
