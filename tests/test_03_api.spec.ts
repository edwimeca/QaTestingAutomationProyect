import { test, expect } from '@playwright/test';
import { request as apiRequest, type APIRequestContext } from 'playwright';

const username = process.env.API_BASIC_AUTH_USER ?? '';
const password = process.env.API_BASIC_AUTH_PASSWORD ?? '';

function uniqueBookingReference(prefix: string) {
  const stamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}${stamp}${random}`.slice(0, 12);
}

function passengerPayload(overrides: Record<string, unknown> = {}) {
  const bookingReference = uniqueBookingReference('QA');
  return {
    bookingReference,
    surname: 'Tester',
    fullName: 'QA Automation Tester',
    flightNumber: 'EM-910',
    route: 'BOG - MDE',
    email: `qa.${bookingReference.toLowerCase()}@eemc.com`,
    ...overrides,
  };
}

test.describe('API contract - Basic Auth, SQLite and passenger endpoints', () => {
  let api: APIRequestContext;
  let baseURL: string;

  test.beforeAll(async ({}, testInfo) => {
    const configuredBaseUrl = testInfo.project.use.baseURL;
    if (typeof configuredBaseUrl !== 'string') {
      throw new Error('Playwright baseURL must be configured.');
    }

    baseURL = configuredBaseUrl;
    api = await apiRequest.newContext({
      baseURL,
      httpCredentials: { username, password },
    });
  });

  test.afterAll(async () => {
    await api.dispose();
  });

  test('returns 401 when Basic Auth credentials are missing', async () => {
    // playwright.config.ts adds Basic Auth to test contexts, so use a plain
    // HTTP call to prove that an unauthenticated request is rejected.
    const response = await fetch(`${baseURL}/api/v1/health`);

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toContain('Basic realm="EEMC Airline API"');

    const payload = await response.json();
    expect(payload.error.code).toBe('AUTHENTICATION_REQUIRED');
  });

  test('returns 401 when Basic Auth credentials are invalid', async () => {
    const wrongHeader = `Basic ${Buffer.from(`${username}:${password}-wrong`).toString('base64')}`;
    const invalid = await apiRequest.newContext({ baseURL });

    try {
      const response = await invalid.get('/api/v1/health', {
        headers: { Authorization: wrongHeader },
      });
      expect(response.status()).toBe(401);

      const payload = await response.json();
      expect(payload.error.code).toBe('INVALID_CREDENTIALS');
    } finally {
      await invalid.dispose();
    }
  });

  test('accepts an explicit Authorization header and reports SQLite health', async () => {
    const header = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
    const authenticated = await apiRequest.newContext({
      baseURL,
      extraHTTPHeaders: { Authorization: header },
    });

    try {
      const response = await authenticated.get('/api/v1/health');
      expect(response.status()).toBe(200);

      const payload = await response.json();
      expect(payload.data.status).toBe('ok');
      expect(payload.data.database).toEqual({ status: 'ok', engine: 'sqlite' });
    } finally {
      await authenticated.dispose();
    }
  });

  test('creates, checks in and deletes a passenger by id', async () => {
    const created = await api.post('/api/v1/passengers', {
      data: passengerPayload(),
    });
    expect(created.status()).toBe(201);

    const createdBody = await created.json();
    const passenger = createdBody.data.passenger;
    expect(passenger.id).toMatch(/^pax-/);
    expect(passenger.checkedIn).toBe(false);
    expect(passenger.checkedInAt).toBeNull();

    const fetched = await api.get(`/api/v1/passengers/${passenger.id}`);
    expect(fetched.status()).toBe(200);

    const checkedIn = await api.post(`/api/v1/passengers/${passenger.id}/check-in`);
    expect(checkedIn.status()).toBe(200);
    const checkedInBody = await checkedIn.json();
    expect(checkedInBody.data.passenger.checkedIn).toBe(true);
    expect(checkedInBody.data.passenger.checkedInAt).toEqual(expect.any(String));

    const repeat = await api.post(`/api/v1/passengers/${passenger.id}/check-in`);
    expect(repeat.status()).toBe(409);

    const deleted = await api.delete(`/api/v1/passengers/${passenger.id}`);
    expect(deleted.status()).toBe(200);
    expect((await deleted.json()).data.deleted).toBe(true);

    const afterDelete = await api.get(`/api/v1/passengers/${passenger.id}`);
    expect(afterDelete.status()).toBe(404);
  });

  test('creates a checked-in passenger directly and deletes a pending passenger', async () => {
    const checkedInCreate = await api.post('/api/v1/passengers', {
      data: passengerPayload({ checkedIn: true }),
    });
    expect(checkedInCreate.status()).toBe(201);
    const checkedInPassenger = (await checkedInCreate.json()).data.passenger;
    expect(checkedInPassenger.checkedIn).toBe(true);
    expect(checkedInPassenger.checkedInAt).toEqual(expect.any(String));

    const deletedCheckedIn = await api.delete(`/api/v1/passengers/${checkedInPassenger.id}`);
    expect(deletedCheckedIn.status()).toBe(200);

    const pendingCreate = await api.post('/api/v1/passengers', {
      data: passengerPayload(),
    });
    const pendingPassenger = (await pendingCreate.json()).data.passenger;
    const deletedPending = await api.delete(`/api/v1/passengers/${pendingPassenger.id}`);
    expect(deletedPending.status()).toBe(200);
    expect((await deletedPending.json()).data.passenger.checkedIn).toBe(false);
  });

  test('returns 400 for invalid input and 409 for duplicate booking references', async () => {
    const invalid = await api.post('/api/v1/passengers', {
      data: { bookingReference: 'ONLYREF' },
    });
    expect(invalid.status()).toBe(400);
    expect((await invalid.json()).error.code).toBe('VALIDATION_ERROR');

    const duplicate = await api.post('/api/v1/passengers', {
      data: passengerPayload({ bookingReference: 'ref100' }),
    });
    expect(duplicate.status()).toBe(409);
    expect((await duplicate.json()).error.code).toBe('PASSENGER_ALREADY_EXISTS');
  });

  test('keeps the legacy booking search/check-in flow stateful', async () => {
    const payload = passengerPayload();
    const created = await api.post('/api/v1/passengers', { data: payload });
    expect(created.status()).toBe(201);
    const passengerId = (await created.json()).data.passenger.id;

    const search = await api.get('/api/v1/bookings/search', {
      params: {
        bookingReference: payload.bookingReference,
        surname: payload.surname,
      },
    });
    expect(search.status()).toBe(200);

    const checkIn = await api.post('/api/v1/checkin', {
      data: {
        bookingReference: payload.bookingReference,
        surname: payload.surname,
        seat: { row: 4, letter: 'B' },
        baggage: 'cabin-bag-10kg',
        acceptedPolicies: true,
      },
    });
    expect(checkIn.status()).toBe(201);
    const checkInBody = await checkIn.json();
    expect(checkInBody.data.passenger.checkedIn).toBe(true);
    expect(checkInBody.data.checkIn.confirmationCode).toMatch(/^EEMC-[A-F0-9]{6}$/);

    const searchAgain = await api.get('/api/v1/bookings/search', {
      params: {
        bookingReference: payload.bookingReference,
        surname: payload.surname,
      },
    });
    expect(searchAgain.status()).toBe(409);

    const seededAlreadyCheckedIn = await api.get('/api/v1/bookings/search', {
      params: { bookingReference: 'REF200', surname: 'Gomez' },
    });
    expect(seededAlreadyCheckedIn.status()).toBe(409);

    const deleted = await api.delete(`/api/v1/passengers/${passengerId}`);
    expect(deleted.status()).toBe(200);
  });
});
