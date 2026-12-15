import { Router } from 'express';
import { getHealthController } from '../../controllers/health.controller.js';
import { asyncHandler } from '../../utils/async-handler.js';

const router = Router();

router.get('/', asyncHandler(getHealthController));

export const healthRouter = router;
