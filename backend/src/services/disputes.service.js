import { z } from 'zod';
import { ledgerRepo } from '../repositories/ledger.repo.js';
import { usersRepo } from '../repositories/users.repo.js';
import { recordLedgerWrite, chainFields } from '../chain/index.js';
import { ApiError, forbidden, notFound } from '../utils/errors.js';
import { newId } from '../utils/ids.js';
import { nowIso } from '../utils/time.js';
import { getBatch, requireBatchAccess, idempotentRequest } from './ledger.service.js';

export const raiseSchema = z.object({
  batchId: z.string().min(1),
  category: z.enum(['quantity', 'quality', 'payment', 'other']),
  reason: z.string().trim().min(1).max(2000),
});

export function listDisputes(user) {
  const rows = ledgerRepo.disputes();
  if (user.role === 'admin') return rows;
  return rows.filter((item) => item.raisedBy === user.id || item.against === user.id);
}

export function raiseDispute(user, payload, req) {
  if (!['farmer', 'factory'].includes(user.role)) throw forbidden();
  return idempotentRequest(req, `dispute-create:${payload.batchId}`, () => {
  const type = ledgerRepo.getInput(payload.batchId) ? 'input' : 'produce';
  const batch = getBatch(type, payload.batchId);
  requireBatchAccess(batch, user);
  if (ledgerRepo.disputes().some((item) => item.batch === batch.id && item.status === 'open')) {
    throw new ApiError(409, 'An open dispute already exists for this batch.');
  }
  const at = nowIso();
  const id = newId('D');
  const against = user.role === 'farmer' ? batch.dest || batch.distributor : batch.farmer;
  const dispute = {
    id,
    batch: batch.id,
    batchType: type,
    raisedBy: user.id,
    against,
    category: payload.category,
    reason: payload.reason,
    status: 'open',
    raisedAt: at,
    ...recordLedgerWrite('dispute', id, {
      batch: batch.id,
      category: payload.category,
      reason: payload.reason,
      raisedAt: at,
    }),
  };
  ledgerRepo.addDispute({ id, batchId: batch.id, raisedBy: user.id, against, record: dispute, createdAt: at });
  return dispute;
  });
}

export function reviewDispute(user, id) {
  if (!['admin', 'farmer', 'factory'].includes(user.role)) throw forbidden();
  const dispute = listDisputes(user).find((item) => item.id === id);
  if (!dispute) throw notFound('Dispute not found.');
  const type = dispute.batchType || (ledgerRepo.getInput(dispute.batch) ? 'input' : 'produce');
  const batch = getBatch(type, dispute.batch);
  const receipt = ledgerRepo.receipt(dispute.batch);
  const parties = usersRepo.list('approved');
  const publicParty = (partyId) => {
    const party = parties.find((entry) => entry.id === partyId);
    return party ? { id: party.id, name: party.name, role: party.role } : null;
  };
  return {
    dispute: {
      ...dispute,
      txHash: chainFields(dispute.id)?.txHash || dispute.txHash,
    },
    batch: { ...batch, ...chainFields(batch.id) },
    batchType: type,
    receipt,
    farmer: publicParty(batch.farmer),
    factory: publicParty(batch.dest),
    checkpoints: ledgerRepo.checkpoints(batch.id),
  };
}

export function resolveDispute(user, id, payload) {
  if (user.role !== 'admin') throw forbidden();
  const dispute = ledgerRepo.disputes().find((item) => item.id === id);
  if (!dispute) throw notFound('Dispute not found.');
  if (dispute.status !== 'open') throw new ApiError(409, 'Dispute is already resolved.');
  const body = z.object({
    notes: z.string().trim().min(1).max(4000),
    outcome: z.enum(['farmer', 'factory', 'adjusted_payment', 'no_action', 'upheld', 'rejected', 'other']),
  }).parse(payload);
  const at = nowIso();
  const note = { id: newId('resolution'), disputeId: id, adminId: user.id, notes: body.notes, outcome: body.outcome, at };
  ledgerRepo.resolveDispute(note);
  return { ...dispute, status: 'resolved', resolution: { notes: note.notes, outcome: note.outcome, at } };
}
