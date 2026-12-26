import { hashRecord } from './hash.js';
const CONTRACT_PREFIX = '0x53434';
const EXPLORER = 'https://amoy.polygonscan.com/tx/';

export function simulateWrite({ entityType, entityId, record }) {
  const recordHash = hashRecord(record);
  const txHash = `0x${recordHash}`;
  const blockNumber = Number.parseInt(recordHash.slice(0, 8), 16);
  const contractAddress = `${CONTRACT_PREFIX}${recordHash.slice(0, 35)}`.padEnd(42, '0').slice(0, 42);
  return {
    id: `${entityType}:${entityId}:${recordHash}`,
    entityType,
    entityId,
    recordHash,
    txHash,
    blockNumber,
    contractAddress,
    network: 'Polygon Amoy',
    explorerUrl: `${EXPLORER}${txHash}`,
    simulated: true,
    createdAt: record.createdAt || record.at || '1970-01-01T00:00:00.000Z',
  };
}
