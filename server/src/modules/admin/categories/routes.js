// /api/admin/categories (spec 10.9, F41). Mounted behind requireRole('ADMIN').
import { Router } from 'express';
import { categoryCreateSchema, categoryUpdateSchema, idParamSchema } from '@fruita/shared';
import { validate } from '../../../middleware/validate.js';
import { asyncRoute } from '../../../utils/asyncRoute.js';
import * as controller from './controller.js';

export const adminCategoryRoutes = Router();
const byId = { params: idParamSchema };

adminCategoryRoutes.get('/', asyncRoute(controller.list));
adminCategoryRoutes.post(
  '/',
  validate({ body: categoryCreateSchema }),
  asyncRoute(controller.create)
);
adminCategoryRoutes.patch(
  '/:id',
  validate({ ...byId, body: categoryUpdateSchema }),
  asyncRoute(controller.update)
);
adminCategoryRoutes.delete('/:id', validate(byId), asyncRoute(controller.remove));
