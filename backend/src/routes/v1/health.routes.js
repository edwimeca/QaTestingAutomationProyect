import { Router } from 'express';
import { createHealthController } from '../../controllers/health.controller.js';
import { asyncHandler } from '../../utils/async-handler.js';

export function createHealthRouter({ db }) {
  const router = Router();
  const controller = createHealthController({ db });

  router.get('/', asyncHandler(controller.getHealth));

  return router;
}
