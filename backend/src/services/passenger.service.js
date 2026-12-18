import { randomUUID } from 'node:crypto';
import { validationError } from '../errors/api-error.js';
import {
  passengerAlreadyCheckedInError,
  passengerAlreadyExistsError,
  passengerNotFoundError,
} from '../errors/domain-errors.js';
import { normalizeText } from '../utils/normalize.js';
import { toPassengerView } from '../utils/passenger-view.js';

const REQUIRED_FIELDS = Object.freeze([
  ['bookingReference', 'Booking reference is required.'],
  ['surname', 'Surname is required.'],
  ['fullName', 'Full name is required.'],
  ['flightNumber', 'Flight number is required.'],
  ['route', 'Route is required.'],
  ['email', 'Email is required.'],
]);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isUniqueConstraintError(error) {
  return (
    error?.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
    /UNIQUE constraint failed/i.test(String(error?.message ?? ''))
  );
}

function createPassengerId() {
  return `pax-${randomUUID()}`;
}

export function createPassengerService({ passengerRepository }) {
  function requirePassenger(id) {
    const passenger = passengerRepository.findById(id);

    if (!passenger) {
      throw passengerNotFoundError();
    }

    return passenger;
  }

  return {
    listPassengers() {
      return {
        passengers: passengerRepository.listAll().map(toPassengerView),
      };
    },

    getPassengerById(id) {
      return { passenger: toPassengerView(requirePassenger(id)) };
    },

    createPassenger(payload = {}) {
      const details = [];
      const values = {};

      for (const [field, message] of REQUIRED_FIELDS) {
        const value = normalizeText(payload?.[field]);
        values[field] = value;

        if (!value) {
          details.push({ field, message });
        }
      }

      if (values.email && !EMAIL_PATTERN.test(values.email)) {
        details.push({ field: 'email', message: 'Enter a valid email address.' });
      }

      let checkedIn = false;
      if (payload?.checkedIn !== undefined) {
        if (typeof payload.checkedIn !== 'boolean') {
          details.push({ field: 'checkedIn', message: 'checkedIn must be a boolean value.' });
        } else {
          checkedIn = payload.checkedIn;
        }
      }

      if (details.length > 0) {
        throw validationError(details, 'The request contains invalid data.');
      }

      if (passengerRepository.findByBookingReference(values.bookingReference)) {
        throw passengerAlreadyExistsError();
      }

      const now = new Date().toISOString();
      const record = {
        id: createPassengerId(),
        bookingReference: values.bookingReference,
        surname: values.surname,
        fullName: values.fullName,
        flightNumber: values.flightNumber,
        route: values.route,
        email: values.email,
        checkedIn,
        checkedInAt: checkedIn ? now : null,
        createdAt: now,
        updatedAt: now,
      };

      try {
        const created = passengerRepository.create(record);
        return { passenger: toPassengerView(created) };
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw passengerAlreadyExistsError();
        }
        throw error;
      }
    },

    checkInPassengerById(id) {
      const passenger = requirePassenger(id);

      if (passenger.checkedIn) {
        throw passengerAlreadyCheckedInError();
      }

      const checkedInAt = new Date().toISOString();
      const updated = passengerRepository.markCheckedIn(passenger.id, checkedInAt);

      if (!updated) {
        const latest = passengerRepository.findById(passenger.id);
        throw latest?.checkedIn ? passengerAlreadyCheckedInError() : passengerNotFoundError();
      }

      return { passenger: toPassengerView(updated) };
    },

    deletePassengerById(id) {
      const passenger = requirePassenger(id);
      const deleted = passengerRepository.deleteById(passenger.id);

      if (!deleted) {
        throw passengerNotFoundError();
      }

      return {
        deleted: true,
        passenger: toPassengerView(passenger),
      };
    },
  };
}
