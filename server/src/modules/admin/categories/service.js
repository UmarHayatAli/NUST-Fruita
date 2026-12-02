// Admin category management (F41, spec 10.9): create, rename, move to another parent, and
// delete an empty category. The database itself refuses the unsafe cases:
//   - a duplicate name (UNIQUE uq_categories_name -> 409),
//   - a category inside itself or its own sub-category (trigger trg_categories_bu -> 422),
//   - deleting a category that still has products or sub-categories (foreign keys -> 409).
// The checks before DELETE only give a clearer message; the foreign keys are the real guard.
import { pool } from '../../../db.js';
import { AppError } from '../../../utils/appError.js';
import { buildCategoryTree } from '../../../utils/tree.js';

const notFound = () => new AppError(404, 'ERR_NOT_FOUND', 'Category not found');

// GET /categories: the tree, with how many products each category holds directly.
export async function listCategories() {
  const [rows] = await pool.query(
    `SELECT c.category_id, c.category_name, c.parent_category_id,
            (SELECT COUNT(*) FROM products p WHERE p.category_id = c.category_id) AS product_count
     FROM categories c ORDER BY c.category_name`
  );
  return buildCategoryTree(rows);
}

async function getCategory(categoryId) {
  const [rows] = await pool.query(
    'SELECT category_id, category_name, parent_category_id FROM categories WHERE category_id = ?',
    [categoryId]
  );
  if (!rows[0]) throw notFound();
  return rows[0];
}

// POST /categories
export async function createCategory({ category_name, parent_category_id }) {
  const [result] = await pool.query(
    'INSERT INTO categories (category_name, parent_category_id) VALUES (?, ?)',
    [category_name, parent_category_id]
  );
  return getCategory(result.insertId);
}

// PATCH /categories/:id: rename and/or move (parent_category_id null = top level).
export async function updateCategory(categoryId, data) {
  const fields = ['category_name', 'parent_category_id'].filter((f) => data[f] !== undefined);
  const [result] = await pool.query(
    `UPDATE categories SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE category_id = ?`,
    [...fields.map((f) => data[f]), categoryId]
  );
  if (result.affectedRows === 0) throw notFound();
  return getCategory(categoryId);
}

// DELETE /categories/:id: only when it has no products and no sub-categories.
export async function deleteCategory(categoryId) {
  const [[usage]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM products WHERE category_id = ?) AS products,
            (SELECT COUNT(*) FROM categories WHERE parent_category_id = ?) AS children`,
    [categoryId, categoryId]
  );
  if (usage.products > 0) {
    throw new AppError(
      409,
      'ERR_IN_USE',
      `This category still has ${usage.products} product(s). Move them to another category first.`
    );
  }
  if (usage.children > 0) {
    throw new AppError(
      409,
      'ERR_IN_USE',
      'This category has sub-categories. Move or delete them first.'
    );
  }
  const [result] = await pool.query('DELETE FROM categories WHERE category_id = ?', [categoryId]);
  if (result.affectedRows === 0) throw notFound();
}
