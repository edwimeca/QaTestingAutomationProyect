import { ApiError } from './api-error.js';

export function passengerNotFoundError() {
  return new ApiError({
    status: 404,
    code: 'PASSENGER_NOT_FOUND',
    message: 'Passenger Not found',
  });
}

export function passengerAlreadyCheckedInError() {
  return new ApiError({
    status: 409,
    code: 'PASSENGER_ALREADY_CHECKED_IN',
    message: 'Passenger already check-in',
  });
}

export function passengerAlreadyExistsError() {
  return new ApiError({
    status: 409,
    code: 'PASSENGER_ALREADY_EXISTS',
    message: 'A passenger with this booking reference already exists.',
  });
}
