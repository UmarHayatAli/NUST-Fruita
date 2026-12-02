// /api/orders (spec 10.7). Mounted behind requireRole('CUSTOMER').
// Delivery slots, placing an order, the customer's orders, one order, and cancel.
import { Router } from 'express';
import { checkoutSchema, idParamSchema, pageQuerySchema, reviewSchema } from '@fruita/shared';
import { idempotent } from '../../middleware/idempotency.js';
import { actionLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { asyncRoute } from '../../utils/asyncRoute.js';
import * as service from './service.js';

export const orderRoutes = Router();

// F17: the slots the customer can choose from.
orderRoutes.get(
  '/slots',
  asyncRoute(async (req, res) => res.json(await service.availableSlots()))
);

// F21: place the order (30 orders or reviews per hour per customer, spec 11).
orderRoutes.post(
  '/',
  actionLimiter,
  validate({ body: checkoutSchema }),
  idempotent(async (req) => ({
    status: 201,
    body: await service.placeOrder(req.user.user_id, req.body),
  }))
);

// F23: the customer's orders, newest first.
orderRoutes.get(
  '/',
  validate({ query: pageQuerySchema }),
  asyncRoute(async (req, res) => res.json(await service.listOrders(req.user.user_id, req.query)))
);

// F23, F24: one order with items, address, slot, payment, timeline and (while out for
// delivery) the code.
orderRoutes.get(
  '/:id',
  validate({ params: idParamSchema }),
  asyncRoute(async (req, res) => res.json(await service.getOrder(req.user.user_id, req.params.id)))
);

// F25: cancel while PLACED or CONFIRMED.
orderRoutes.post(
  '/:id/cancel',
  validate({ params: idParamSchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.cancelOrder(req.user.user_id, req.params.id))
  )
);

// F37: review one delivered order line (the trigger enforces BR9).
orderRoutes.post(
  '/items/:id/review',
  actionLimiter,
  validate({ params: idParamSchema, body: reviewSchema }),
  asyncRoute(async (req, res) =>
    res.status(201).json(await service.reviewItem(req.user.user_id, req.params.id, req.body))
  )
);
