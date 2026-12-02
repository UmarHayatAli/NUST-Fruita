// /api/admin/users (spec 10.9). Mounted behind requireRole('ADMIN').
import { Router } from 'express';
import {
  adminUserQuerySchema,
  blockUserSchema,
  idParamSchema,
  resetPasswordSchema,
} from '@fruita/shared';
import { validate } from '../../../middleware/validate.js';
import { asyncRoute } from '../../../utils/asyncRoute.js';
import * as service from './service.js';

export const adminUserRoutes = Router();
const byId = { params: idParamSchema };

adminUserRoutes.get(
  '/',
  validate({ query: adminUserQuerySchema }),
  asyncRoute(async (req, res) => res.json(await service.listUsers(req.query)))
);
adminUserRoutes.get(
  '/:id',
  validate(byId),
  asyncRoute(async (req, res) => res.json(await service.getUser(req.params.id)))
);
adminUserRoutes.post(
  '/:id/block',
  validate({ ...byId, body: blockUserSchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.setStatus(req.params.id, { status: 'BLOCKED', ...req.body }))
  )
);
adminUserRoutes.post(
  '/:id/unblock',
  validate(byId),
  asyncRoute(async (req, res) =>
    res.json(await service.setStatus(req.params.id, { status: 'ACTIVE' }))
  )
);
adminUserRoutes.post(
  '/:id/reset-password',
  validate({ ...byId, body: resetPasswordSchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.resetPassword(req.params.id, req.body.temp_password))
  )
);
