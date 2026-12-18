/** Shapes a passenger record for API responses (no internal-only fields). */
export function toPassengerView(passenger) {
  return {
    id: passenger.id,
    bookingReference: passenger.bookingReference,
    surname: passenger.surname,
    fullName: passenger.fullName,
    flightNumber: passenger.flightNumber,
    route: passenger.route,
    email: passenger.email,
    checkedIn: passenger.checkedIn,
    checkedInAt: passenger.checkedInAt ?? null,
  };
}
