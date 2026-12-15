import { searchBooking } from '../services/booking.service.js';
import { sendData } from '../utils/http-response.js';

export function searchBookingController(req, res) {
  const result = searchBooking({
    bookingReference: req.query.bookingReference,
    surname: req.query.surname,
  });

  return sendData(res, result);
}
