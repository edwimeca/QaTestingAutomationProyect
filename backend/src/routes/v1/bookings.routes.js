import { Router } from 'express';
import { createBookingsController } from '../../controllers/bookings.controller.js';
import { asyncHandler } from '../../utils/async-handler.js';

export function createBookingsRouter({ bookingService }) {
  const router = Router();
  const controller = createBookingsController({ bookingService });

  router.get('/search', asyncHandler(controller.searchBooking));

  return router;
}
