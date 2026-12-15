import { ApiError } from '../errors/api-error.js';

/** Final handler for unknown /api routes. */
export function apiNotFoundHandler(req, res, next) {
  next(
    new ApiError({
      status: 404,
      code: 'API_ROUTE_NOT_FOUND',
      message: 'The requested API route was not found.',
    }),
  );
}

/** Converts every error into the consistent API error envelope. */
export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let apiError = error;

  if (!(error instanceof ApiError)) {
    if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
      apiError = new ApiError({
        status: 400,
        code: 'INVALID_JSON',
        message: 'The request body contains invalid JSON.',
      });
    } else if (error.type === 'entity.too.large') {
      apiError = new ApiError({
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'The request body is too large.',
      });
    } else {
      console.error('[api] Unhandled error:', error);
      apiError = new ApiError({
        status: 500,
        code: 'INTERNAL_ERROR',
        message: 'Unexpected server error.',
      });
    }
  }

  return res.status(apiError.status).json({
    error: {
      code: apiError.code,
      message: apiError.message,
      details: apiError.details ?? [],
      requestId: res.locals.requestId ?? null,
    },
    meta: {
      timestamp: new Date().toISOString(),
    },
  });
}
