import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const packageJsonPath = fileURLToPath(new URL('../../package.json', import.meta.url));
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
const projectRoot = path.dirname(packageJsonPath);

// Local development configuration lives in the git-ignored .env file.
// See .env.example for the documented, local-test-only values.
dotenv.config({ path: path.join(projectRoot, '.env'), quiet: true });

function toInteger(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toNonNegativeInteger(value, fallback) {
  const parsed = toInteger(value, fallback);
  return parsed >= 0 ? parsed : fallback;
}

function toBoolean(value, fallback) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return fallback;
  }

  return !['0', 'false', 'no', 'off'].includes(String(value).trim().toLowerCase());
}

function resolveDatabasePath(value) {
  const configured = typeof value === 'string' ? value.trim() : '';

  if (!configured) {
    return path.join(projectRoot, 'backend', 'data', 'eemc-airline.sqlite');
  }

  if (configured === ':memory:') {
    return configured;
  }

  return path.isAbsolute(configured) ? configured : path.resolve(projectRoot, configured);
}

const latencyMinMs = toNonNegativeInteger(process.env.API_LATENCY_MIN_MS, 500);
const latencyMaxMs = toNonNegativeInteger(process.env.API_LATENCY_MAX_MS, 800);

/**
 * Central application configuration.
 *
 * Credentials come exclusively from the environment (loaded from .env for
 * local runs) and are never committed or hardcoded in the application.
 */
export const config = Object.freeze({
  appName: 'EEMC Airline Web Check-in',
  version: `v${packageJson.version}`,
  host: process.env.HOST?.trim() || '127.0.0.1',
  port: toInteger(process.env.PORT, 3000),
  frontendDir: path.join(projectRoot, 'frontend'),
  projectRoot,
  auth: Object.freeze({
    username: process.env.API_BASIC_AUTH_USER?.trim() || '',
    password: process.env.API_BASIC_AUTH_PASSWORD ?? '',
  }),
  database: Object.freeze({
    path: resolveDatabasePath(process.env.DATABASE_PATH),
    seed: toBoolean(process.env.SEED_DATABASE, true),
  }),
  latency: Object.freeze({
    minMs: Math.min(latencyMinMs, latencyMaxMs),
    maxMs: Math.max(latencyMinMs, latencyMaxMs),
  }),
});
