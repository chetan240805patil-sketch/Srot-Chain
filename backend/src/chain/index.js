import { ledgerRepo } from '../repositories/ledger.repo.js';
import { simulateWrite } from './simulatedChain.js';

export function recordLedgerWrite(entityType, entityId, record) {
  const result = simulateWrite({ entityType, entityId, record });
  ledgerRepo.addChainRecord({ ...result, record });
  return {
    txHash: result.txHash,
    blockNumber: result.blockNumber,
    block: result.blockNumber,
    contractAddress: result.contractAddress,
    network: result.network,
    explorerUrl: result.explorerUrl,
    simulated: result.simulated,
    tx: {
      hash: result.txHash,
      block: result.blockNumber,
      at: record.at || record.createdAt || result.createdAt,
    },
  };
}

export function chainFields(entityId) {
  const rows = ledgerRepo.chainRecords(entityId);
  const latest = rows.at(-1);
  return latest
    ? {
        txHash: latest.tx_hash,
        blockNumber: latest.block_number,
        contractAddress: latest.contract_address,
        network: latest.network,
        explorerUrl: latest.explorer_url,
        simulated: Boolean(latest.simulated),
        block: latest.block_number,
        tx: {
          hash: latest.tx_hash,
          block: latest.block_number,
          at: latest.created_at,
        },
      }
    : null;
}
