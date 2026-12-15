import { Router } from 'express';
import { bookingsRouter } from './bookings.routes.js';
import { checkinRouter } from './checkin.routes.js';
import { healthRouter } from './health.routes.js';

const router = Router();

router.use('/health', healthRouter);
router.use('/bookings', bookingsRouter);
router.use('/checkin', checkinRouter);

export const v1Router = router;
