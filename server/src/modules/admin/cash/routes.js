// /api/admin/cash (D84). Mounted behind requireRole('ADMIN').
import { Router } from 'express';
import { cashReceiveSchema, idParamSchema } from '@fruita/shared';
import { validate } from '../../../middleware/validate.js';
import { asyncRoute } from '../../../utils/asyncRoute.js';
import * as service from './service.js';

export const adminCashRoutes = Router();
const byId = { params: idParamSchema };

adminCashRoutes.get(
  '/',
  asyncRoute(async (req, res) => res.json(await service.cashOverview()))
);
adminCashRoutes.get(
  '/riders/:id',
  validate(byId),
  asyncRoute(async (req, res) => res.json(await service.riderCashDetail(req.params.id)))
);
adminCashRoutes.post(
  '/riders/:id/receive',
  validate({ ...byId, body: cashReceiveSchema }),
  asyncRoute(async (req, res) =>
    res
      .status(201)
      .json(await service.receiveCash(req.params.id, req.body.expected_amount, req.user.user_id))
  )
);
