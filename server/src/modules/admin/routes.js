// /api/admin (spec 10.9). app.js mounts this behind requireRole('ADMIN'), so every route here
// is admin-only. Later phases add orders (P5), hostels, slots, riders, users, settings and
// statistics (P6).
import { Router } from 'express';
import { adminCategoryRoutes } from './categories/routes.js';
import { adminProductRoutes } from './products/routes.js';

export const adminRoutes = Router();

adminRoutes.use('/products', adminProductRoutes);
adminRoutes.use('/categories', adminCategoryRoutes);
