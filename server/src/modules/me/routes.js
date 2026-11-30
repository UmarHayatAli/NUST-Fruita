// /api/me (spec 10.5): the logged-in customer's own profile and saved addresses (the
// wishlist is added in Phase 7). Mounted behind requireRole('CUSTOMER').
import { Router } from 'express';
import {
  addressCreateSchema,
  addressUpdateSchema,
  idParamSchema,
  profileSchema,
} from '@fruita/shared';
import { validate } from '../../middleware/validate.js';
import { asyncRoute } from '../../utils/asyncRoute.js';
import * as addresses from '../addresses/controller.js';
import { updateProfile } from '../auth/service.js';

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
