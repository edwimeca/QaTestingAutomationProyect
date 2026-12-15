import { passengers } from '../data/passengers.js';
import { normalizeLookup } from '../utils/normalize.js';

function clonePassenger(passenger) {
  return { ...passenger };
}

/**
 * Passenger repository boundary.
 *
 * The rest of the backend only talks to this object, so it can later be
 * replaced by a database or an external passenger service without changing
 * controllers or business rules.
 */
export const passengerRepository = {
  /**
   * Case-insensitive, whitespace-tolerant lookup by booking reference + surname.
   * Both values must match the same record.
   */
  findByBookingReferenceAndSurname(bookingReference, surname) {
    const normalizedReference = normalizeLookup(bookingReference);
    const normalizedSurname = normalizeLookup(surname);

    if (!normalizedReference || !normalizedSurname) {
      return null;
    }

    const match = passengers.find(
      (passenger) =>
        normalizeLookup(passenger.bookingReference) === normalizedReference &&
        normalizeLookup(passenger.surname) === normalizedSurname,
    );

    return match ? clonePassenger(match) : null;
  },

  findByBookingReference(bookingReference) {
    const normalizedReference = normalizeLookup(bookingReference);
    const match = passengers.find(
      (passenger) => normalizeLookup(passenger.bookingReference) === normalizedReference,
    );
    return match ? clonePassenger(match) : null;
  },

  listAll() {
    return passengers.map(clonePassenger);
  },
};
