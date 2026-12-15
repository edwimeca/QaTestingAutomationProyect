import { createApp } from './app.js';
import { config } from './config.js';

const app = createApp();

const server = app.listen(config.port, config.host, () => {
  const browserHost = config.host === '0.0.0.0' ? 'localhost' : config.host;
  console.log(`\n${config.appName} (${config.version})`);
  console.log(`Web app:   http://${browserHost}:${config.port}`);
  console.log(`API base:  http://${browserHost}:${config.port}/api/v1`);
  console.log(`SIM delay: ${config.latency.minMs}-${config.latency.maxMs} ms per API response\n`);
});

server.on('error', (error) => {
  console.error('Failed to start the EEMC Airline server:', error.message);
  process.exitCode = 1;
});

function shutdown(signal) {
  console.log(`\n${signal} received. Closing the EEMC Airline server...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
