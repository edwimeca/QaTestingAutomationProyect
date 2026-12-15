import { setTimeout as sleep } from 'node:timers/promises';

/**
 * Simulates realistic network latency for API responses.
 *
 * Mounted only on /api/v1 by app.js. Defaults to 500-800 ms; the range is
 * configurable for fast automated runs. X-Simulated-Latency-Ms lets tests or
 * diagnostics verify the delay without measuring wall-clock time.
 */
export function createLatencyMiddleware({ minMs = 500, maxMs = 800 } = {}) {
  const low = Math.max(0, Math.min(minMs, maxMs));
  const high = Math.max(0, Math.max(minMs, maxMs));

  return async function simulatedLatency(req, res, next) {
    const delayMs = low + Math.floor(Math.random() * (high - low + 1));

    if (delayMs > 0) {
      await sleep(delayMs);
    }

    res.setHeader('X-Simulated-Latency-Ms', String(delayMs));
    next();
  };
}
