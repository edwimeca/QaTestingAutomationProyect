import { sendData } from '../utils/http-response.js';

export function createPassengersController({ passengerService }) {
  return {
    list(req, res) {
      return sendData(res, passengerService.listPassengers());
    },

    getById(req, res) {
      return sendData(res, passengerService.getPassengerById(req.params.id));
    },

    create(req, res) {
      return sendData(res, passengerService.createPassenger(req.body), 201);
    },

    checkIn(req, res) {
      return sendData(res, passengerService.checkInPassengerById(req.params.id));
    },

    remove(req, res) {
      return sendData(res, passengerService.deletePassengerById(req.params.id));
    },
  };
}
