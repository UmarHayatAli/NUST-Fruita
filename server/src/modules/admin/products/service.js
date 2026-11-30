// Admin product management (F41, spec 10.9). Unlike the public catalog, the admin sees every
// product, including inactive ones, with the exact stock. Products are never deleted: one
// with order history must stay (F41), so "remove from the shop" means is_active = FALSE.
import { pool } from '../../../db.js';
import { AppError } from '../../../utils/appError.js';
import { removeOldProductImage, saveProductImage } from '../../../utils/images.js';
import { offsetOf, pageOf } from '../../../utils/pagination.js';

const COLUMNS = `p.product_id, p.product_name, p.category_id, c.category_name, p.unit, p.price,
  p.stock_qty, p.low_stock_threshold, p.stock_qty <= p.low_stock_threshold AS is_low,
  p.is_featured, p.is_active, p.image_url, p.created_at`;

const DETAIL_COLUMNS = `${COLUMNS}, p.description, p.health_tip, p.origin, p.low_stock_since`;

const toProduct = (row) => ({
  ...row,
  is_low: Boolean(row.is_low),
  is_featured: Boolean(row.is_featured),
  is_active: Boolean(row.is_active),
});

const notFound = () => new AppError(404, 'ERR_NOT_FOUND', 'Product not found');

// The fields an admin may set. Anything else in a request was already dropped by zod.
const EDITABLE = [
  'product_name',
  'category_id',
  'unit',
  'price',
  'low_stock_threshold',
  'description',
  'health_tip',
  'origin',
  'is_featured',
  'is_active',
];

// GET /products: the admin product table, sorted by name, with filters.
export async function listProducts({ q, category_id, status, stock, page, page_size }) {
  const where = ['TRUE'];
  const params = [];
  if (q) {
    where.push('p.product_name LIKE ?');
    params.push(`%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`);
  }
  if (category_id) {
    // A parent category includes its sub-categories, as in the shop.
    where.push(`p.category_id IN (
      WITH RECURSIVE tree AS (
        SELECT category_id FROM categories WHERE category_id = ?
        UNION ALL
        SELECT k.category_id FROM categories k JOIN tree t ON k.parent_category_id = t.category_id)
      SELECT category_id FROM tree)`);
    params.push(category_id);
  }
  if (status === 'active') where.push('p.is_active = TRUE');
  if (status === 'inactive') where.push('p.is_active = FALSE');
  if (stock === 'low') where.push('p.stock_qty <= p.low_stock_threshold');
  if (stock === 'out') where.push('p.stock_qty <= 0');

  const from = `FROM products p JOIN categories c ON c.category_id = p.category_id
    WHERE ${where.join(' AND ')}`;
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} ${from} ORDER BY p.product_name, p.product_id LIMIT ? OFFSET ?`,
    [...params, page_size, offsetOf({ page, page_size })]
  );
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total ${from}`, params);
  return pageOf(rows.map(toProduct), total, { page, page_size });
}

// GET /products/:id: one product for the edit form (also when inactive).
export async function getProduct(productId, db = pool) {
  const [rows] = await db.query(
    `SELECT ${DETAIL_COLUMNS} FROM products p
     JOIN categories c ON c.category_id = p.category_id WHERE p.product_id = ?`,
    [productId]
  );
  if (!rows[0]) throw notFound();
  return toProduct(rows[0]);
}

// POST /products
export async function createProduct(data) {
  const [result] = await pool.query(
    `INSERT INTO products (product_name, category_id, unit, price, stock_qty, low_stock_threshold,
       description, health_tip, origin, is_featured, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.product_name,
      data.category_id,
      data.unit,
      data.price,
      data.stock_qty,
      data.low_stock_threshold,
      data.description ?? null,
      data.health_tip ?? null,
      data.origin ?? null,
      data.is_featured,
      data.is_active,
    ]
  );
  return getProduct(result.insertId);
}

// PATCH /products/:id: only the fields that were sent change.
export async function updateProduct(productId, data) {
  const fields = EDITABLE.filter((name) => data[name] !== undefined);
  const [result] = await pool.query(
    `UPDATE products SET ${fields.map((name) => `${name} = ?`).join(', ')} WHERE product_id = ?`,
    [...fields.map((name) => data[name]), productId]
  );
  if (result.affectedRows === 0) throw notFound();
  return getProduct(productId);
}

// PATCH /products/:id/stock: {stock_qty} sets the amount; {adjust_by} adds or removes some
// in one statement, so two admins adjusting at once never lose an update. Stock may not go
// below 0 (BR2); the WHERE clause refuses that instead of letting the CHECK fail.
export async function updateStock(productId, { stock_qty, adjust_by }) {
  if (stock_qty !== undefined) {
    const [result] = await pool.query('UPDATE products SET stock_qty = ? WHERE product_id = ?', [
      stock_qty,
      productId,
    ]);
    if (result.affectedRows === 0) throw notFound();
    return getProduct(productId);
  }
  const [result] = await pool.query(
    `UPDATE products SET stock_qty = stock_qty + ?
     WHERE product_id = ? AND stock_qty + ? >= 0`,
    [adjust_by, productId, adjust_by]
  );
  if (result.affectedRows === 0) {
    const current = await getProduct(productId); // 404 if it does not exist
    throw new AppError(
      422,
      'ERR_VALIDATION',
      `Stock cannot go below 0 (there is ${Number(current.stock_qty)} now)`,
      { field: 'adjust_by' }
    );
  }
  return getProduct(productId);
}

// PATCH /products/:id/active: hide from or show in the shop. Old orders are not affected:
// their order_items keep the price paid and still point at this row, which is never deleted.
export async function setActive(productId, isActive) {
  return updateProduct(productId, { is_active: isActive });
}

// POST /products/:id/image: saves the re-encoded picture, points the product at it, then
// removes the product's previous upload.
export async function replaceImage(productId, buffer) {
  const before = await getProduct(productId); // 404 before any file is written
  const imageUrl = await saveProductImage(productId, buffer);
  await pool.query('UPDATE products SET image_url = ? WHERE product_id = ?', [imageUrl, productId]);
  await removeOldProductImage(productId, before.image_url);
  return getProduct(productId);
}
