import { config } from '../config.js';
import { sendData } from '../utils/http-response.js';

export function getHealthController(req, res) {
  return sendData(res, {
    status: 'ok',
    service: 'eemc-airline-checkin-api',
    version: config.version,
    simulatedLatency: {
      minMs: config.latency.minMs,
      maxMs: config.latency.maxMs,
    },
    uptimeSeconds: Math.round(process.uptime()),
  });
}
