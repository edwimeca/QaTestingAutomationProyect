import { sendData } from '../utils/http-response.js';

export function createCheckinController({ checkinService }) {
  return {
    checkIn(req, res) {
      const result = checkinService.checkIn(req.body);
      return sendData(res, result, 201);
    },
  };
}
