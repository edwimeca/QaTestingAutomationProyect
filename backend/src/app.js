import express from 'express';
import { config } from './config.js';
import { apiNotFoundHandler, errorHandler } from './middleware/error-handler.js';
import { createLatencyMiddleware } from './middleware/latency.js';
import { requestContext } from './middleware/request-context.js';
import { v1Router } from './routes/v1/index.js';

/**
 * Builds the Express application.
 *
 * Dependencies are injected via options so tests can disable simulated
 * latency or serve a fixture frontend without touching product defaults.
 */
export function createApp({ latency = config.latency, frontendDir = config.frontendDir } = {}) {
  const app = express();

  app.disable('x-powered-by');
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

  // Every versioned API response is delayed, including parse errors and health.
  app.use('/api/v1', createLatencyMiddleware(latency));
  app.use(express.json({ limit: '16kb' }));
  app.use('/api/v1', v1Router);
  app.use('/api', apiNotFoundHandler);

  app.use(express.static(frontendDir, { index: 'index.html' }));

  app.use((req, res) => {
    res.status(404).type('text/plain').send('Not found');
  });

  app.use(errorHandler);

  return app;
}
