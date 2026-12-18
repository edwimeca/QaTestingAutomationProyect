import { createApp } from './app.js';
import { config } from './config.js';

let app;

try {
  app = createApp();
} catch (error) {
  console.error(`Failed to start the EEMC Airline server: ${error.message}`);
  process.exit(1);
}

const db = app.locals.db;
const server = app.listen(config.port, config.host, () => {
  const browserHost = config.host === '0.0.0.0' ? 'localhost' : config.host;
  console.log(`\n${config.appName} (${config.version})`);
  console.log(`Web app:   http://${browserHost}:${config.port}`);
  console.log(`API base:  http://${browserHost}:${config.port}/api/v1`);
  console.log('API auth:  HTTP Basic Auth required (credentials from .env)');
  console.log(`Database:  SQLite at ${config.database.path}`);
  console.log(`SIM delay: ${config.latency.minMs}-${config.latency.maxMs} ms per API response\n`);
});

function closeDatabase() {
  try {
    if (db.open) {
      db.close();
    }
  } catch (error) {
    console.error('Failed to close the SQLite database:', error.message);
  }
}

server.on('error', (error) => {
  console.error('Failed to start the EEMC Airline server:', error.message);
  closeDatabase();
  process.exitCode = 1;
});

function shutdown(signal) {
  console.log(`\n${signal} received. Closing the EEMC Airline server...`);
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
  setTimeout(() => {
    closeDatabase();
    process.exit(1);
  }, 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
