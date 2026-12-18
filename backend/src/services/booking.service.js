import { validationError } from '../errors/api-error.js';
import { passengerAlreadyCheckedInError, passengerNotFoundError } from '../errors/domain-errors.js';
import { normalizeText } from '../utils/normalize.js';
import { toPassengerView } from '../utils/passenger-view.js';
import { assignRandomSeat } from '../utils/seats.js';

export function createBookingService({ passengerRepository }) {
  return {
    searchBooking({ bookingReference, surname } = {}) {
      const reference = normalizeText(bookingReference);
      const lastName = normalizeText(surname);
      const details = [];

      if (!reference) {
        details.push({ field: 'bookingReference', message: 'Booking reference is required.' });
      }
      if (!lastName) {
        details.push({ field: 'surname', message: 'Surname is required.' });
      }
      if (details.length > 0) {
        throw validationError(details, 'Booking reference and surname are required.');
      }

      const passenger = passengerRepository.findByBookingReferenceAndSurname(reference, lastName);

      if (!passenger) {
        throw passengerNotFoundError();
      }

      if (passenger.checkedIn) {
        throw passengerAlreadyCheckedInError();
      }

      return {
        passenger: toPassengerView(passenger),
        seatAssignment: assignRandomSeat(),
      };
    },
  };
}
