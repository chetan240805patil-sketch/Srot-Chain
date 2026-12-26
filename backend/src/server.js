import { config } from './config/env.js';
import { createApp } from './app.js';
import { db } from './db/connection.js';
import { logger } from './utils/logger.js';

const app = createApp();
const server = app.listen(config.port, () => {
  logger.info({ port: config.port, mode: config.chainMode }, 'Srot Chain API listening');
});

function shutdown(signal) {
  logger.info({ signal }, 'Shutting down Srot Chain API');
  server.close(() => {
    db.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
