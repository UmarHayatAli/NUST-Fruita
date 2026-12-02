// The customer's cart (F13, F14, spec 10.6). It lives in carts / cart_items, so it survives
// logout and works across devices. The cart row is created on the first add.
//   - Adding a product already in the cart increases that line (UNIQUE cart_id + product_id).
//   - A quantity above the stock is refused with 409 "Only N kg available" (F14).
//   - The quantity step (0.25 kg; whole dozens and pieces) is checked by MySQL triggers.
//   - Items that became inactive or short of stock after they were added are flagged with a
//     "problem"; checkout is blocked until they are fixed (F14). place_order checks again.
import { pool } from '../../db.js';
import { AppError } from '../../utils/appError.js';

const UNIT_WORD = { KG: 'kg', DOZEN: 'dozen', PIECE: 'pieces' };
const qtyText = (qty, unit) => `${Number(qty)} ${UNIT_WORD[unit]}`;

function problemOf(item) {
  if (!item.is_active) return 'INACTIVE';
  if (Number(item.stock_qty) <= 0) return 'OUT_OF_STOCK';
  if (Number(item.quantity) > Number(item.stock_qty)) return 'INSUFFICIENT_STOCK';
  return null;
}

// GET /cart: {items, item_count, total, can_checkout}
export async function getCart(userId, db = pool) {
  const [rows] = await db.query(
    `SELECT ci.cart_item_id, p.product_id, p.product_name, p.image_url, p.unit, p.price,
            ci.quantity, ROUND(ci.quantity * p.price, 2) AS line_total, p.stock_qty, p.is_active
     FROM carts c
     JOIN cart_items ci ON ci.cart_id = c.cart_id
     JOIN products p ON p.product_id = ci.product_id
     WHERE c.user_id = ?
     ORDER BY ci.cart_item_id`,
    [userId]
  );
  const items = rows.map((row) => {
    const item = { ...row, is_active: Boolean(row.is_active) };
    return { ...item, problem: problemOf(item) };
  });
  // Money is summed in cents, so 0.1 + 0.2 style errors never appear.
  const cents = items.reduce((sum, item) => sum + Math.round(Number(item.line_total) * 100), 0);
  return {
    items,
    item_count: items.length,
    total: (cents / 100).toFixed(2),
    can_checkout: items.length > 0 && items.every((item) => item.problem === null),
  };
}

// Locks the product row while the cart changes, and checks it can be bought in this amount.
async function checkProduct(conn, productId, quantity) {
  const [[product]] = await conn.query(
    'SELECT product_name, unit, stock_qty, is_active FROM products WHERE product_id = ? FOR SHARE',
    [productId]
  );
  if (!product) throw new AppError(404, 'ERR_NOT_FOUND', 'Product not found');
  if (!product.is_active) {
    throw new AppError(409, 'ERR_INACTIVE', `${product.product_name} is no longer available`);
  }
  if (Number(product.stock_qty) <= 0) {
    throw new AppError(409, 'ERR_STOCK', `${product.product_name} is out of stock`);
  }
  if (quantity > Number(product.stock_qty)) {
    throw new AppError(
      409,
      'ERR_STOCK',
      `Only ${qtyText(product.stock_qty, product.unit)} of ${product.product_name} available`,
      { field: 'quantity', available: product.stock_qty }
    );
  }
}

async function inTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// POST /cart/items: creates the cart on first use, or adds to an existing line.
export async function addItem(userId, { product_id, quantity }) {
  await inTransaction(async (conn) => {
    // LAST_INSERT_ID(cart_id) makes insertId the existing cart's id when the row exists.
    const [cart] = await conn.query(
      `INSERT INTO carts (user_id) VALUES (?)
       ON DUPLICATE KEY UPDATE cart_id = LAST_INSERT_ID(cart_id)`,
      [userId]
    );
    const cartId = cart.insertId;
    const [[line]] = await conn.query(
      'SELECT quantity FROM cart_items WHERE cart_id = ? AND product_id = ? FOR UPDATE',
      [cartId, product_id]
    );
    const newQuantity = Math.round((Number(line?.quantity ?? 0) + quantity) * 100) / 100;
    await checkProduct(conn, product_id, newQuantity);
    await conn.query(
      `INSERT INTO cart_items (cart_id, product_id, quantity) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = ?`,
      [cartId, product_id, newQuantity, newQuantity]
    );
  });
  return getCart(userId);
}

// The customer's own cart line; another customer's line answers 404 (spec 11).
async function ownLine(conn, userId, cartItemId) {
  const [[line]] = await conn.query(
    `SELECT ci.cart_item_id, ci.product_id FROM cart_items ci
     JOIN carts c ON c.cart_id = ci.cart_id
     WHERE ci.cart_item_id = ? AND c.user_id = ? FOR UPDATE`,
    [cartItemId, userId]
  );
  if (!line) throw new AppError(404, 'ERR_NOT_FOUND', 'This item is not in your cart');
  return line;
}

// PATCH /cart/items/:id: sets the quantity (same checks as adding).
export async function updateItem(userId, cartItemId, { quantity }) {
  await inTransaction(async (conn) => {
    const line = await ownLine(conn, userId, cartItemId);
    await checkProduct(conn, line.product_id, quantity);
    await conn.query('UPDATE cart_items SET quantity = ? WHERE cart_item_id = ?', [
      quantity,
      cartItemId,
    ]);
  });
  return getCart(userId);
}

// DELETE /cart/items/:id
export async function removeItem(userId, cartItemId) {
  await inTransaction(async (conn) => {
    await ownLine(conn, userId, cartItemId);
    await conn.query('DELETE FROM cart_items WHERE cart_item_id = ?', [cartItemId]);
  });
  return getCart(userId);
}

// DELETE /cart: empties the cart (the cart row itself stays).
export async function clearCart(userId) {
  await pool.query(
    'DELETE ci FROM cart_items ci JOIN carts c ON c.cart_id = ci.cart_id WHERE c.user_id = ?',
    [userId]
  );
}
