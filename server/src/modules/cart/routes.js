// /api/cart (spec 10.6). Mounted behind requireRole('CUSTOMER'); admins and riders have no
// cart. Every change answers with the whole cart, so the page can redraw from one reply.
import { Router } from 'express';
import { cartAddSchema, cartUpdateSchema, idParamSchema } from '@fruita/shared';
import { validate } from '../../middleware/validate.js';
import { asyncRoute } from '../../utils/asyncRoute.js';
import * as service from './service.js';

export const cartRoutes = Router();
const byId = { params: idParamSchema };
const me = (req) => req.user.user_id;

cartRoutes.get(
  '/',
  asyncRoute(async (req, res) => res.json(await service.getCart(me(req))))
);
cartRoutes.post(
  '/items',
  validate({ body: cartAddSchema }),
  asyncRoute(async (req, res) => res.json(await service.addItem(me(req), req.body)))
);
cartRoutes.patch(
  '/items/:id',
  validate({ ...byId, body: cartUpdateSchema }),
  asyncRoute(async (req, res) =>
    res.json(await service.updateItem(me(req), req.params.id, req.body))
  )
);
cartRoutes.delete(
  '/items/:id',
  validate(byId),
  asyncRoute(async (req, res) => res.json(await service.removeItem(me(req), req.params.id)))
);
cartRoutes.delete(
  '/',
  asyncRoute(async (req, res) => {
    await service.clearCart(me(req));
    res.status(204).end();
  })
);
