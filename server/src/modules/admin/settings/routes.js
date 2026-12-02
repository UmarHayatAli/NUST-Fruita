// /api/admin/settings and /api/admin/featured (F53, spec 10.9). Mounted behind
// requireRole('ADMIN'). Each setting has its own rule (shared/src/settings.js).
import { Router } from 'express';
import { featuredSchema, SETTING_SCHEMAS } from '@fruita/shared';
import { pool } from '../../../db.js';
import { validate } from '../../../middleware/validate.js';
import { AppError } from '../../../utils/appError.js';
import { asyncRoute } from '../../../utils/asyncRoute.js';
import { inTransaction } from '../accountStatus.js';

export const adminSettingsRoutes = Router();

async function listSettings() {
  const [rows] = await pool.query(
    `SELECT s.setting_key, s.setting_value, s.updated_at, u.full_name AS updated_by_name
     FROM site_settings s LEFT JOIN users u ON u.user_id = s.updated_by
     WHERE s.setting_key IN (?) ORDER BY s.setting_key`,
    [Object.keys(SETTING_SCHEMAS)]
  );
  return rows;
}

adminSettingsRoutes.get(
  '/settings',
  asyncRoute(async (req, res) => res.json(await listSettings()))
);

adminSettingsRoutes.put(
  '/settings/:key',
  asyncRoute(async (req, res) => {
    const { key } = req.params;
    if (!Object.hasOwn(SETTING_SCHEMAS, key)) {
      throw new AppError(404, 'ERR_NOT_FOUND', 'Unknown setting');
    }
    const parsed = SETTING_SCHEMAS[key].safeParse(req.body?.value);
    if (!parsed.success) {
      throw new AppError(422, 'ERR_VALIDATION', parsed.error.issues[0].message, { field: key });
    }
    await pool.query(
      `INSERT INTO site_settings (setting_key, setting_value, updated_by) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = ?, updated_by = ?`,
      [key, parsed.data, req.user.user_id, parsed.data, req.user.user_id]
    );
    res.json((await listSettings()).find((s) => s.setting_key === key));
  })
);

// The whole list of featured fruits: exactly these products, no others.
adminSettingsRoutes.put(
  '/featured',
  validate({ body: featuredSchema }),
  asyncRoute(async (req, res) => {
    const ids = req.body.product_ids;
    await inTransaction(async (conn) => {
      if (ids.length > 0) {
        const [found] = await conn.query(
          'SELECT product_id FROM products WHERE product_id IN (?) FOR SHARE',
          [ids]
        );
        if (found.length !== ids.length) {
          throw new AppError(422, 'ERR_VALIDATION', 'One of these products does not exist', {
            field: 'product_ids',
          });
        }
        await conn.query('UPDATE products SET is_featured = TRUE WHERE product_id IN (?)', [ids]);
      }
      await conn.query(
        `UPDATE products SET is_featured = FALSE
         WHERE is_featured = TRUE ${ids.length > 0 ? 'AND product_id NOT IN (?)' : ''}`,
        ids.length > 0 ? [ids] : []
      );
    });
    res.json({ product_ids: ids });
  })
);
