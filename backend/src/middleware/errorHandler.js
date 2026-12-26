import { logger } from '../utils/logger.js';

export function errorHandler(error, _req, res, _next) {
  const status = Number(error.status || 500);
  if (status >= 500) logger.error({ err: error }, 'Request failed');
  res.status(status).json({
    error: {
      message: status >= 500 ? 'An unexpected server error occurred.' : error.message,
      ...(error.details ? { details: error.details } : {}),
      ...(error.code ? { code: error.code } : {}),
    },
  });
}
