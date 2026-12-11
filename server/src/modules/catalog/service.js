// Public catalog (F07-F10, spec 10.4). Only active products are ever shown here.
// Every query is parameterised; the parts that cannot be parameters (sort order) come from
// a fixed whitelist, never from the request (spec 11).
import { pool } from '../../db.js';
import { AppError } from '../../utils/appError.js';
import { offsetOf, pageOf } from '../../utils/pagination.js';
import { buildCategoryTree } from '../../utils/tree.js';

// F10: each allowed sort option and its ORDER BY. product_id breaks ties, so paging is stable.
const ORDER_BY = {
  name: 'p.product_name ASC, p.product_id',
  price_asc: 'p.price ASC, p.product_id',
  price_desc: 'p.price DESC, p.product_id',
  newest: 'p.created_at DESC, p.product_id DESC',
  // Products without reviews or sales go last.
  rating: 'r.avg_rating IS NULL, r.avg_rating DESC, r.review_count DESC, p.product_id',
  popular: 's.units_sold IS NULL, s.units_sold DESC, p.product_id',
};

// The public never sees the exact stock (spec 10.4), only IN_STOCK / LOW / OUT, plus
// "Only N left" when it is LOW (F08).
const STOCK_STATUS = `CASE
    WHEN p.stock_qty <= 0 THEN 'OUT'
    WHEN p.stock_qty <= p.low_stock_threshold THEN 'LOW'
    ELSE 'IN_STOCK' END`;

export const CARD_COLUMNS = `p.product_id, p.product_name, p.price, p.unit, p.image_url, p.is_featured,
  ${STOCK_STATUS} AS stock_status,
  IF(p.stock_qty > 0 AND p.stock_qty <= p.low_stock_threshold, p.stock_qty, NULL) AS stock_left,
  r.avg_rating, COALESCE(r.review_count, 0) AS review_count`;

export const FROM_PRODUCTS = `FROM products p
  LEFT JOIN v_product_ratings r ON r.product_id = p.product_id
  LEFT JOIN v_product_sales_30d s ON s.product_id = p.product_id`;

export const toCard = (row) => ({ ...row, is_featured: Boolean(row.is_featured) });

// F07: the category tree, [{category_id, category_name, children: [...]}].
export async function categoryTree() {
  const [rows] = await pool.query(
    'SELECT category_id, category_name, parent_category_id FROM categories ORDER BY category_name'
  );
  return buildCategoryTree(rows);
}

// F09 search: words of 3+ letters use the FULLTEXT index on name and description; shorter
// searches fall back to LIKE on the name. Characters that mean something in MySQL's boolean
// search syntax (+ - < > ( ) ~ * " @) are removed first, so they cannot break the query.
function searchCondition(q) {
  const words = q
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);
  if (words.length > 0 && words.every((w) => w.length >= 3)) {
    // "+mango* +sindhri*": every word must appear, as a whole word or a word start.
    return {
      sql: 'MATCH(p.product_name, p.description) AGAINST (? IN BOOLEAN MODE)',
      params: [words.map((w) => `+${w}*`).join(' ')],
    };
  }
  // LIKE wildcards typed by the user (% and _) are escaped so they match literally.
  const literal = q.replace(/[\\%_]/g, (c) => `\\${c}`);
  return { sql: 'p.product_name LIKE ?', params: [`%${literal}%`] };
}

// F07, F09, F10: the shop's product list.
export async function listProducts({
  q,
  category_id,
  min_price,
  max_price,
  in_stock,
  sort,
  page,
  page_size,
}) {
  const where = ['p.is_active = TRUE'];
  const params = [];

  if (q) {
    const search = searchCondition(q);
    where.push(search.sql);
    params.push(...search.params);
  }
  if (category_id) {
    // A parent category includes all its sub-categories, at any depth (F07).
    where.push(`p.category_id IN (
      WITH RECURSIVE tree AS (
        SELECT category_id FROM categories WHERE category_id = ?
        UNION ALL
        SELECT c.category_id FROM categories c JOIN tree t ON c.parent_category_id = t.category_id)
      SELECT category_id FROM tree)`);
    params.push(category_id);
  }
  if (min_price !== undefined) {
    where.push('p.price >= ?');
    params.push(min_price);
  }
  if (max_price !== undefined) {
    where.push('p.price <= ?');
    params.push(max_price);
  }
  if (in_stock) where.push('p.stock_qty > 0');

  const whereSql = where.join(' AND ');
  const [rows] = await pool.query(
    `SELECT ${CARD_COLUMNS} ${FROM_PRODUCTS} WHERE ${whereSql}
     ORDER BY ${ORDER_BY[sort]} LIMIT ? OFFSET ?`,
    [...params, page_size, offsetOf({ page, page_size })]
  );
  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM products p WHERE ${whereSql}`,
    params
  );
  return pageOf(rows.map(toCard), total, { page, page_size });
}

// Landing page and shop highlights (F54, F53). The description and origin are told on the
// landing page's featured chapters (D78).
export async function featuredProducts() {
  const [rows] = await pool.query(
    `SELECT ${CARD_COLUMNS}, p.health_tip, p.description, p.origin ${FROM_PRODUCTS}
     WHERE p.is_active = TRUE AND p.is_featured = TRUE ORDER BY p.product_name`
  );
  return rows.map(toCard);
}

// F08: one product page. stock_qty is included for the quantity stepper's maximum.
export async function productDetail(productId) {
  const [rows] = await pool.query(
    `SELECT ${CARD_COLUMNS}, p.description, p.health_tip, p.origin, p.stock_qty,
            p.category_id, c.category_name
     ${FROM_PRODUCTS}
     JOIN categories c ON c.category_id = p.category_id
     WHERE p.product_id = ? AND p.is_active = TRUE`,
    [productId]
  );
  if (!rows[0]) throw new AppError(404, 'ERR_NOT_FOUND', 'Product not found');
  return toCard(rows[0]);
}

// F08, F38: a product's reviews, newest first, with the reviewer's first name only.
export async function productReviews(productId, { page, page_size }) {
  await productDetail(productId); // 404 for unknown or inactive products
  const [rows] = await pool.query(
    `SELECT rv.review_id, rv.rating, rv.comment, rv.created_at,
            SUBSTRING_INDEX(u.full_name, ' ', 1) AS reviewer_first_name
     FROM reviews rv JOIN users u ON u.user_id = rv.user_id
     WHERE rv.product_id = ?
     ORDER BY rv.created_at DESC, rv.review_id DESC LIMIT ? OFFSET ?`,
    [productId, page_size, offsetOf({ page, page_size })]
  );
  const [[{ total }]] = await pool.query(
    'SELECT COUNT(*) AS total FROM reviews WHERE product_id = ?',
    [productId]
  );
  return pageOf(rows, total, { page, page_size });
}

// Landing page: the shop-wide average over every review, and the newest good reviews that have
// a comment (4 or 5 stars), each with its fruit. Reviewers are shown by first name only, like F38.
export async function latestReviews() {
  const [[summary]] = await pool.query(
    'SELECT ROUND(AVG(rating), 1) AS average, COUNT(*) AS total FROM reviews'
  );
  const [rows] = await pool.query(
    `SELECT rv.review_id, rv.rating, rv.comment, rv.created_at,
            SUBSTRING_INDEX(u.full_name, ' ', 1) AS reviewer_first_name,
            p.product_id, p.product_name, p.image_url
     FROM reviews rv
     JOIN users u ON u.user_id = rv.user_id
     JOIN products p ON p.product_id = rv.product_id
     WHERE p.is_active = TRUE AND rv.rating >= 4 AND TRIM(COALESCE(rv.comment, '')) <> ''
     ORDER BY rv.created_at DESC, rv.review_id DESC
     LIMIT 4`
  );
  return {
    average: summary.average === null ? null : Number(summary.average),
    total: Number(summary.total),
    reviews: rows,
  };
}

// Checkout and address forms: only hostels that accept deliveries.
export async function activeHostels() {
  const [rows] = await pool.query(
    'SELECT hostel_id, hostel_name, gender_type FROM hostels WHERE is_active = TRUE ORDER BY gender_type, hostel_name'
  );
  return rows;
}

// Landing page text and the "store open" switch (spec 9.7). Only these keys are public.
const PUBLIC_SETTINGS = [
  'hero_title',
  'hero_subtitle',
  'banner_text',
  'support_whatsapp',
  'store_open',
];

export async function publicSettings() {
  const [rows] = await pool.query(
    'SELECT setting_key, setting_value FROM site_settings WHERE setting_key IN (?)',
    [PUBLIC_SETTINGS]
  );
  const settings = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  return { ...settings, store_open: settings.store_open === 'true' };
}
