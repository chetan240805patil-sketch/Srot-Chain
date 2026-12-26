import { z } from 'zod';
import './loadEnv.js';

const schema = z.object({
  SROT_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  SROT_CORS_ORIGIN: z.string().url().default('http://localhost:5173'),
  SROT_JWT_SECRET: z.string().min(32, 'SROT_JWT_SECRET must contain at least 32 characters.'),
  SROT_DB_PATH: z.string().min(1).default('./data/srot-chain.db'),
  SROT_CHAIN_MODE: z.literal('simulated').default('simulated'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid Srot Chain backend configuration:\n${issues.join('\n')}`);
}

export const config = {
  port: parsed.data.SROT_PORT,
  corsOrigin: parsed.data.SROT_CORS_ORIGIN,
  jwtSecret: parsed.data.SROT_JWT_SECRET,
  dbPath: parsed.data.SROT_DB_PATH,
  chainMode: parsed.data.SROT_CHAIN_MODE,
};
