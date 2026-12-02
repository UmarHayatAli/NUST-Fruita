// GET /api/events: a stream that tells an open page "something changed" (see hub.js).
import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { AppError } from '../../utils/appError.js';
import { addStream, countStreams, MAX_STREAMS_PER_USER, removeStream } from './hub.js';

export const eventRoutes = Router();

eventRoutes.get('/', requireAuth, (req, res, next) => {
  const { user_id: userId, role } = req.user;
  if (countStreams(userId) >= MAX_STREAMS_PER_USER) {
    return next(new AppError(429, 'ERR_RATE_LIMITED', 'Too many open pages'));
  }
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write(': connected\n\n');
  const stream = { res, userId, role };
  addStream(stream);
  res.on('close', () => removeStream(stream));
  return undefined;
});
