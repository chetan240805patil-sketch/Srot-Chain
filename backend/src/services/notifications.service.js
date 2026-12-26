import { ledgerRepo } from '../repositories/ledger.repo.js';
import { isBatchParty } from './ledger.service.js';

export function notificationsFor(user) {
  const reads = new Map(ledgerRepo.notifications(user.id).map((item) => [item.id, item.read]));
  const batches = new Map(
    [...ledgerRepo.listInputs(), ...ledgerRepo.listProduce()].map((batch) => [batch.id, batch]),
  );
  return ledgerRepo
    .activity()
    .filter((event) => {
      const batch = batches.get(event.batch);
      return user.role === 'admin' || (batch && isBatchParty(batch, user));
    })
    .map((event) => ({
      id: event.id,
      title: event.label,
      desc: event.batch ? `${event.batch}${event.status ? ` · ${event.status}` : ''}` : event.label,
      tone: event.status === 'disputed' ? 'red' : event.type?.startsWith('payment') ? 'green' : 'blue',
      icon: event.type?.startsWith('checkpoint') ? 'map-pin' : 'activity',
      at: event.at,
      batch: event.batch || null,
      read: reads.get(event.id) || false,
    }));
}
