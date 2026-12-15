/**
 * Error type used by the API layer so controllers/services can express
 * HTTP status, a stable machine-readable code, an exact user-facing message,
 * and optional field-level details.
 */
export class ApiError extends Error {
  constructor({ status = 500, code = 'INTERNAL_ERROR', message = 'Unexpected server error.', details = [] } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function validationError(details, message = 'The request contains invalid data.') {
  return new ApiError({ status: 400, code: 'VALIDATION_ERROR', message, details });
}
