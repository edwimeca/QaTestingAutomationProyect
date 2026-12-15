import { Router } from 'express';
import { searchBookingController } from '../../controllers/bookings.controller.js';
import { asyncHandler } from '../../utils/async-handler.js';

const router = Router();

router.get('/search', asyncHandler(searchBookingController));

export const bookingsRouter = router;
