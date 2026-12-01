// /api/admin (spec 10.9). app.js mounts this behind requireRole('ADMIN'), so every route here
// is admin-only. Phase 6 adds hostels, users, settings, statistics, the dashboard, and the
// rest of riders and slots.
import { Router } from 'express';
import { dateRangeQuerySchema } from '@fruita/shared';
import { validate } from '../../middleware/validate.js';
import { asyncRoute } from '../../utils/asyncRoute.js';
import { getAlerts } from './alerts/service.js';
import { adminCategoryRoutes } from './categories/routes.js';
import { adminOrderRoutes } from './orders/routes.js';
import { adminProductRoutes } from './products/routes.js';
import { adminRiderRoutes } from './riders/routes.js';
import { listSlots } from './slots/service.js';

export const adminRoutes = Router();

adminRoutes.use('/products', adminProductRoutes);
adminRoutes.use('/categories', adminCategoryRoutes);
adminRoutes.use('/orders', adminOrderRoutes);
adminRoutes.use('/riders', adminRiderRoutes);
adminRoutes.get(
  '/slots',
  validate({ query: dateRangeQuerySchema }),
  asyncRoute(async (req, res) => res.json(await listSlots(req.query)))
);
adminRoutes.get(
  '/alerts',
  asyncRoute(async (req, res) => res.json(await getAlerts()))
);
