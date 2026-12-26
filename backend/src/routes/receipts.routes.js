import { Router } from 'express';
import { ledgerRepo } from '../repositories/ledger.repo.js';
import { listBatches, requireBatchAccess } from '../services/ledger.service.js';
import { notFound } from '../utils/errors.js';

export const receiptsRouter = Router();
receiptsRouter.get('/', (req, res) => {
  const seen = new Set();
  const batches = [...listBatches('input', req.user), ...listBatches('produce', req.user)];
  const receipts = batches.flatMap((batch) => {
    if (seen.has(batch.id)) return [];
    seen.add(batch.id);
    const receipt = ledgerRepo.receipt(batch.id);
    return receipt ? [receipt] : [];
  });
  res.json(receipts);
});
receiptsRouter.get('/:batchId', (req, res) => {
  const batch = ledgerRepo.getInput(req.params.batchId)
    ? { type: 'input', batch: ledgerRepo.getInput(req.params.batchId) }
    : { type: 'produce', batch: ledgerRepo.getProduce(req.params.batchId) };
  if (!batch.batch) throw notFound('Batch not found.');
  requireBatchAccess({ ...batch.batch, ...(batch.type === 'input' ? {} : {}) }, req.user);
  const receipt = ledgerRepo.receipt(req.params.batchId);
  if (!receipt) throw notFound('Receipt not found.');
  res.json(receipt);
});
