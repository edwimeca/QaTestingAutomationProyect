import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app.js';

let server;
let baseUrl;

before(async () => {
  const app = createApp({ latency: { minMs: 0, maxMs: 0 } });

  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

async function request(path, { method = 'GET', body, headers = {} } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('application/json') ? await response.json() : await response.text();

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

describe('EEMC Airline API', () => {
  it('serves the web application shell', async () => {
    const { response, payload } = await request('/');

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /text\/html/);
    assert.match(payload, /EEMC Airline/);
    assert.match(payload, /v1\.0\.0-qa/);
  });

  it('reports health and version metadata', async () => {
    const { response, payload } = await request('/api/v1/health');

    assert.equal(response.status, 200);
    assert.equal(payload.data.status, 'ok');
    assert.equal(payload.data.version, 'v1.0.0-qa');
    assert.equal(response.headers.get('x-simulated-latency-ms'), '0');
    assert.ok(payload.meta.requestId);
    assert.ok(payload.meta.timestamp);
  });

  it('finds eligible passengers with case-insensitive, trimmed lookups', async () => {
    const { response, payload } = await request(searchPath('  ref100  ', '  PASSENGER  '));

    assert.equal(response.status, 200);
    assert.equal(payload.data.passenger.bookingReference, 'REF100');
    assert.equal(payload.data.passenger.fullName, 'Alex Passenger');
    assert.equal(payload.data.passenger.checkedIn, false);
    assert.match(payload.data.seatAssignment.label, /^[1-9][A-C]$/);
    assert.ok(payload.data.seatAssignment.row >= 1 && payload.data.seatAssignment.row <= 9);
    assert.ok(['A', 'B', 'C'].includes(payload.data.seatAssignment.letter));
  });

  it('returns the exact not-found warning for unknown bookings', async () => {
    const { response, payload } = await request(searchPath('REF999', 'Nobody'));

    assert.equal(response.status, 404);
    assert.equal(payload.error.code, 'PASSENGER_NOT_FOUND');
    assert.equal(payload.error.message, 'Passenger Not found');
  });

  it('returns the exact already-checked-in warning for REF200', async () => {
    const { response, payload } = await request(searchPath('REF200', 'Gomez'));

    assert.equal(response.status, 409);
    assert.equal(payload.error.code, 'PASSENGER_ALREADY_CHECKED_IN');
    assert.equal(payload.error.message, 'Passenger already check-in');
  });

  it('keeps REF100 and REF300 repeatable after successful check-ins', async () => {
    const passengers = [
      { bookingReference: 'REF100', surname: 'Passenger' },
      { bookingReference: 'REF300', surname: 'Smith' },
    ];

    for (const passenger of passengers) {
      for (let iteration = 1; iteration <= 2; iteration += 1) {
        const searchResult = await request(searchPath(passenger.bookingReference, passenger.surname));
        assert.equal(
          searchResult.response.status,
          200,
          `${passenger.bookingReference} should still be eligible on attempt ${iteration}`,
        );
        assert.equal(searchResult.payload.data.passenger.checkedIn, false);

        const { seatAssignment } = searchResult.payload.data;
        const checkinResult = await request('/api/v1/checkin', {
          method: 'POST',
          body: validCheckInPayload({
            ...passenger,
            seat: seatAssignment,
          }),
        });

        assert.equal(checkinResult.response.status, 201);
        assert.match(checkinResult.payload.data.checkIn.confirmationCode, /^EEMC-[A-F0-9]{6}$/);
        assert.equal(
          checkinResult.payload.data.checkIn.boardingPass.deliveryEmail,
          searchResult.payload.data.passenger.email,
        );
      }
    }
  });

  it('rejects missing accepted policies', async () => {
    const { response, payload } = await request('/api/v1/checkin', {
      method: 'POST',
      body: validCheckInPayload({ acceptedPolicies: false }),
    });

    assert.equal(response.status, 400);
    assert.equal(payload.error.code, 'VALIDATION_ERROR');
    assert.ok(payload.error.details.some((detail) => detail.field === 'acceptedPolicies'));
  });

  it('rejects invalid seats and non-numeric frequent flyer numbers', async () => {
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
    assert.ok(invalidFlyer.payload.error.details.some((detail) => detail.field === 'frequentFlyerNumber'));
  });

  it('returns structured errors for unknown API routes', async () => {
    const { response, payload } = await request('/api/v1/does-not-exist');

    assert.equal(response.status, 404);
    assert.equal(payload.error.code, 'API_ROUTE_NOT_FOUND');
  });
});
