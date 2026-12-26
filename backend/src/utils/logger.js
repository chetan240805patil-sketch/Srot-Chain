import pino from 'pino';

export const logger = pino({ name: 'srot-chain-backend', level: process.env.SROT_LOG_LEVEL || 'info' });
