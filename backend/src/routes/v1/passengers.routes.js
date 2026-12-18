import { Router } from 'express';
import { createPassengersController } from '../../controllers/passengers.controller.js';
import { asyncHandler } from '../../utils/async-handler.js';

export function createPassengersRouter({ passengerService }) {
  const router = Router();
  const controller = createPassengersController({ passengerService });

  router.get('/', asyncHandler(controller.list));
  router.post('/', asyncHandler(controller.create));
  router.get('/:id', asyncHandler(controller.getById));
  router.post('/:id/check-in', asyncHandler(controller.checkIn));
  router.delete('/:id', asyncHandler(controller.remove));

  return router;
}
