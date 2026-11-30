// Express 4 does not catch errors thrown inside async functions. Wrapping a controller with
// asyncRoute() passes any error to next(), so it reaches the central error handler.
export const asyncRoute = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);
