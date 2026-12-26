import { Router } from 'express';
import { z } from 'zod';
import { allowRoles } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { ledgerRepo } from '../repositories/ledger.repo.js';
import { createBatch, getBatch, listBatches, receiveProduce, requireBatchAccess } from '../services/ledger.service.js';

export const produceBatchesRouter = Router();
produceBatchesRouter.get('/', (req, res) => res.json(listBatches('produce', req.user)));
produceBatchesRouter.post('/', allowRoles('farmer'), validate(z.object({
  crop: z.string().trim().min(1).max(100),
  declared: z.coerce.number().positive().optional(),
  qty: z.coerce.number().positive().optional(),
  unit: z.string().max(20).optional(),
  grade: z.enum(['A', 'B', 'C']).optional(),
  dest: z.string().min(1),
  pickup: z.object({
    lat: z.coerce.number().min(-90).max(90),
    lng: z.coerce.number().min(-180).max(180),
    label: z.string().max(200).optional(),
  }).optional(),
}).refine((body) => body.declared !== undefined || body.qty !== undefined, {
  message: 'A positive declared quantity is required.',
  path: ['declared'],
})), (req, res) => res.status(201).json(createBatch('produce', req.user, req.body, req)));
produceBatchesRouter.get('/:id', validate(z.object({ id: z.string().min(1) }), 'params'), (req, res) => {
  const batch = getBatch('produce', req.params.id);
  const allowed =
    req.user.role === 'admin' ||
    batch.farmer === req.user.id ||
    batch.dest === req.user.id ||
    (req.user.role === 'transporter' && batch.transporter === req.user.id);
  if (!allowed) return res.status(403).json({ error: { message: 'You cannot view this batch.' } });
  return res.json(batch);
});
produceBatchesRouter.get('/:id/status', validate(z.object({ id: z.string().min(1) }), 'params'), (req, res) => {
  const batch = getBatch('produce', req.params.id);
  requireBatchAccess(batch, req.user);
  res.json({
    id: batch.id,
    status: batch.status,
    latestPing: ledgerRepo.pings(batch.id).at(-1) || null,
  });
});
produceBatchesRouter.post('/:id/receive', allowRoles('factory'), validate(z.object({ id: z.string().min(1) }), 'params'), validate(z.object({
  qtyReceived: z.coerce.number().positive(),
  gradeReceived: z.enum(['A', 'B', 'C']),
  agreedRate: z.coerce.number().positive().optional(),
})), (req, res) => res.json(receiveProduce(req.user, req.params.id, req.body, req)));
