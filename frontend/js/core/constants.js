export const API_BASE_URL = '/api/v1';

/** Product rules shared with QA documentation. */
export const INACTIVITY_TIMEOUT_MS = 60_000;
export const INACTIVITY_WARNING_SECONDS = 10;
export const CONFIRMATION_AUTO_RETURN_SECONDS = 5;

export const SEAT_ROWS = Object.freeze(Array.from({ length: 9 }, (_, index) => index + 1));
export const SEAT_LETTERS = Object.freeze(['A', 'B', 'C']);

export const BAGGAGE_OPTIONS = Object.freeze([
  Object.freeze({
    code: 'personal-item',
    label: 'Personal item only',
    description: 'Fits under the seat in front of you.',
  }),
  Object.freeze({
    code: 'cabin-bag-10kg',
    label: 'Cabin bag 10kg',
    description: 'Store in the overhead bin.',
  }),
  Object.freeze({
    code: 'checked-bag-23kg',
    label: 'Checked bag 23kg',
    description: 'Drop off at the EEMC counter.',
  }),
]);

export const MESSAGES = Object.freeze({
  passengerNotFound: 'Passenger Not found',
  alreadyCheckedIn: 'Passenger already check-in',
  sessionExpired: 'Session expired due to inactivity',
});
