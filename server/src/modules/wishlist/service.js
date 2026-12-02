// The customer's wishlist (F12, spec 10.5). One row per customer and product (primary key), so
// saving twice is harmless. A saved fruit that is no longer sold stays listed, marked inactive.
import { pool } from '../../db.js';
import { CARD_COLUMNS, FROM_PRODUCTS, productDetail, toCard } from '../catalog/service.js';

// GET /me/wishlist: newest first.
export async function listWishlist(userId) {
  const [rows] = await pool.query(
    `SELECT ${CARD_COLUMNS}, p.is_active
     ${FROM_PRODUCTS} JOIN wishlist_items w ON w.product_id = p.product_id
     WHERE w.user_id = ? ORDER BY w.added_at DESC, p.product_id DESC`,
    [userId]
  );
  return rows.map((row) => ({ ...toCard(row), is_active: Boolean(row.is_active) }));
}

// PUT /me/wishlist/:productId
export async function addToWishlist(userId, productId) {
  await productDetail(productId); // 404 for unknown or inactive products
  await pool.query(
    `INSERT INTO wishlist_items (user_id, product_id) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE product_id = product_id`,
    [userId, productId]
  );
}

// DELETE /me/wishlist/:productId
export async function removeFromWishlist(userId, productId) {
  await pool.query('DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?', [
    userId,
    productId,
  ]);
}
