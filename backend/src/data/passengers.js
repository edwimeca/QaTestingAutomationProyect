/**
 * Seed data for the in-memory passenger repository.
 *
 * These records are intentionally frozen. The check-in flow never mutates
 * `checkedIn`, which keeps REF100 and REF300 repeatable forever for demos and
 * automated test suites. REF200 is the permanent "already checked in" fixture.
 *
 * In a real system this module would be replaced by a database-backed
 * repository; the rest of the application would not need to change.
 */
export const passengers = Object.freeze([
  Object.freeze({
    id: 'pax-001',
    bookingReference: 'REF100',
    surname: 'Passenger',
    fullName: 'Alex Passenger',
    flightNumber: 'EM-402',
    route: 'BOG - MDE',
    email: 'alex.passenger@eemc.com',
    checkedIn: false,
  }),
  Object.freeze({
    id: 'pax-002',
    bookingReference: 'REF200',
    surname: 'Gomez',
    fullName: 'Laura Gomez',
    flightNumber: 'EM-105',
    route: 'PEI - BOG',
    email: 'laura.gomez@eemc.com',
    checkedIn: true,
  }),
  Object.freeze({
    id: 'pax-003',
    bookingReference: 'REF300',
    surname: 'Smith',
    fullName: 'John Smith',
    flightNumber: 'EM-880',
    route: 'CLO - CTG',
    email: 'john.smith@eemc.com',
    checkedIn: false,
  }),
]);
