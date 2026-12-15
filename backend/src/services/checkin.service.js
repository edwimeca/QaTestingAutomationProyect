import { randomBytes, randomUUID } from 'node:crypto';
import { ApiError, validationError } from '../errors/api-error.js';
import { checkinRepository } from '../repositories/checkin.repository.js';
import { passengerRepository } from '../repositories/passenger.repository.js';
import { normalizeText } from '../utils/normalize.js';
import { parseSeat } from '../utils/seats.js';
import { toPassengerView } from './booking.service.js';

export const BAGGAGE_OPTIONS = Object.freeze([
  Object.freeze({ code: 'personal-item', label: 'Personal item only' }),
  Object.freeze({ code: 'cabin-bag-10kg', label: 'Cabin bag 10kg' }),
  Object.freeze({ code: 'checked-bag-23kg', label: 'Checked bag 23kg' }),
]);

const BAGGAGE_BY_CODE = new Map(BAGGAGE_OPTIONS.map((option) => [option.code, option]));
const DEFAULT_BAGGAGE_CODE = 'personal-item';

function resolveBaggage(code, details) {
  const normalizedCode = typeof code === 'string' && code.trim() ? code.trim() : DEFAULT_BAGGAGE_CODE;
  const option = BAGGAGE_BY_CODE.get(normalizedCode);

  if (!option) {
    details.push({ field: 'baggage', message: 'Select a valid baggage option.' });
    return null;
  }

  return option;
}

function resolveFrequentFlyerNumber(value, details) {
  const normalized = normalizeText(value);

  if (!normalized) {
    return null;
  }

  if (!/^\d+$/.test(normalized)) {
    details.push({
      field: 'frequentFlyerNumber',
      message: 'Frequent flyer number must contain digits only.',
    });
    return null;
  }

  return normalized;
}

function createConfirmationCode() {
  return `EEMC-${randomBytes(3).toString('hex').toUpperCase()}`;
}

function toCheckInView(record) {
  return {
    confirmationCode: record.confirmationCode,
    checkedInAt: record.checkedInAt,
    seat: record.seat,
    baggage: record.baggage,
    frequentFlyerNumber: record.frequentFlyerNumber,
    boardingPass: {
      deliveryEmail: record.email,
      deliveryStatus: 'queued',
      subject: 'Your EEMC Airline boarding pass',
    },
  };
}

/**
 * Performs a simulated check-in.
 *
 * Important: this function never flips passenger.checkedIn. Check-ins are
 * written to the separate audit repository, so demo/test passengers can run
 * the full flow repeatedly without a server restart. REF200 is blocked by its
 * seeded checkedIn: true flag.
 */
export function checkIn(payload = {}) {
  const bookingReference = normalizeText(payload.bookingReference);
  const surname = normalizeText(payload.surname);
  const details = [];

  if (!bookingReference) {
    details.push({ field: 'bookingReference', message: 'Booking reference is required.' });
  }
  if (!surname) {
    details.push({ field: 'surname', message: 'Surname is required.' });
  }
  if (details.length > 0) {
    throw validationError(details, 'Booking reference and surname are required.');
  }

  const passenger = passengerRepository.findByBookingReferenceAndSurname(bookingReference, surname);

  if (!passenger) {
    throw new ApiError({
      status: 404,
      code: 'PASSENGER_NOT_FOUND',
      message: 'Passenger Not found',
    });
  }

  if (passenger.checkedIn) {
    throw new ApiError({
      status: 409,
      code: 'PASSENGER_ALREADY_CHECKED_IN',
      message: 'Passenger already check-in',
    });
  }

  const seat = parseSeat(payload.seat);
  if (!seat) {
    details.push({ field: 'seat', message: 'Choose a seat from row 1-9 and letter A-C.' });
  }

  if (payload.acceptedPolicies !== true) {
    details.push({ field: 'acceptedPolicies', message: 'Accept the travel policies before checking in.' });
  }

  const baggage = resolveBaggage(payload.baggage, details);
  const frequentFlyerNumber = resolveFrequentFlyerNumber(payload.frequentFlyerNumber, details);

  if (details.length > 0) {
    throw validationError(details);
  }

  const checkedInAt = new Date().toISOString();
  const record = {
    id: randomUUID(),
    passengerId: passenger.id,
    bookingReference: passenger.bookingReference,
    surname: passenger.surname,
    flightNumber: passenger.flightNumber,
    email: passenger.email,
    seat,
    baggage,
    frequentFlyerNumber,
    checkedInAt,
    confirmationCode: createConfirmationCode(),
  };

  checkinRepository.save(record);

  return {
    passenger: toPassengerView(passenger),
    checkIn: toCheckInView(record),
  };
}
