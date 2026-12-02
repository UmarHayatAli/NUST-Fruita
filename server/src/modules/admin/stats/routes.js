// /api/admin/stats (spec 10.10). Mounted behind requireRole('ADMIN'). All accept from and to.
import { Router } from 'express';
import { dateRangeQuerySchema, idParamSchema, topProductsQuerySchema } from '@fruita/shared';
import { validate } from '../../../middleware/validate.js';
import { asyncRoute } from '../../../utils/asyncRoute.js';
import * as service from './service.js';

export const adminStatsRoutes = Router();

const get = (path, fn, query = dateRangeQuerySchema) =>
  adminStatsRoutes.get(
    path,
    validate({ query }),
    asyncRoute(async (req, res) => res.json(await fn(req.query)))
  );

get('/sales/daily', service.dailySales);
get('/sales/weekly', service.weeklySales);
get('/sales/monthly', service.monthlySales);
get('/top-products', service.topProducts, topProductsQuerySchema);
get('/orders-per-hostel', service.ordersPerHostel);
get('/riders', service.riderStats);
adminStatsRoutes.get(
  '/riders/:id/orders',
  validate({ params: idParamSchema, query: dateRangeQuerySchema }),
  asyncRoute(async (req, res) => res.json(await service.riderOrders(req.params.id, req.query)))
);
