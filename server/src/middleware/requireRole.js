// Role guard (spec 2.3, BR10). Hiding links in the web app is only cosmetic; this check on the
// server is the real protection. Guests get 401 (log in first), wrong roles get 403.
import { AppError } from '../utils/appError.js';

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(new AppError(401, 'ERR_UNAUTHENTICATED', 'Please log in'));
    if (!roles.includes(req.user.role)) {
      return next(new AppError(403, 'ERR_FORBIDDEN', 'You do not have access to this'));
    }
    return next();
  };
}
