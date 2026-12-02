// CSRF protection (spec 11). Besides SameSite=Lax cookies, every request that changes data
// must carry the header "X-Requested-With: fruita". The web app's API client always adds it;
// a form on another website cannot add custom headers, so a forged request is refused.
import { AppError } from '../utils/appError.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function requireCsrfHeader(req, res, next) {
  if (SAFE_METHODS.has(req.method) || req.get('X-Requested-With') === 'fruita') return next();
  return next(new AppError(403, 'ERR_CSRF', 'Missing X-Requested-With header'));
}
