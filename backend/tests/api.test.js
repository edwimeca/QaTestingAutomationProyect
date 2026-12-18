import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';

const TEST_AUTH = Object.freeze({ username: 'test-user', password: 'test-password' });

let app;
let server;
let baseUrl;

beforeEach(async () => {
  app = createApp({
    latency: { minMs: 0, maxMs: 0 },
    auth: TEST_AUTH,
    databasePath: ':memory:',
    seed: true,
  });

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  app.locals.db.close();
});

function basicHeader(username = TEST_AUTH.username, password = TEST_AUTH.password) {
  return `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
}

async function request(
  path,
  { method = 'GET', body, headers = {}, authorization = basicHeader() } = {},
) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(authorization ? { Authorization: authorization } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  return { response, payload };
}

function searchPath(bookingReference, surname) {
  const params = new URLSearchParams({ bookingReference, surname });
  return `/api/v1/bookings/search?${params.toString()}`;
}

function validCheckInPayload(overrides = {}) {
  return {
    bookingReference: 'REF100',
    surname: 'Passenger',
    seat: { row: 4, letter: 'B' },
    baggage: 'cabin-bag-10kg',
    frequentFlyerNumber: '123456',
    acceptedPolicies: true,
    ...overrides,
  };
}

let passengerSequence = 0;

function newPassengerPayload(overrides = {}) {
  passengerSequence += 1;

  return {
    bookingReference: `QAT${passengerSequence}`,
    surname: 'Tester',
    fullName: 'QA Automation Tester',
    flightNumber: 'EM-900',
    route: 'BOG - MDE',
    email: `qa.tester${passengerSequence}@eemc.com`,
    ...overrides,
  };
}

describe('Authentication and public shell', () => {
  it('serves the web application shell without authentication', async () => {
    const { response, payload } = await request('/', { authorization: null });

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    assert.match(payload, /EEMC Airline/);
    assert.match(payload, /v1\.0\.0-qa/);
  });

  it('returns 401 when the Authorization header is missing', async () => {
    const { response, payload } = await request('/api/v1/health', { authorization: null });

    assert.equal(response.status, 401);
    assert.match(response.headers.get('www-authenticate'), /^Basic realm="EEMC Airline API"/);
    assert.equal(payload.error.code, 'AUTHENTICATION_REQUIRED');
    assert.equal(payload.error.message, 'Authentication required.');
    assert.ok(payload.error.requestId);
    assert.ok(payload.meta.timestamp);
  });

  it('returns 401 for malformed Authorization headers', async () => {
    const malformed = await request('/api/v1/health', {
      authorization: 'Bearer not-basic',
    });
    assert.equal(malformed.response.status, 401);
    assert.equal(malformed.payload.error.code, 'AUTHENTICATION_REQUIRED');

    const malformedBase64 = await request('/api/v1/health', {
      authorization: 'Basic not*base64',
    });
    assert.equal(malformedBase64.response.status, 401);
    assert.equal(malformedBase64.payload.error.code, 'AUTHENTICATION_REQUIRED');
  });

  it('returns 401 for invalid Basic Auth credentials', async () => {
    const wrongPassword = await request('/api/v1/health', {
      authorization: basicHeader(TEST_AUTH.username, 'wrong-password'),
    });

    assert.equal(wrongPassword.response.status, 401);
    assert.equal(wrongPassword.payload.error.code, 'INVALID_CREDENTIALS');
    assert.equal(wrongPassword.payload.error.message, 'Invalid credentials.');

    const wrongUser = await request('/api/v1/health', {
      authorization: basicHeader('wrong-user', TEST_AUTH.password),
    });
    assert.equal(wrongUser.response.status, 401);
    assert.equal(wrongUser.payload.error.code, 'INVALID_CREDENTIALS');
  });

  it('protects passenger and booking endpoints too', async () => {
    const create = await request('/api/v1/passengers', {
      method: 'POST',
      body: newPassengerPayload(),
      authorization: null,
    });
    assert.equal(create.response.status, 401);

    const search = await request(searchPath('REF100', 'Passenger'), { authorization: null });
    assert.equal(search.response.status, 401);
  });

  it('reports health and version metadata when authenticated', async () => {
    const { response, payload } = await request('/api/v1/health');

    assert.equal(response.status, 200);
    assert.equal(payload.data.status, 'ok');
    assert.equal(payload.data.version, 'v1.0.0-qa');
    assert.equal(payload.data.database.status, 'ok');
    assert.equal(payload.data.database.engine, 'sqlite');
    assert.equal(response.headers.get('x-simulated-latency-ms'), '0');
    assert.ok(payload.meta.requestId);
    assert.ok(payload.meta.timestamp);
  });

  it('returns 404 only for authenticated unknown API routes', async () => {
    const unauthorized = await request('/api/v1/does-not-exist', { authorization: null });
    assert.equal(unauthorized.response.status, 401);

    const authorized = await request('/api/v1/does-not-exist');
    assert.equal(authorized.response.status, 404);
    assert.equal(authorized.payload.error.code, 'API_ROUTE_NOT_FOUND');
  });
});

describe('Booking search and legacy check-in flow', () => {
  it('finds eligible passengers with case-insensitive, trimmed lookups', async () => {
    const { response, payload } = await request(searchPath('  ref100  ', '  PASSENGER  '));

    assert.equal(response.status, 200);
    assert.equal(payload.data.passenger.id, 'pax-001');
    assert.equal(payload.data.passenger.bookingReference, 'REF100');
    assert.equal(payload.data.passenger.fullName, 'Alex Passenger');
    assert.equal(payload.data.passenger.checkedIn, false);
    assert.equal(payload.data.passenger.checkedInAt, null);
    assert.match(payload.data.seatAssignment.label, /^[1-9][A-C]$/);
  });

  it('returns the exact not-found warning for unknown bookings', async () => {
    const { response, payload } = await request(searchPath('REF999', 'Nobody'));

    assert.equal(response.status, 404);
    assert.equal(payload.error.code, 'PASSENGER_NOT_FOUND');
    assert.equal(payload.error.message, 'Passenger Not found');
  });

  it('returns the exact already-checked-in warning for seeded REF200', async () => {
    const { response, payload } = await request(searchPath('REF200', 'Gomez'));

    assert.equal(response.status, 409);
    assert.equal(payload.error.code, 'PASSENGER_ALREADY_CHECKED_IN');
    assert.equal(payload.error.message, 'Passenger already check-in');
  });

  it('validates required search parameters', async () => {
    const { response, payload } = await request(searchPath('', ''));

    assert.equal(response.status, 400);
    assert.equal(payload.error.code, 'VALIDATION_ERROR');
    assert.ok(payload.error.details.some((detail) => detail.field === 'bookingReference'));
    assert.ok(payload.error.details.some((detail) => detail.field === 'surname'));
  });

  it('persists a successful check-in and blocks repeats', async () => {
    const first = await request('/api/v1/checkin', {
      method: 'POST',
      body: validCheckInPayload(),
    });

    assert.equal(first.response.status, 201);
    assert.match(first.payload.data.checkIn.confirmationCode, /^EEMC-[A-F0-9]{6}$/);
    assert.equal(first.payload.data.checkIn.seat.label, '4B');
    assert.equal(first.payload.data.checkIn.baggage.label, 'Cabin bag 10kg');
    assert.equal(
      first.payload.data.checkIn.boardingPass.deliveryEmail,
      'alex.passenger@eemc.com',
    );
    assert.equal(first.payload.data.passenger.checkedIn, true);
    assert.equal(typeof first.payload.data.passenger.checkedInAt, 'string');
    assert.equal(first.payload.data.checkIn.checkedInAt, first.payload.data.passenger.checkedInAt);
    assert.equal(
      app.locals.db.prepare('SELECT COUNT(*) AS count FROM checkins').get().count,
      1,
    );

    const searchAfter = await request(searchPath('REF100', 'Passenger'));
    assert.equal(searchAfter.response.status, 409);
    assert.equal(searchAfter.payload.error.code, 'PASSENGER_ALREADY_CHECKED_IN');

    const repeat = await request('/api/v1/checkin', {
      method: 'POST',
      body: validCheckInPayload(),
    });
    assert.equal(repeat.response.status, 409);
    assert.equal(repeat.payload.error.code, 'PASSENGER_ALREADY_CHECKED_IN');
  });

  it('rejects missing accepted policies, invalid seats and non-numeric flyer numbers', async () => {
    const invalidPolicies = await request('/api/v1/checkin', {
      method: 'POST',
      body: validCheckInPayload({ acceptedPolicies: false }),
    });
    assert.equal(invalidPolicies.response.status, 400);
    assert.equal(invalidPolicies.payload.error.code, 'VALIDATION_ERROR');
    assert.ok(
      invalidPolicies.payload.error.details.some((detail) => detail.field === 'acceptedPolicies'),
    );

    const invalidSeat = await request('/api/v1/checkin', {
      method: 'POST',
      body: validCheckInPayload({ seat: { row: 10, letter: 'D' } }),
    });
    assert.equal(invalidSeat.response.status, 400);
    assert.ok(invalidSeat.payload.error.details.some((detail) => detail.field === 'seat'));

    const invalidFlyer = await request('/api/v1/checkin', {
      method: 'POST',
      body: validCheckInPayload({ frequentFlyerNumber: '12AB34' }),
    });
    assert.equal(invalidFlyer.response.status, 400);
    assert.ok(
      invalidFlyer.payload.error.details.some((detail) => detail.field === 'frequentFlyerNumber'),
    );
  });

  it('returns structured errors for malformed JSON', async () => {
    const response = await fetch(`${baseUrl}/api/v1/checkin`, {
      method: 'POST',
      headers: {
        Authorization: basicHeader(),
        'Content-Type': 'application/json',
      },
      body: '{"broken":',
    });
    const payload = await response.json();

    assert.equal(response.status, 400);
    assert.equal(payload.error.code, 'INVALID_JSON');
  });
});

describe('Passenger CRUD and check-in endpoints', () => {
  it('lists the three seeded passengers', async () => {
    const { response, payload } = await request('/api/v1/passengers');

    assert.equal(response.status, 200);
    assert.equal(payload.data.passengers.length, 3);
    assert.deepEqual(
      payload.data.passengers.map((passenger) => passenger.bookingReference),
      ['REF100', 'REF200', 'REF300'],
    );
  });

  it('creates a passenger without check-in by default (201)', async () => {
    const body = newPassengerPayload();
    const { response, payload } = await request('/api/v1/passengers', {
      method: 'POST',
      body,
    });

    assert.equal(response.status, 201);
    assert.match(payload.data.passenger.id, /^pax-/);
    assert.equal(payload.data.passenger.bookingReference, body.bookingReference);
    assert.equal(payload.data.passenger.fullName, body.fullName);
    assert.equal(payload.data.passenger.checkedIn, false);
    assert.equal(payload.data.passenger.checkedInAt, null);

    const fetched = await request(`/api/v1/passengers/${payload.data.passenger.id}`);
    assert.equal(fetched.response.status, 200);
    assert.equal(fetched.payload.data.passenger.email, body.email);

    const listed = await request('/api/v1/passengers');
    assert.equal(listed.payload.data.passengers.length, 4);
  });

  it('creates a passenger already checked in with a timestamp (201)', async () => {
    const { response, payload } = await request('/api/v1/passengers', {
      method: 'POST',
      body: newPassengerPayload({ checkedIn: true }),
    });

    assert.equal(response.status, 201);
    assert.equal(payload.data.passenger.checkedIn, true);
    assert.equal(typeof payload.data.passenger.checkedInAt, 'string');
    assert.ok(!Number.isNaN(Date.parse(payload.data.passenger.checkedInAt)));

    const duplicateCheckIn = await request(
      `/api/v1/passengers/${payload.data.passenger.id}/check-in`,
      { method: 'POST' },
    );
    assert.equal(duplicateCheckIn.response.status, 409);
    assert.equal(duplicateCheckIn.payload.error.code, 'PASSENGER_ALREADY_CHECKED_IN');
  });

  it('rejects missing required fields, invalid email and invalid checkedIn values', async () => {
    const missing = await request('/api/v1/passengers', {
      method: 'POST',
      body: { bookingReference: 'ONLYREF' },
    });

    assert.equal(missing.response.status, 400);
    assert.equal(missing.payload.error.code, 'VALIDATION_ERROR');
    const fields = missing.payload.error.details.map((detail) => detail.field);
    for (const field of ['surname', 'fullName', 'flightNumber', 'route', 'email']) {
      assert.ok(fields.includes(field), `expected validation detail for ${field}`);
    }

    const badEmail = await request('/api/v1/passengers', {
      method: 'POST',
      body: newPassengerPayload({ email: 'not-an-email' }),
    });
    assert.equal(badEmail.response.status, 400);
    assert.ok(badEmail.payload.error.details.some((detail) => detail.field === 'email'));

    const badCheckedIn = await request('/api/v1/passengers', {
      method: 'POST',
      body: newPassengerPayload({ checkedIn: 'yes' }),
    });
    assert.equal(badCheckedIn.response.status, 400);
    assert.ok(badCheckedIn.payload.error.details.some((detail) => detail.field === 'checkedIn'));
  });

  it('rejects duplicate booking references case-insensitively (409)', async () => {
    const { response, payload } = await request('/api/v1/passengers', {
      method: 'POST',
      body: newPassengerPayload({ bookingReference: 'ref100' }),
    });

    assert.equal(response.status, 409);
    assert.equal(payload.error.code, 'PASSENGER_ALREADY_EXISTS');
  });

  it('checks in a passenger by id and records checkedInAt (200)', async () => {
    const created = await request('/api/v1/passengers', {
      method: 'POST',
      body: newPassengerPayload(),
    });
    const passengerId = created.payload.data.passenger.id;

    const checkIn = await request(`/api/v1/passengers/${passengerId}/check-in`, {
      method: 'POST',
    });

    assert.equal(checkIn.response.status, 200);
    assert.equal(checkIn.payload.data.passenger.id, passengerId);
    assert.equal(checkIn.payload.data.passenger.checkedIn, true);
    assert.equal(typeof checkIn.payload.data.passenger.checkedInAt, 'string');
    assert.ok(!Number.isNaN(Date.parse(checkIn.payload.data.passenger.checkedInAt)));

    const repeat = await request(`/api/v1/passengers/${passengerId}/check-in`, {
      method: 'POST',
    });
    assert.equal(repeat.response.status, 409);
    assert.equal(repeat.payload.error.code, 'PASSENGER_ALREADY_CHECKED_IN');

    const unknown = await request('/api/v1/passengers/pax-missing/check-in', {
      method: 'POST',
    });
    assert.equal(unknown.response.status, 404);
    assert.equal(unknown.payload.error.code, 'PASSENGER_NOT_FOUND');
  });

  it('deletes a passenger regardless of check-in state and returns 404 afterwards', async () => {
    const notCheckedIn = await request('/api/v1/passengers', {
      method: 'POST',
      body: newPassengerPayload(),
    });
    const notCheckedInId = notCheckedIn.payload.data.passenger.id;

    const deletedPending = await request(`/api/v1/passengers/${notCheckedInId}`, {
      method: 'DELETE',
    });
    assert.equal(deletedPending.response.status, 200);
    assert.equal(deletedPending.payload.data.deleted, true);
    assert.equal(deletedPending.payload.data.passenger.id, notCheckedInId);
    assert.equal(deletedPending.payload.data.passenger.checkedIn, false);

    const checkedIn = await request('/api/v1/passengers', {
      method: 'POST',
      body: newPassengerPayload(),
    });
    const checkedInId = checkedIn.payload.data.passenger.id;
    const marked = await request(`/api/v1/passengers/${checkedInId}/check-in`, {
      method: 'POST',
    });
    assert.equal(marked.response.status, 200);

    const deletedCheckedIn = await request(`/api/v1/passengers/${checkedInId}`, {
      method: 'DELETE',
    });
    assert.equal(deletedCheckedIn.response.status, 200);
    assert.equal(deletedCheckedIn.payload.data.deleted, true);
    assert.equal(deletedCheckedIn.payload.data.passenger.checkedIn, true);

    const afterDelete = await request(`/api/v1/passengers/${checkedInId}`);
    assert.equal(afterDelete.response.status, 404);
    assert.equal(afterDelete.payload.error.code, 'PASSENGER_NOT_FOUND');

    const deleteAgain = await request(`/api/v1/passengers/${checkedInId}`, {
      method: 'DELETE',
    });
    assert.equal(deleteAgain.response.status, 404);
  });

  it('deletes a passenger checked in through the legacy flow and cascades audit rows', async () => {
    const created = await request('/api/v1/passengers', {
      method: 'POST',
      body: newPassengerPayload({ bookingReference: 'DEL001', surname: 'Deletable' }),
    });
    const passengerId = created.payload.data.passenger.id;

    const checkedIn = await request('/api/v1/checkin', {
      method: 'POST',
      body: validCheckInPayload({ bookingReference: 'DEL001', surname: 'Deletable' }),
    });
    assert.equal(checkedIn.response.status, 201);
    assert.equal(
      app.locals.db
        .prepare('SELECT COUNT(*) AS count FROM checkins WHERE passenger_id = ?')
        .get(passengerId).count,
      1,
    );

    const deleted = await request(`/api/v1/passengers/${passengerId}`, {
      method: 'DELETE',
    });
    assert.equal(deleted.response.status, 200);
    assert.equal(deleted.payload.data.deleted, true);
    assert.equal(
      app.locals.db
        .prepare('SELECT COUNT(*) AS count FROM checkins WHERE passenger_id = ?')
        .get(passengerId).count,
      0,
    );

    const fetched = await request(`/api/v1/passengers/${passengerId}`);
    assert.equal(fetched.response.status, 404);
  });
});
