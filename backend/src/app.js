import express from 'express';
import { config } from './config.js';
import { openDatabase } from './db/database.js';
import { apiNotFoundHandler, errorHandler } from './middleware/error-handler.js';
import { assertBasicAuthConfig, createBasicAuthMiddleware } from './middleware/basic-auth.js';
import { createLatencyMiddleware } from './middleware/latency.js';
import { requestContext } from './middleware/request-context.js';
import { createCheckinRepository } from './repositories/checkin.repository.js';
import { createPassengerRepository } from './repositories/passenger.repository.js';
import { createV1Router } from './routes/v1/index.js';
import { createBookingService } from './services/booking.service.js';
import { createCheckinService } from './services/checkin.service.js';
import { createPassengerService } from './services/passenger.service.js';

/**
 * Builds the Express application and its dependency graph.
 *
 * Dependencies are injected via options so tests can disable simulated
 * latency, use an isolated in-memory SQLite database, or provide test Basic
 * Auth credentials without touching product defaults or .env files.
 */
export function createApp({
  latency = config.latency,
  frontendDir = config.frontendDir,
  auth = config.auth,
  databasePath = config.database.path,
  seed = config.database.seed,
} = {}) {
  const authConfig = assertBasicAuthConfig(auth);
  const db = openDatabase({ filename: databasePath, seed });

  let services;
  try {
    const passengerRepository = createPassengerRepository(db);
    const checkinRepository = createCheckinRepository(db);
    const runInTransaction = (operation) => db.transaction(operation)();

    services = {
      bookingService: createBookingService({ passengerRepository }),
      checkinService: createCheckinService({
        passengerRepository,
        checkinRepository,
        runInTransaction,
      }),
      passengerService: createPassengerService({ passengerRepository }),
    };
  } catch (error) {
    db.close();
    throw error;
  }

  const app = express();

  app.disable('x-powered-by');
  app.locals.db = db;
  app.locals.services = services;
  app.use(requestContext);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Every versioned API endpoint requires HTTP Basic Auth. Unauthorized
  // requests fail before simulated latency or JSON body parsing.
  app.use('/api/v1', createBasicAuthMiddleware(authConfig));

  // Every authenticated versioned API response is delayed, including errors.
  app.use('/api/v1', createLatencyMiddleware(latency));
  app.use(express.json({ limit: '16kb' }));
  app.use('/api/v1', createV1Router({ services, db }));
  app.use('/api', apiNotFoundHandler);

  app.use(express.static(frontendDir, { index: 'index.html' }));

  app.use((req, res) => {
    res.status(404).type('text/plain').send('Not found');
  });

  app.use(errorHandler);

  return app;
}
