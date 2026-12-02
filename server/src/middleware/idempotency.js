// Idempotency for placing an order (spec 10.7). The web app sends an Idempotency-Key header
// (a UUID made once per checkout). If the same customer sends the same key again within
// 10 minutes (a double click, or a retry after a lost reply), the first successful reply is
// returned again and no second order is created.
//   - Keys are kept in memory per customer (spec: "in memory"); a server restart forgets them.
//   - A request that arrives while the first one is still running waits for its result.
//   - Failed attempts are not remembered: nothing was saved, so trying again is safe.
import { AppError } from '../utils/appError.js';

const TTL_MS = 10 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const entries = new Map(); // "userId:key" -> { expires, promise }

function forgetExpired(now) {
  for (const [id, entry] of entries) if (entry.expires <= now) entries.delete(id);
}

// handler(req) returns { status, body }. Wraps it so that repeats get the same answer.
export function idempotent(handler) {
  return async (req, res, next) => {
    const key = req.get('Idempotency-Key');
    try {
      if (!key) {
        const { status, body } = await handler(req);
        return res.status(status).json(body);
      }
      if (!UUID.test(key)) {
        throw new AppError(422, 'ERR_VALIDATION', 'Idempotency-Key must be a UUID', {
          field: 'Idempotency-Key',
        });
      }
      const now = Date.now();
      forgetExpired(now);
      const id = `${req.user.user_id}:${key.toLowerCase()}`;
      let entry = entries.get(id);
      const repeat = Boolean(entry);
      if (!entry) {
        entry = { expires: now + TTL_MS, promise: handler(req) };
        entries.set(id, entry);
        // A failure is not kept: the next try with this key runs again.
        entry.promise.catch(() => entries.delete(id));
      }
      const { status, body } = await entry.promise;
      if (repeat) res.set('Idempotent-Replay', 'true');
      return res.status(status).json(body);
    } catch (err) {
      return next(err);
    }
  };
}

// For tests: start with no remembered keys.
export function clearIdempotencyKeys() {
  entries.clear();
}
