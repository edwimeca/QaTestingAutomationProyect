import { randomBytes, randomUUID } from 'node:crypto';
import { validationError } from '../errors/api-error.js';
import { passengerAlreadyCheckedInError, passengerNotFoundError } from '../errors/domain-errors.js';
import { normalizeText } from '../utils/normalize.js';
import { toPassengerView } from '../utils/passenger-view.js';
import { parseSeat } from '../utils/seats.js';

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

function toCheckInView(record, passenger) {
  const baggage = BAGGAGE_BY_CODE.get(record.baggageCode) ?? BAGGAGE_OPTIONS[0];

  return {
    confirmationCode: record.confirmationCode,
    checkedInAt: record.checkedInAt,
    seat: record.seat,
    baggage: { code: baggage.code, label: baggage.label },
    frequentFlyerNumber: record.frequentFlyerNumber,
    boardingPass: {
      deliveryEmail: passenger.email,
      deliveryStatus: 'queued',
      subject: 'Your EEMC Airline boarding pass',
    },
  };
}

/**
 * Check-in service for the booking + seat flow used by the web UI.
 *
 * Unlike the legacy simulation, a successful check-in persists both the
 * passenger's `checked_in` flag/timestamp and an audit record in SQLite. Once
 * checked in, the passenger returns 409 until reset or deleted.
 */
export function createCheckinService({
  passengerRepository,
  checkinRepository,
  runInTransaction = (operation) => operation(),
}) {
  return {
    checkIn(payload = {}) {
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

      const passenger = passengerRepository.findByBookingReferenceAndSurname(
        bookingReference,
        surname,
      );

      if (!passenger) {
        throw passengerNotFoundError();
      }

      if (passenger.checkedIn) {
        throw passengerAlreadyCheckedInError();
      }

      const seat = parseSeat(payload.seat);
      if (!seat) {
        details.push({ field: 'seat', message: 'Choose a seat from row 1-9 and letter A-C.' });
      }

      if (payload.acceptedPolicies !== true) {
        details.push({
          field: 'acceptedPolicies',
          message: 'Accept the travel policies before checking in.',
        });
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
        seat,
        baggage,
        frequentFlyerNumber,
        checkedInAt,
        createdAt: checkedInAt,
        confirmationCode: createConfirmationCode(),
      };

      const { savedRecord, updatedPassenger } = runInTransaction(() => {
        const updated = passengerRepository.markCheckedIn(passenger.id, checkedInAt);

        if (!updated) {
          throw passengerAlreadyCheckedInError();
        }

        return {
          updatedPassenger: updated,
          savedRecord: checkinRepository.save(record),
        };
      });

      return {
        passenger: toPassengerView(updatedPassenger),
        checkIn: toCheckInView(savedRecord, passenger),
      };
    },
  };
}
