import { Router } from 'express';
import { healthRouter } from './health.routes.js';
import { authRouter } from './auth.routes.js';
import { usersRouter } from './users.routes.js';
import { inputBatchesRouter } from './inputBatches.routes.js';
import { produceBatchesRouter } from './produceBatches.routes.js';
import { checkpointsRouter } from './checkpoints.routes.js';
import { receiptsRouter } from './receipts.routes.js';
import { paymentsRouter } from './payments.routes.js';
import { disputesRouter } from './disputes.routes.js';
import { verifyRouter } from './verify.routes.js';
import { routeRouter } from './route.routes.js';
import { requireAuth } from '../middleware/auth.js';
import { allowRoles } from '../middleware/roles.js';
import { analyticsSummary, chainStatus } from '../services/verify.service.js';
import { ledgerRepo } from '../repositories/ledger.repo.js';
import { notificationsFor } from '../services/notifications.service.js';

export const routes = Router();
routes.use('/health', healthRouter);
routes.use('/api/auth', authRouter);
routes.use('/api/verify', verifyRouter);
routes.use('/api', requireAuth);
routes.get('/api/chain/status', (_req, res) => res.json(chainStatus()));
routes.post('/api/chain/retry-failed-writes', allowRoles('admin'), (_req, res) => res.json({ retried: 0 }));
routes.get('/api/admin/analytics', allowRoles('admin'), (_req, res) => res.json(analyticsSummary()));
routes.get('/api/admin/activity', allowRoles('admin'), (_req, res) => res.json(ledgerRepo.activity()));
routes.get('/api/notifications', (req, res) => res.json(notificationsFor(req.user)));
routes.patch('/api/notifications/:id/read', (req, res) => {
  ledgerRepo.setNotificationRead(req.user.id, req.params.id);
  res.json({ id: req.params.id, read: true });
});
routes.patch('/api/notifications/read-all', (req, res) => {
  notificationsFor(req.user).forEach(({ id }) => ledgerRepo.setNotificationRead(req.user.id, id));
  res.json({ ok: true });
});
routes.get('/api/market/prices', (req, res) => {
  const prices = {
    Wheat: [42.1, 42.8, 43.5, 43, 44.2, 44.9, 45.6, 45.1, 46, 46.8, 47.2, 47.9],
    'Paddy Rice': [24.5, 24.9, 25.4, 25.1, 26, 26.4, 26.9, 27.2, 27, 27.6, 28.1, 28.4],
    Tomato: [31, 29.8, 33.5, 38.2, 41, 36.4, 34.1, 37.8, 40.5, 43.2, 39.6, 36.8],
    Onion: [28.4, 29.1, 27.6, 30.2, 32.8, 34.5, 31.9, 29.4, 33.1, 35.7, 34, 31.5],
    Sugarcane: [33, 33.4, 33.8, 34.1, 34.5, 34.9, 35.2, 34.8, 35.5, 35.9, 36.2, 36.5],
    Chickpea: [48.2, 48.9, 49.5, 50.1, 49.6, 51, 51.8, 52.4, 51.9, 53.1, 53.8, 54.2],
  };
  const crop = String(req.query.crop || '');
  if (crop && !prices[crop]) return res.status(404).json({ error: { message: 'Crop prices not found.' } });
  const result = crop ? { [crop]: prices[crop] } : prices;
  const length = crop ? prices[crop].length : 12;
  const today = new Date();
  const dates = Array.from({ length }, (_, index) => {
    const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - (length - index - 1), 1));
    date.setUTCDate(Math.min(today.getUTCDate(), new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()));
    return date.toISOString().slice(0, 10);
  });
  res.json(crop ? { crop, prices: prices[crop], dates } : { ...result, dates });
});
routes.use('/api/users', usersRouter);
routes.use('/api/input-batches', inputBatchesRouter);
routes.use('/api/produce-batches', produceBatchesRouter);
routes.use('/api/checkpoints', checkpointsRouter);
routes.use('/api/receipts', receiptsRouter);
routes.use('/api/payments', paymentsRouter);
routes.use('/api/disputes', disputesRouter);
routes.use('/api/routes', routeRouter);
