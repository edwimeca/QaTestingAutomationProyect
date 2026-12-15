import { ApiError, validationError } from '../errors/api-error.js';
import { passengerRepository } from '../repositories/passenger.repository.js';
import { normalizeText } from '../utils/normalize.js';
import { assignRandomSeat } from '../utils/seats.js';

/** Shapes a passenger record for API responses (no internal-only fields). */
export function toPassengerView(passenger) {
  return {
    bookingReference: passenger.bookingReference,
    surname: passenger.surname,
    fullName: passenger.fullName,
    flightNumber: passenger.flightNumber,
    route: passenger.route,
    email: passenger.email,
    checkedIn: passenger.checkedIn,
  };
}

export function searchBooking({ bookingReference, surname } = {}) {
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

  return {
    passenger: toPassengerView(passenger),
    seatAssignment: assignRandomSeat(),
  };
}
