import { Router } from 'express';
import { createBookingsRouter } from './bookings.routes.js';
import { createCheckinRouter } from './checkin.routes.js';
import { createHealthRouter } from './health.routes.js';
import { createPassengersRouter } from './passengers.routes.js';

export function createV1Router({ services, db }) {
  const router = Router();

  router.use('/health', createHealthRouter({ db }));
  router.use('/bookings', createBookingsRouter({ bookingService: services.bookingService }));
  router.use('/checkin', createCheckinRouter({ checkinService: services.checkinService }));
  router.use(
    '/passengers',
    createPassengersRouter({ passengerService: services.passengerService }),
  );

  return router;
}
