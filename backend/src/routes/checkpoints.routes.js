import { Router } from 'express';
import { z } from 'zod';
import { allowRoles } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { ledgerRepo } from '../repositories/ledger.repo.js';
import { getBatch, requireBatchAccess, scanCheckpoint, pingLocation } from '../services/ledger.service.js';

export const checkpointsRouter = Router();
const gpsSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  accuracy: z.coerce.number().nonnegative().nullable().optional(),
  source: z.enum(['device', 'manual']).optional(),
});
checkpointsRouter.post('/scan', allowRoles('transporter'), validate(z.object({
  batchId: z.string().min(1),
  batchType: z.enum(['input', 'produce']),
  type: z.enum(['pickup', 'transit', 'delivery']),
  gps: gpsSchema,
  photo: z.object({
    hash: z.string().min(1).max(200).optional(),
    url: z.url().max(2000).optional(),
    at: z.iso.datetime().optional(),
  }).optional(),
})), (req, res) => {
  const record = scanCheckpoint(req.user, req.body, req);
  res.status(201).json(record);
});
checkpointsRouter.post('/:batchId/ping', allowRoles('transporter'), validate(z.object({ batchId: z.string().min(1) }), 'params'), validate(z.object({ gps: gpsSchema })), (req, res) =>
  res.status(201).json(pingLocation(req.user, req.params.batchId, req.body.gps, req)),
);
checkpointsRouter.get('/:batchId/ping', (req, res) => {
  const batch = ledgerRepo.getInput(req.params.batchId)
    ? getBatch('input', req.params.batchId)
    : getBatch('produce', req.params.batchId);
  requireBatchAccess(batch, req.user);
  res.json(ledgerRepo.pings(req.params.batchId));
});
checkpointsRouter.get('/:batchId', (req, res) => {
  const batch = ledgerRepo.getInput(req.params.batchId)
    ? getBatch('input', req.params.batchId)
    : getBatch('produce', req.params.batchId);
  requireBatchAccess(batch, req.user);
  res.json(ledgerRepo.checkpoints(req.params.batchId));
});
