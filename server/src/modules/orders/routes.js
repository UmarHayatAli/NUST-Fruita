// /api/orders (spec 10.7). Mounted behind requireRole('CUSTOMER').
// Phase 4 step 3: delivery slots and placing an order. The order list, order page and cancel
// are added in step 4.
import { Router } from 'express';
import { checkoutSchema } from '@fruita/shared';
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
