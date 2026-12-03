// /api/admin/slots (spec 10.9). Mounted behind requireRole('ADMIN').
import { Router } from 'express';
import {
  copyWeekSchema,
  dateRangeQuerySchema,
  idParamSchema,
  slotCreateSchema,
  slotUpdateSchema,
} from '@fruita/shared';
import { validate } from '../../../middleware/validate.js';
import { asyncRoute } from '../../../utils/asyncRoute.js';
import * as service from './service.js';

export const adminSlotRoutes = Router();

adminSlotRoutes.get(
  '/',
  validate({ query: dateRangeQuerySchema }),
  asyncRoute(async (req, res) => res.json(await service.listSlots(req.query)))
);
adminSlotRoutes.post(
  '/',
  validate({ body: slotCreateSchema }),
  asyncRoute(async (req, res) => res.status(201).json(await service.createSlot(req.body)))
);
adminSlotRoutes.post(
  '/copy-week',
  validate({ body: copyWeekSchema }),
  asyncRoute(async (req, res) => res.json(await service.copyWeek(req.body)))
);
adminSlotRoutes.patch(
  '/:id',
  validate({ params: idParamSchema, body: slotUpdateSchema }),
  asyncRoute(async (req, res) => res.json(await service.updateSlot(req.params.id, req.body)))
);
adminSlotRoutes.delete(
  '/:id',
  validate({ params: idParamSchema }),
  asyncRoute(async (req, res) => {
    await service.deleteSlot(req.params.id);
    res.status(204).end();
  })
);
