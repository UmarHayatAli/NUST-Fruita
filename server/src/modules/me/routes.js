// /api/me (spec 10.5): the logged-in customer's own profile, saved addresses,
// wishlist and notifications. Mounted behind requireRole('CUSTOMER').
import { Router } from 'express';
import {
  addressCreateSchema,
  addressUpdateSchema,
  idParamSchema,
  notificationsSeenSchema,
  profileSchema,
} from '@fruita/shared';
import { validate } from '../../middleware/validate.js';
import { asyncRoute } from '../../utils/asyncRoute.js';
import * as addresses from '../addresses/controller.js';
import { updateProfile } from '../auth/service.js';
import * as notifications from '../notifications/service.js';
import * as wishlist from '../wishlist/service.js';

export const meRoutes = Router();
const byId = { params: idParamSchema };

// F03: edit name and phone.
meRoutes.patch(
  '/profile',
  validate({ body: profileSchema }),
  asyncRoute(async (req, res) =>
    res.json({ user: await updateProfile(req.user.user_id, req.body) })
  )
);

// F05: saved addresses.
meRoutes.get('/addresses', asyncRoute(addresses.list));
meRoutes.post('/addresses', validate({ body: addressCreateSchema }), asyncRoute(addresses.create));
meRoutes.patch(
  '/addresses/:id',
  validate({ ...byId, body: addressUpdateSchema }),
  asyncRoute(addresses.update)
);
meRoutes.post('/addresses/:id/default', validate(byId), asyncRoute(addresses.makeDefault));
meRoutes.delete('/addresses/:id', validate(byId), asyncRoute(addresses.remove));

// F12: the wishlist. Adding and removing are idempotent.
meRoutes.get(
  '/wishlist',
  asyncRoute(async (req, res) => res.json(await wishlist.listWishlist(req.user.user_id)))
);
meRoutes.put(
  '/wishlist/:id',
  validate(byId),
  asyncRoute(async (req, res) => {
    await wishlist.addToWishlist(req.user.user_id, req.params.id);
    res.status(204).end();
  })
);
meRoutes.delete(
  '/wishlist/:id',
  validate(byId),
  asyncRoute(async (req, res) => {
    await wishlist.removeFromWishlist(req.user.user_id, req.params.id);
    res.status(204).end();
  })
);

// D83: the bell in the shop header (an order was moved to another delivery slot).
meRoutes.get(
  '/notifications',
  asyncRoute(async (req, res) => res.json(await notifications.listNotifications(req.user.user_id)))
);
meRoutes.post(
  '/notifications/seen',
  validate({ body: notificationsSeenSchema }),
  asyncRoute(async (req, res) => {
    await notifications.markSeen(req.user.user_id, req.body.up_to);
    res.status(204).end();
  })
);
