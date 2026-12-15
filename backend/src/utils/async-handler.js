/**
 * Express 4 does not forward rejected promises to the error middleware.
 * This wrapper keeps controllers async-ready for a future database layer.
 */
export function asyncHandler(handler) {
  return function wrappedHandler(req, res, next) {
    return Promise.resolve(handler(req, res, next)).catch(next);
  };
}
