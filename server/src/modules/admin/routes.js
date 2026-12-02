// /api/admin (spec 10.9). app.js mounts this behind requireRole('ADMIN'), so every route here
// is admin-only. The last Phase 6 step adds settings and the dashboard.
import { Router } from 'express';
import { asyncRoute } from '../../utils/asyncRoute.js';
import { getAlerts } from './alerts/service.js';
import { adminCategoryRoutes } from './categories/routes.js';
import { adminHostelRoutes } from './hostels/routes.js';
import { adminOrderRoutes } from './orders/routes.js';
import { adminProductRoutes } from './products/routes.js';
import { adminRiderRoutes } from './riders/routes.js';
import { adminSlotRoutes } from './slots/routes.js';
import { adminStatsRoutes } from './stats/routes.js';
import { adminUserRoutes } from './users/routes.js';

export const adminRoutes = Router();

adminRoutes.use('/products', adminProductRoutes);
adminRoutes.use('/categories', adminCategoryRoutes);
adminRoutes.use('/orders', adminOrderRoutes);
adminRoutes.use('/riders', adminRiderRoutes);
adminRoutes.use('/users', adminUserRoutes);
adminRoutes.use('/hostels', adminHostelRoutes);
adminRoutes.use('/slots', adminSlotRoutes);
adminRoutes.use('/stats', adminStatsRoutes);
adminRoutes.get(
  '/alerts',
  asyncRoute(async (req, res) => res.json(await getAlerts()))
);
