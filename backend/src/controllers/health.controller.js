import { config } from '../config.js';
import { sendData } from '../utils/http-response.js';

export function createHealthController({ db }) {
  const ping = db.prepare('SELECT 1 AS ok');

  return {
    getHealth(req, res) {
      const result = ping.get();

      return sendData(res, {
        status: 'ok',
        service: 'eemc-airline-checkin-api',
        version: config.version,
        database: {
          status: result?.ok === 1 ? 'ok' : 'unknown',
          engine: 'sqlite',
        },
        simulatedLatency: {
          minMs: config.latency.minMs,
          maxMs: config.latency.maxMs,
        },
        uptimeSeconds: Math.round(process.uptime()),
      });
    },
  };
}
