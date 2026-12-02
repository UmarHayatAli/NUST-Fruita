// Central error handling (spec 10.1 step 6, 10.2). Every error leaves the API in the same shape:
//   { "error": { "code": "ERR_STOCK", "message": "Only 2 kg of Mango left", "details": {...} } }
import { config } from '../config.js';
import { AppError } from '../utils/appError.js';
import { fromDbError } from '../utils/dbErrors.js';

// Unknown /api routes return the standard error shape instead of HTML.
export function notFound(req, res) {
  res.status(404).json({ error: { code: 'ERR_NOT_FOUND', message: 'Route not found' } });
}

// Express treats a middleware as an error handler only when it takes 4 arguments.
export function errorHandler(err, req, res, _next) {
  // Malformed JSON in the request body.
  if (err.type === 'entity.parse.failed') {
    err = new AppError(400, 'ERR_BAD_JSON', 'The request body is not valid JSON');
  }
  // Other bad requests Express itself refuses: too large, badly encoded address, ...
  if (err.expose && err.status >= 400 && err.status < 500) {
    err =
      err.status === 413
        ? new AppError(413, 'ERR_TOO_LARGE', 'The request is too large')
        : new AppError(err.status, 'ERR_BAD_REQUEST', 'The request is not valid');
  } else if (err instanceof URIError) {
    err = new AppError(400, 'ERR_BAD_REQUEST', 'The address is not valid');
  }
  const known = err instanceof AppError ? err : fromDbError(err);
  if (known) {
    return res.status(known.status).json({
      error: {
        code: known.code,
        message: known.message,
        ...(known.details && { details: known.details }),
      },
    });
  }

  // Anything else is a bug: log it with the request id, and never send stack traces or SQL
  // text to the browser in production (spec 11).
  console.error(`[${req.id}]`, err);
  return res.status(500).json({
    error: {
      code: 'ERR_INTERNAL',
      message: config.isProduction ? 'Something went wrong' : err.message,
      details: { request_id: req.id },
    },
  });
}
