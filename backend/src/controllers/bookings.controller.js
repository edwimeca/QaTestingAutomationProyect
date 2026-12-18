import { sendData } from '../utils/http-response.js';

export function createBookingsController({ bookingService }) {
  return {
    searchBooking(req, res) {
      const result = bookingService.searchBooking({
        bookingReference: req.query.bookingReference,
        surname: req.query.surname,
      });

      return sendData(res, result);
    },
  };
}
