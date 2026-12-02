// /api/admin/riders (spec 10.9). Mounted behind requireRole('ADMIN').
import { Router } from 'express';
import {
  idParamSchema,
  riderCreateSchema,
  riderStatusSchema,
  riderUpdateSchema,
} from '@fruita/shared';
import { validate } from '../../../middleware/validate.js';
import { asyncRoute } from '../../../utils/asyncRoute.js';
import * as service from './service.js';

export const adminRiderRoutes = Router();
const byId = { params: idParamSchema };

adminRiderRoutes.get(
  '/',
  asyncRoute(async (req, res) => res.json(await service.listRiders()))
);
adminRiderRoutes.post(
  '/',
  validate({ body: riderCreateSchema }),
  asyncRoute(async (req, res) => res.status(201).json(await service.createRider(req.body)))
);
adminRiderRoutes.patch(
  '/:id',
  validate({ ...byId, body: riderUpdateSchema }),
  asyncRoute(async (req, res) => res.json(await service.updateRider(req.params.id, req.body)))
);
adminRiderRoutes.post(
  '/:id/status',
  validate({ ...byId, body: riderStatusSchema }),
  asyncRoute(async (req, res) => res.json(await service.setRiderStatus(req.params.id, req.body)))
);
