// Rate limits (spec 11): slow down password guessing and spam.
//   login:    10 attempts per 15 minutes per IP address
//   register:  5 accounts per hour per IP address
//   reset:     5 password reset requests per hour per IP address (D81)
//   actions:  30 orders or reviews per hour per user (used from Phase 4)
// Over the limit: 429 with a Retry-After header saying how many seconds to wait.
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';

function limiter({ windowMinutes, limit, keyGenerator, message }) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    keyGenerator,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res, next, options) => {
      res.set('Retry-After', String(Math.ceil(options.windowMs / 1000)));
      res.status(429).json({ error: { code: 'ERR_RATE_LIMITED', message } });
    },
  });
}

export const loginLimiter = limiter({
  windowMinutes: 15,
  limit: config.rateLimit.loginPer15Min,
  message: 'Too many login attempts. Please wait 15 minutes and try again.',
});

export const registerLimiter = limiter({
  windowMinutes: 60,
  limit: config.rateLimit.registerPerHour,
  message: 'Too many accounts created from this network. Please try again later.',
});

export const resetLimiter = limiter({
  windowMinutes: 60,
  limit: config.rateLimit.resetPerHour,
  message: 'Too many reset requests from this network. Please try again later.',
});

export const actionLimiter = limiter({
  windowMinutes: 60,
  limit: config.rateLimit.actionsPerHour,
  keyGenerator: (req) => `user-${req.user?.user_id}`,
  message: 'Too many requests. Please try again later.',
});
