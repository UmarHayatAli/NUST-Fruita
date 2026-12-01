// /api/admin/riders (spec 10.9). Mounted behind requireRole('ADMIN').
import { Router } from 'express';
import { idParamSchema, riderStatusSchema } from '@fruita/shared';
import { validate } from '../../../middleware/validate.js';
import { asyncRoute } from '../../../utils/asyncRoute.js';
import * as service from './service.js';

export const adminRiderRoutes = Router();

adminRiderRoutes.get(
  '/',
  asyncRoute(async (req, res) => res.json(await service.listRiders()))
);
adminRiderRoutes.post(
  '/:id/status',
  validate({ params: idParamSchema, body: riderStatusSchema }),
  asyncRoute(async (req, res) => res.json(await service.setRiderStatus(req.params.id, req.body)))
);
