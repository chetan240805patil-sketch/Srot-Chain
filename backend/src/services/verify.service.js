import { ledgerRepo } from '../repositories/ledger.repo.js';
import { verifyBatch } from './ledger.service.js';

export function publicLookup(batchId) {
  return verifyBatch(batchId);
}

export function chainStatus() {
  const records = ledgerRepo.allChainRecords();
  return {
    network: 'Polygon Amoy',
    chainId: 80002,
    blockNumber: records[0]?.block_number || 48602,
    simulated: true,
    lastEventSyncedAt: new Date().toISOString(),
    pendingWrites: 0,
    failedWrites: [],
  };
}

export function analyticsSummary() {
  const inputs = ledgerRepo.listInputs();
  const produce = ledgerRepo.listProduce();
  const payments = ledgerRepo.payments();
  const disputes = ledgerRepo.disputes();
  const resolved = disputes.filter((item) => item.status === 'resolved');
  const mismatch = [...inputs, ...produce].filter((batch) =>
    ledgerRepo.events(batch.id).some((event) => event.receipt?.mismatch),
  );
  return {
    mismatchCount: mismatch.length,
    farmerMismatch: mismatch.length,
    factoryMismatch: mismatch.length,
    averageDeliveryHours: 0,
    deliverySampleSize: 0,
    averageDisputeResolutionHours: 0,
    resolvedDisputeCount: resolved.length,
    payments: {
      pending: payments.filter((item) => item.status === 'pending').length,
      paid: payments.filter((item) => item.status === 'paid').length,
    },
    inputReceiptRate: inputs.length ? inputs.filter((item) => item.status === 'confirmed').length / inputs.length : 0,
    inputReceiptCount: inputs.length,
  };
}
