import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const packageJsonPath = fileURLToPath(new URL('../../package.json', import.meta.url));
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
const projectRoot = path.dirname(packageJsonPath);

function toInteger(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toNonNegativeInteger(value, fallback) {
  const parsed = toInteger(value, fallback);
  return parsed >= 0 ? parsed : fallback;
}

const latencyMinMs = toNonNegativeInteger(process.env.API_LATENCY_MIN_MS, 500);
const latencyMaxMs = toNonNegativeInteger(process.env.API_LATENCY_MAX_MS, 800);

/**
 * Central application configuration.
 *
 * API_LATENCY_MIN_MS / API_LATENCY_MAX_MS exist so automated suites can run
 * fast when needed. The product default remains a realistic 500-800 ms delay.
 */
export const config = Object.freeze({
  appName: 'EEMC Airline Web Check-in',
  version: `v${packageJson.version}`,
  host: process.env.HOST?.trim() || '127.0.0.1',
  port: toInteger(process.env.PORT, 3000),
  frontendDir: path.join(projectRoot, 'frontend'),
  latency: Object.freeze({
    minMs: Math.min(latencyMinMs, latencyMaxMs),
    maxMs: Math.max(latencyMinMs, latencyMaxMs),
  }),
});
