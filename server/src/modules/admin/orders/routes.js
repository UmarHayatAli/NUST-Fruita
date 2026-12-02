// /api/admin/orders (spec 10.9, F47). Mounted behind requireRole('ADMIN').
// Each action answers with the whole updated order, so the page redraws from one reply.
import { Router } from 'express';
import {
  adminCompleteSchema,
  adminOrderQuerySchema,
  adminOrderStatusSchema,
  assignRiderSchema,
  idParamSchema,
  rescheduleSchema,
} from '@fruita/shared';
import { validate } from '../../../middleware/validate.js';
import { asyncRoute } from '../../../utils/asyncRoute.js';
import * as service from './service.js';

export const adminOrderRoutes = Router();
const byId = { params: idParamSchema };
const admin = (req) => req.user.user_id;

adminOrderRoutes.get(
  '/',
  validate({ query: adminOrderQuerySchema }),
  asyncRoute(async (req, res) => res.json(await service.listOrders(req.query)))
);
adminOrderRoutes.get(
  '/:id',
  validate(byId),
  asyncRoute(async (req, res) => res.json(await service.getOrder(req.params.id)))
);
adminOrderRoutes.post(
  '/:id/status',
  validate({ ...byId, body: adminOrderStatusSchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.setStatus(req.params.id, req.body.status, admin(req)))
  )
);
adminOrderRoutes.post(
  '/:id/cancel',
  validate(byId),
  asyncRoute(async (req, res) => res.json(await service.cancel(req.params.id, admin(req))))
);
adminOrderRoutes.post(
  '/:id/assign',
  validate({ ...byId, body: assignRiderSchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.assign(req.params.id, req.body.rider_id, admin(req)))
  )
);
adminOrderRoutes.post(
  '/:id/reschedule',
  validate({ ...byId, body: rescheduleSchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.reschedule(req.params.id, req.body.slot_id, admin(req)))
  )
);
adminOrderRoutes.post(
  '/:id/complete',
  validate({ ...byId, body: adminCompleteSchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.complete(req.params.id, req.body.reason, admin(req)))
  )
);
