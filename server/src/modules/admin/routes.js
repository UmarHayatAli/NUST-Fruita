// /api/admin (spec 10.9). app.js mounts this behind requireRole('ADMIN'), so every route here
// is admin-only.
import { Router } from 'express';
import { asyncRoute } from '../../utils/asyncRoute.js';
import { getAlerts } from './alerts/service.js';
import { adminCashRoutes } from './cash/routes.js';
import { adminCategoryRoutes } from './categories/routes.js';
import { getDashboard } from './dashboard/service.js';
import { adminHostelRoutes } from './hostels/routes.js';
import { adminOrderRoutes } from './orders/routes.js';
import { adminResetRoutes } from '../passwordResets/routes.js';
import { adminProductRoutes } from './products/routes.js';
import { adminRiderRoutes } from './riders/routes.js';
import { adminSettingsRoutes } from './settings/routes.js';
import { adminSlotRoutes } from './slots/routes.js';
import { adminStatsRoutes } from './stats/routes.js';
import { adminUserRoutes } from './users/routes.js';

export const adminRoutes = Router();

adminRoutes.use('/products', adminProductRoutes);
adminRoutes.use('/categories', adminCategoryRoutes);
adminRoutes.use('/orders', adminOrderRoutes);
adminRoutes.use('/riders', adminRiderRoutes);
adminRoutes.use('/users', adminUserRoutes);
adminRoutes.use('/reset-requests', adminResetRoutes);
adminRoutes.use('/hostels', adminHostelRoutes);
adminRoutes.use('/slots', adminSlotRoutes);
adminRoutes.use('/stats', adminStatsRoutes);
adminRoutes.use('/cash', adminCashRoutes);
adminRoutes.use(adminSettingsRoutes); // /settings and /featured
adminRoutes.get(
  '/dashboard',
  asyncRoute(async (req, res) => res.json(await getDashboard()))
);
adminRoutes.get(
  '/alerts',
  asyncRoute(async (req, res) => res.json(await getAlerts()))
);
