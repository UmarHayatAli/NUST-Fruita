// /api/auth routes (spec 10.3).
import { Router } from 'express';
import { changePasswordSchema, loginSchema, registerSchema } from '@fruita/shared';
import { requireAuth } from '../../middleware/auth.js';
import { loginLimiter, registerLimiter } from '../../middleware/rateLimit.js';
import { validate } from '../../middleware/validate.js';
import { asyncRoute } from '../../utils/asyncRoute.js';
import { publicResetRoutes } from '../passwordResets/routes.js';
import * as controller from './controller.js';

export const authRoutes = Router();

authRoutes.post(
  '/register',
  registerLimiter,
  validate({ body: registerSchema }),
  asyncRoute(controller.register)
);
authRoutes.post(
  '/login',
  loginLimiter,
  validate({ body: loginSchema }),
  asyncRoute(controller.login)
);
authRoutes.post('/logout', controller.logout);
authRoutes.get('/me', requireAuth, asyncRoute(controller.me));
authRoutes.post(
  '/change-password',
  requireAuth,
  validate({ body: changePasswordSchema }),
  asyncRoute(controller.changePassword)
);
// Forgotten password: the customer asks the shop for a reset (D81).
authRoutes.use('/reset-requests', publicResetRoutes);
