import { Router } from 'express';
import { createCheckinController } from '../../controllers/checkin.controller.js';
import { asyncHandler } from '../../utils/async-handler.js';

export function createCheckinRouter({ checkinService }) {
  const router = Router();
  const controller = createCheckinController({ checkinService });

  router.post('/', asyncHandler(controller.checkIn));

  return router;
}
