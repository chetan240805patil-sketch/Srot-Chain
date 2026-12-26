import { Router } from 'express';
import { ledgerRepo } from '../repositories/ledger.repo.js';

export const healthRouter = Router();
healthRouter.get('/', (_req, res) => {
  ledgerRepo.ping();
  res.json({ status: 'ok', service: 'srot-chain-backend', timestamp: new Date().toISOString() });
});
