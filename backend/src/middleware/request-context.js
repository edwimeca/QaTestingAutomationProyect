import { randomUUID } from 'node:crypto';

/**
 * Adds a correlation id to every request and response. Clients may provide
 * X-Request-Id; otherwise a UUID is generated. The id is included in API meta
 * and error payloads to make automated failures easier to trace.
 */
export function requestContext(req, res, next) {
  const provided = typeof req.get('X-Request-Id') === 'string' ? req.get('X-Request-Id').trim() : '';
  const requestId = provided && provided.length <= 128 ? provided : randomUUID();

  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}
