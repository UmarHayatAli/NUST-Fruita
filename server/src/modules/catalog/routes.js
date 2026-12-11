// /api/catalog routes (spec 10.4): public, no login needed.
import { Router } from 'express';
import { catalogQuerySchema, idParamSchema, pageQuerySchema } from '@fruita/shared';
import { validate } from '../../middleware/validate.js';
import { asyncRoute } from '../../utils/asyncRoute.js';
import * as controller from './controller.js';

export const catalogRoutes = Router();

catalogRoutes.get('/categories', asyncRoute(controller.categories));
catalogRoutes.get(
  '/products',
  validate({ query: catalogQuerySchema }),
  asyncRoute(controller.products)
);
catalogRoutes.get(
  '/products/:id',
  validate({ params: idParamSchema }),
  asyncRoute(controller.product)
);
catalogRoutes.get(
  '/products/:id/reviews',
  validate({ params: idParamSchema, query: pageQuerySchema }),
  asyncRoute(controller.reviews)
);
catalogRoutes.get('/featured', asyncRoute(controller.featured));
catalogRoutes.get('/reviews/latest', asyncRoute(controller.latestReviews));
catalogRoutes.get('/hostels', asyncRoute(controller.hostels));
catalogRoutes.get('/settings/public', asyncRoute(controller.settings));
