import { Router } from 'express';
import { z } from 'zod';
import { allowRoles } from '../middleware/roles.js';
import { validate } from '../middleware/validate.js';
import { assignInput, confirmInputReceipt, createBatch, getBatch, listBatches } from '../services/ledger.service.js';

export const inputBatchesRouter = Router();
inputBatchesRouter.get('/', (req, res) => res.json(listBatches('input', req.user)));
inputBatchesRouter.post('/', allowRoles('distributor'), validate(z.object({
  product: z.string().trim().min(1).max(100),
  qty: z.coerce.number().positive(),
  type: z.string().max(80).optional(),
  unit: z.string().max(20).optional(),
  cert: z.string().max(120).optional(),
  mfg: z.string().max(40).optional(),
  exp: z.string().max(40).optional(),
  farmer: z.string().min(1).optional(),
})), (req, res) => res.status(201).json(createBatch('input', req.user, req.body, req)));
inputBatchesRouter.get('/:id', validate(z.object({ id: z.string().min(1) }), 'params'), (req, res) => {
  const batch = getBatch('input', req.params.id);
  const allowed =
    req.user.role === 'admin' ||
    (req.user.role === 'distributor' && batch.distributor === req.user.id) ||
    batch.farmer === req.user.id ||
    (req.user.role === 'transporter' && batch.transporter === req.user.id);
  if (!allowed) return res.status(403).json({ error: { message: 'You cannot view this batch.' } });
  return res.json(batch);
});
inputBatchesRouter.post('/:id/assign', allowRoles('distributor'), validate(z.object({ id: z.string().min(1) }), 'params'), validate(z.object({
  farmerId: z.string().min(1),
  transporterId: z.string().min(1),
  qtyAssigned: z.coerce.number().positive(),
})), (req, res) => res.json(assignInput(req.user, req.params.id, req.body)));
inputBatchesRouter.post('/:id/confirm-receipt', allowRoles('farmer'), validate(z.object({ id: z.string().min(1) }), 'params'), validate(z.object({
  qtyReceived: z.coerce.number().positive(),
  note: z.string().max(2000).optional(),
})), (req, res) => res.json(confirmInputReceipt(req.user, req.params.id, req.body, req)));
