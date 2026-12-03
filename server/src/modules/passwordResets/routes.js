// Password reset requests (D81).
//   /api/auth/reset-requests   (public)  POST /            ask for a reset
//                                         POST /status      the asking browser checks the answer
//   /api/admin/reset-requests  (admin)   GET /, POST /:id/approve, POST /:id/reject
import { Router } from 'express';
import { idParamSchema, resetRequestSchema, resetTokenSchema } from '@fruita/shared';
import { resetLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { asyncRoute } from '../../utils/asyncRoute.js';
import * as service from './service.js';

export const publicResetRoutes = Router();

publicResetRoutes.post(
  '/',
  resetLimiter,
  validate({ body: resetRequestSchema }),
  asyncRoute(async (req, res) => res.status(202).json(await service.requestReset(req.body)))
);
// POST, not GET: the token stays out of addresses and logs. The answer may hold a password,
// so the browser must not keep it in its cache.
publicResetRoutes.post(
  '/status',
  validate({ body: resetTokenSchema }),
  asyncRoute(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json(await service.getStatus(req.body.token));
  })
);

export const adminResetRoutes = Router();

adminResetRoutes.get(
  '/',
  asyncRoute(async (req, res) => res.json(await service.listRequests()))
);
adminResetRoutes.post(
  '/:id/approve',
  validate({ params: idParamSchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.approveRequest(req.params.id, req.user.user_id))
  )
);
adminResetRoutes.post(
  '/:id/reject',
  validate({ params: idParamSchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.rejectRequest(req.params.id, req.user.user_id))
  )
);
