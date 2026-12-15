// /api/rider (spec 10.8). Mounted behind requireRole('RIDER').
import { Router } from 'express';
import {
  dateRangeQuerySchema,
  deliveryCodeSchema,
  failDeliverySchema,
  idParamSchema,
  riderAvailabilitySchema,
  riderDeliveriesQuerySchema,
} from '@fruita/shared';
import { validate } from '../../middleware/validate.js';
import { asyncRoute } from '../../utils/asyncRoute.js';
import { riderCash } from '../admin/cash/service.js';
import * as service from './service.js';

export const riderRoutes = Router();
const byId = { params: idParamSchema };
const me = (req) => req.user.user_id;

riderRoutes.get(
  '/available',
  asyncRoute(async (req, res) => res.json(await service.availableOrders()))
);
riderRoutes.post(
  '/orders/:id/claim',
  validate(byId),
  asyncRoute(async (req, res) =>
    res.status(201).json(await service.claimOrder(me(req), req.params.id))
  )
);
riderRoutes.get(
  '/deliveries',
  validate({ query: riderDeliveriesQuerySchema }),
  asyncRoute(async (req, res) => res.json(await service.listDeliveries(me(req), req.query.status)))
);
riderRoutes.post(
  '/deliveries/:id/pickup',
  validate(byId),
  asyncRoute(async (req, res) => res.json(await service.pickUp(me(req), req.params.id)))
);
riderRoutes.post(
  '/deliveries/:id/complete',
  validate({ ...byId, body: deliveryCodeSchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.complete(me(req), req.params.id, req.body.code))
  )
);
riderRoutes.post(
  '/deliveries/:id/fail',
  validate({ ...byId, body: failDeliverySchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.fail(me(req), req.params.id, req.body.reason))
  )
);
riderRoutes.get(
  '/me',
  asyncRoute(async (req, res) => res.json(await service.getMe(me(req))))
);
riderRoutes.patch(
  '/me',
  validate({ body: riderAvailabilitySchema }),
  asyncRoute(async (req, res) => {
    await service.setAvailability(me(req), req.body.is_available);
    res.status(204).end();
  })
);
riderRoutes.get(
  '/me/stats',
  validate({ query: dateRangeQuerySchema }),
  asyncRoute(async (req, res) => res.json(await service.getStats(me(req), req.query)))
);
riderRoutes.get(
  '/me/cash',
  asyncRoute(async (req, res) => res.json(await riderCash(me(req))))
);
