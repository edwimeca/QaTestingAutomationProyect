import { checkIn } from '../services/checkin.service.js';
import { sendData } from '../utils/http-response.js';

export function checkInController(req, res) {
  const result = checkIn(req.body);
  return sendData(res, result, 201);
}
