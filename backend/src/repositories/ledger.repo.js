import { db } from '../db/connection.js';

const json = (text) => JSON.parse(text);
const insertEvent = db.prepare(
  `INSERT INTO batch_events (id,batch_id,batch_type,event_type,actor_id,event_json,created_at)
   VALUES (@id,@batchId,@batchType,@eventType,@actorId,@eventJson,@createdAt)`,
);

export const ledgerRepo = {
  ping() {
    return db.prepare('SELECT 1 AS ok').get().ok === 1;
  },
  transaction(work) {
    return db.transaction(work)();
  },
  getInput(id) {
    const row = db.prepare('SELECT * FROM input_batches WHERE id = ?').get(id);
    return row && { ...json(row.record_json), status: row.status, createdAt: row.created_at };
  },
  getProduce(id) {
    const row = db.prepare('SELECT * FROM produce_batches WHERE id = ?').get(id);
    return row && { ...json(row.record_json), createdAt: row.created_at };
  },
  listInputs() {
    return db.prepare('SELECT * FROM input_batches ORDER BY created_at DESC').all().map((row) => ({
      ...json(row.record_json),
      status: row.status,
      createdAt: row.created_at,
    }));
  },
  listProduce() {
    return db.prepare('SELECT * FROM produce_batches ORDER BY created_at DESC').all().map((row) => ({
      ...json(row.record_json),
      createdAt: row.created_at,
    }));
  },
  insertBatch(type, batch, actorId, idempotencyKey = null) {
    const createdAt = batch.createdAt;
    if (type === 'input') {
      db.prepare(
        'INSERT INTO input_batches(id,distributor_id,record_json,status,created_at,idempotency_key) VALUES(?,?,?,\'created\',?,?)',
      ).run(batch.id, actorId, JSON.stringify(batch), createdAt, idempotencyKey ? `${actorId}:${idempotencyKey}` : null);
    } else {
      db.prepare(
        'INSERT INTO produce_batches(id,farmer_id,record_json,created_at,idempotency_key) VALUES(?,?,?,?,?)',
      ).run(batch.id, actorId, JSON.stringify(batch), createdAt, idempotencyKey ? `${actorId}:${idempotencyKey}` : null);
    }
    return batch;
  },
  dispatchInput(id, batch) {
    db.prepare('UPDATE input_batches SET record_json = ?, status = ? WHERE id = ?').run(
      JSON.stringify(batch),
      'dispatched',
      id,
    );
  },
  addEvent(event) {
    insertEvent.run({ ...event, eventJson: JSON.stringify(event.payload) });
  },
  events(batchId) {
    return db
      .prepare('SELECT * FROM batch_events WHERE batch_id = ? ORDER BY created_at, rowid')
      .all(batchId)
      .map((row) => ({
        id: row.id,
        batch: row.batch_id,
        batchType: row.batch_type,
        type: row.event_type,
        actor: row.actor_id,
        at: row.created_at,
        ...json(row.event_json),
      }));
  },
  addCheckpoint(item) {
    db.prepare(
      `INSERT INTO checkpoints(id,batch_id,batch_type,transporter_id,checkpoint_type,record_json,created_at,idempotency_key)
       VALUES(@id,@batchId,@batchType,@transporterId,@type,@recordJson,@at,@idempotencyKey)`,
    ).run({
      ...item,
      recordJson: JSON.stringify(item.record),
      at: item.record.at,
    });
  },
  checkpoints(batchId) {
    return db
      .prepare('SELECT record_json FROM checkpoints WHERE batch_id = ? ORDER BY created_at, rowid')
      .all(batchId)
      .map((row) => json(row.record_json));
  },
  addPing(ping) {
    db.prepare(
      'INSERT INTO gps_pings(id,batch_id,transporter_id,record_json,created_at) VALUES(?,?,?,?,?)',
    ).run(ping.id, ping.batchId, ping.transporterId, JSON.stringify(ping.record), ping.record.at);
  },
  pings(batchId) {
    return db
      .prepare('SELECT record_json FROM gps_pings WHERE batch_id = ? ORDER BY created_at, rowid')
      .all(batchId)
      .map((row) => json(row.record_json));
  },
  addReceipt(receipt) {
    db.prepare(
      `INSERT INTO receipts(id,batch_id,batch_type,actor_id,record_json,created_at)
       VALUES(@id,@batchId,@batchType,@actorId,@recordJson,@at)`,
    ).run({ ...receipt, recordJson: JSON.stringify(receipt.record) });
  },
  receipt(batchId) {
    const row = db
      .prepare('SELECT record_json FROM receipts WHERE batch_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(batchId);
    return row ? json(row.record_json) : null;
  },
  addGrading(item) {
    db.prepare(
      'INSERT INTO grading_records(id,batch_id,factory_id,record_json,created_at) VALUES(?,?,?,?,?)',
    ).run(item.id, item.batchId, item.factoryId, JSON.stringify(item.record), item.record.at);
  },
  addPayment(payment) {
    db.prepare(
      `INSERT INTO payments(id,batch_id,farmer_id,factory_id,amount_paise,status,record_json,created_at)
       VALUES(@id,@batchId,@farmerId,@factoryId,@amountPaise,@status,@recordJson,@createdAt)`,
    ).run({ ...payment, recordJson: JSON.stringify(payment.record) });
  },
  payments(batchId) {
    const rows = batchId
      ? db.prepare('SELECT record_json FROM payments WHERE batch_id = ? ORDER BY created_at').all(batchId)
      : db.prepare('SELECT record_json FROM payments ORDER BY created_at DESC').all();
    return rows.map((row) => {
      const payment = json(row.record_json);
      const paidEvent = db
        .prepare("SELECT event_json FROM batch_events WHERE batch_id = ? AND event_type = 'payment_paid' ORDER BY created_at DESC LIMIT 1")
        .get(payment.batch);
      if (!paidEvent) return payment;
      const event = json(paidEvent.event_json);
      return event.payment?.id === payment.id ? { ...payment, ...event.payment } : payment;
    });
  },
  addDispute(dispute) {
    db.prepare(
      `INSERT INTO disputes(id,batch_id,raised_by,against_user,status,record_json,created_at)
       VALUES(@id,@batchId,@raisedBy,@against,'open',@recordJson,@createdAt)`,
    ).run({ ...dispute, recordJson: JSON.stringify(dispute.record) });
  },
  disputes() {
    return db.prepare('SELECT * FROM disputes ORDER BY created_at DESC').all().map((row) => {
      const note = db
        .prepare('SELECT * FROM dispute_resolution_notes WHERE dispute_id = ? ORDER BY created_at DESC LIMIT 1')
        .get(row.id);
      return {
        ...json(row.record_json),
        status: note ? 'resolved' : row.status,
        resolution: note ? { notes: note.notes, outcome: note.outcome, at: note.created_at } : null,
      };
    });
  },
  resolveDispute(note) {
    db.prepare(
      'INSERT INTO dispute_resolution_notes(id,dispute_id,admin_id,notes,outcome,created_at) VALUES(?,?,?,?,?,?)',
    ).run(note.id, note.disputeId, note.adminId, note.notes, note.outcome, note.at);
  },
  chainRecords(entityId) {
    return db.prepare('SELECT * FROM chain_records WHERE entity_id = ? ORDER BY created_at').all(entityId);
  },
  allChainRecords() {
    return db.prepare('SELECT * FROM chain_records ORDER BY block_number DESC LIMIT 200').all();
  },
  addChainRecord(record) {
    db.prepare(
      `INSERT INTO chain_records(id,entity_type,entity_id,record_hash,tx_hash,block_number,contract_address,network,explorer_url,simulated,record_json,created_at)
       VALUES(@id,@entityType,@entityId,@recordHash,@txHash,@blockNumber,@contractAddress,@network,@explorerUrl,1,@recordJson,@createdAt)`,
    ).run({ ...record, recordJson: JSON.stringify(record.record) });
  },
  findIdempotent(scope, key) {
    const row = db
      .prepare('SELECT response_json FROM idempotency_keys WHERE scope = ? AND idempotency_key = ?')
      .get(scope, key);
    return row ? json(row.response_json) : null;
  },
  saveIdempotent(scope, key, response, at) {
    db.prepare(
      'INSERT INTO idempotency_keys(scope,idempotency_key,response_json,created_at) VALUES(?,?,?,?)',
    ).run(scope, key, JSON.stringify(response), at);
  },
  addAuthEvent(id, userId, type, at) {
    db.prepare('INSERT INTO auth_events(id,user_id,event_type,created_at) VALUES(?,?,?,?)').run(
      id,
      userId,
      type,
      at,
    );
  },
  activity() {
    const batches = db.prepare(
      `SELECT id, 'batch' AS kind, created_at AS at, record_json FROM input_batches
       UNION ALL SELECT id, 'batch' AS kind, created_at AS at, record_json FROM produce_batches`,
    ).all().map((row) => ({ id: row.id, batch: row.id, label: 'Batch created', at: row.at, record: json(row.record_json) }));
    const events = db.prepare('SELECT * FROM batch_events ORDER BY created_at DESC').all().map((row) => ({
      id: row.id,
      batch: row.batch_id,
      label: row.event_type.replaceAll('_', ' '),
      at: row.created_at,
      ...json(row.event_json),
    }));
    const chains = db.prepare('SELECT entity_id,tx_hash,block_number,created_at FROM chain_records ORDER BY created_at DESC').all();
    const txByEntity = new Map(chains.map((row) => [row.entity_id, row]));
    return [...batches, ...events].map((item) => {
      const chain = txByEntity.get(item.id);
      return chain
        ? { ...item, txHash: chain.tx_hash, blockNumber: chain.block_number }
        : item;
    }).sort((a, b) => b.at.localeCompare(a.at));
  },
  notifications(userId) {
    const rows = db.prepare('SELECT notification_id, read FROM notifications WHERE user_id = ?').all(userId);
    return rows.map((row) => ({ id: row.notification_id, read: Boolean(row.read) }));
  },
  setNotificationRead(userId, notificationId) {
    db.prepare(
      `INSERT INTO notifications(user_id,notification_id,read) VALUES(?,?,1)
       ON CONFLICT(user_id,notification_id) DO UPDATE SET read=1`,
    ).run(userId, notificationId);
  },
};
