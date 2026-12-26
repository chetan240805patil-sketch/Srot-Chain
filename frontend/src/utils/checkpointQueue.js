const DB_NAME = 'srot-chain-offline';
const STORE_NAME = 'checkpoints';

function openQueue() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open offline checkpoint storage.'));
  });
}

async function transactionResult(operation) {
  const db = await openQueue();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, operation.mode || 'readonly');
    const request = operation.run(transaction.objectStore(STORE_NAME));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Offline checkpoint storage failed.'));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => reject(transaction.error || new Error('Offline checkpoint storage failed.'));
    transaction.onabort = () =>
      reject(transaction.error || new Error('Offline checkpoint storage was interrupted.'));
  });
}

export async function listQueuedCheckpoints() {
  return (await transactionResult({ run: (store) => store.getAll() })).sort((left, right) =>
    left.queuedAt.localeCompare(right.queuedAt),
  );
}

export function withQueuedProgress(batch, batchType, queued) {
  const pending = queued
    .filter((item) => item.payload.batchId === batch.id && item.payload.batchType === batchType)
    .sort((left, right) => left.queuedAt.localeCompare(right.queuedAt))
    .map((item) => ({
      id: item.id,
      batch: batch.id,
      batch_type: batchType,
      type: item.payload.type,
      at: item.queuedAt,
      pending: true,
    }));
  let status = batch.status;
  for (const checkpoint of pending) {
    if (checkpoint.type === 'pickup') status = batchType === 'input' ? 'in_transit' : 'picked_up';
    if (checkpoint.type === 'transit') status = 'in_transit';
    if (checkpoint.type === 'delivery') status = 'delivered';
  }
  return { batch: { ...batch, status }, checkpoints: pending };
}

export async function queueCheckpoint(payload, ownerId) {
  const id = `${payload.batchId}:${payload.type}`;
  const record = {
    id,
    ownerId,
    queuedAt: new Date().toISOString(),
    payload: {
      ...payload,
      photo: payload.photo
        ? {
            blob: payload.photo.blob,
            hash: payload.photo.hash,
            name: payload.photo.name,
            at: payload.photo.at,
          }
        : null,
    },
  };
  await transactionResult({
    mode: 'readwrite',
    run: (store) => store.put(record),
  });
  return record;
}

export async function removeQueuedCheckpoint(id) {
  await transactionResult({ mode: 'readwrite', run: (store) => store.delete(id) });
}

export async function updateQueuedCheckpoint(id, error) {
  const queued = await transactionResult({ run: (store) => store.get(id) });
  if (!queued) return;
  queued.error = error instanceof Error ? error.message : String(error);
  await transactionResult({ mode: 'readwrite', run: (store) => store.put(queued) });
}
