import { Router } from 'express';
import { checkInController } from '../../controllers/checkin.controller.js';
import { asyncHandler } from '../../utils/async-handler.js';

const router = Router();

router.post('/', asyncHandler(checkInController));

export const checkinRouter = router;
