// Sessions (spec 2.2, section 11). The browser holds a signed JWT in the httpOnly cookie
// "fruita_session". The token contains only the user id; everything else (role, status,
// must_change_password) is read from the database on EVERY request, so blocking a user or
// changing a role takes effect immediately (BR10, BR17).
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { pool } from '../db.js';
import { AppError } from '../utils/appError.js';

export const SESSION_COOKIE = 'fruita_session';
const SESSION_DAYS = 7;

const cookieOptions = () => ({
  httpOnly: true, // JavaScript in the page cannot read it (protects against stolen tokens)
  sameSite: 'lax', // not sent with cross-site form posts (CSRF protection, spec 11)
  secure: config.cookieSecure, // HTTPS only in production
  path: '/',
});

export function setSessionCookie(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, config.jwtSecret, {
    expiresIn: `${SESSION_DAYS}d`,
  });
  res.cookie(SESSION_COOKIE, token, {
    ...cookieOptions(),
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, cookieOptions());
}

// Runs on every /api request. With a valid cookie it attaches req.user; without one the
// request continues as a guest (req.user = null). Route guards below decide who may continue.
export async function loadUser(req, res, next) {
  req.user = null;
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return next();

  let userId;
  try {
    userId = Number(jwt.verify(token, config.jwtSecret).sub);
  } catch {
    // Expired or tampered token: forget it and carry on as a guest.
    clearSessionCookie(res);
    return next();
  }

  try {
    const [rows] = await pool.query(
      `SELECT user_id, full_name, email, phone, role, user_type, status, must_change_password
       FROM users WHERE user_id = ?`,
      [userId]
    );
    const user = rows[0];
    // A deleted or blocked account is logged out at once (spec 2.2 step 6, test T05).
    if (!user || user.status === 'BLOCKED') {
      clearSessionCookie(res);
      return next(
        new AppError(401, 'ERR_UNAUTHENTICATED', 'Your session has ended. Please log in again.')
      );
    }
    req.user = { ...user, must_change_password: Boolean(user.must_change_password) };
    return next();
  } catch (err) {
    return next(err);
  }
}

// The route needs a logged-in user.
export function requireAuth(req, res, next) {
  if (!req.user) return next(new AppError(401, 'ERR_UNAUTHENTICATED', 'Please log in'));
  return next();
}

// After an admin password reset, the user must choose a new password before anything else
// (F04, test T06). Only the /api/auth routes (me, change-password, logout) stay open.
export function mustChangePasswordGuard(req, res, next) {
  if (req.user?.must_change_password && !req.originalUrl.startsWith('/api/auth/')) {
    return next(
      new AppError(403, 'ERR_PASSWORD_CHANGE_REQUIRED', 'Please set a new password first')
    );
  }
  return next();
}
