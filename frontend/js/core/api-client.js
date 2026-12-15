import { API_BASE_URL } from './constants.js';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'UNKNOWN_ERROR', details = [], requestId = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

function fallbackMessage(status) {
  return status >= 500
    ? 'The EEMC check-in service is temporarily unavailable. Please try again.'
    : 'The request could not be completed. Please review your details and try again.';
}

async function request(path, { method = 'GET', body } = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (cause) {
    throw new ApiError('We could not reach the EEMC check-in service. Check your connection and try again.', {
      code: 'NETWORK_ERROR',
      status: 0,
      details: [],
    });
  }

  const contentType = response.headers.get('content-type') ?? '';
  let payload = null;

  if (contentType.includes('application/json')) {
    try {
      payload = await response.json();
    } catch {
      throw new ApiError('The EEMC check-in service returned an unreadable response.', {
        code: 'INVALID_RESPONSE',
        status: response.status,
      });
    }
  }

  if (!response.ok) {
    throw new ApiError(payload?.error?.message ?? fallbackMessage(response.status), {
      status: response.status,
      code: payload?.error?.code ?? `HTTP_${response.status}`,
      details: payload?.error?.details ?? [],
      requestId: payload?.error?.requestId ?? response.headers.get('x-request-id'),
    });
  }

  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    throw new ApiError('The EEMC check-in service returned an unexpected response.', {
      code: 'INVALID_RESPONSE',
      status: response.status,
    });
  }

  return payload.data;
}

export const apiClient = {
  searchBooking({ bookingReference, surname }) {
    const params = new URLSearchParams({ bookingReference, surname });
    return request(`/bookings/search?${params.toString()}`);
  },

  checkIn(payload) {
    return request('/checkin', { method: 'POST', body: payload });
  },
};
