function buildMeta(res) {
  return {
    requestId: res.locals.requestId ?? null,
    timestamp: new Date().toISOString(),
  };
}

/** Sends the standard success envelope: { data, meta }. */
export function sendData(res, data, statusCode = 200) {
  return res.status(statusCode).json({ data, meta: buildMeta(res) });
}

/** Sends the standard error envelope: { error, meta }. */
export function sendError(res, { status, code, message, details = [] }) {
  return res.status(status).json({
    error: {
      code,
      message,
      details,
      requestId: res.locals.requestId ?? null,
    },
    meta: {
      timestamp: new Date().toISOString(),
    },
  });
}
