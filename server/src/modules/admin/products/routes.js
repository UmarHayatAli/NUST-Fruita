// /api/admin/products (spec 10.9, F41). Mounted behind requireRole('ADMIN').
import { Router } from 'express';
import {
  activeSchema,
  adminProductQuerySchema,
  idParamSchema,
  productCreateSchema,
  productUpdateSchema,
  stockUpdateSchema,
} from '@fruita/shared';
import { uploadImage } from '../../../middleware/upload.js';
import { validate } from '../../../middleware/validate.js';
import { asyncRoute } from '../../../utils/asyncRoute.js';
import * as controller from './controller.js';

export const adminProductRoutes = Router();
const byId = { params: idParamSchema };

adminProductRoutes.get(
  '/',
  validate({ query: adminProductQuerySchema }),
  asyncRoute(controller.list)
);
adminProductRoutes.post(
  '/',
  validate({ body: productCreateSchema }),
  asyncRoute(controller.create)
);
adminProductRoutes.get('/:id', validate(byId), asyncRoute(controller.get));
adminProductRoutes.patch(
  '/:id',
  validate({ ...byId, body: productUpdateSchema }),
  asyncRoute(controller.update)
);
adminProductRoutes.patch(
  '/:id/stock',
  validate({ ...byId, body: stockUpdateSchema }),
  asyncRoute(controller.stock)
);
adminProductRoutes.patch(
  '/:id/active',
  validate({ ...byId, body: activeSchema }),
  asyncRoute(controller.active)
);
// The id is checked before the upload is read, so a bad id never receives a file.
adminProductRoutes.post('/:id/image', validate(byId), uploadImage, asyncRoute(controller.image));
