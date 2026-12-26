import { z } from 'zod';
import { ledgerRepo } from '../repositories/ledger.repo.js';
import { usersRepo } from '../repositories/users.repo.js';
import { recordLedgerWrite, chainFields } from '../chain/index.js';
import { ApiError, forbidden, notFound } from '../utils/errors.js';
import { newId } from '../utils/ids.js';
import { nowIso } from '../utils/time.js';
import { fromPaise, toPaise } from '../utils/money.js';
import { evaluateReceipt } from '../utils/receiptRule.js';
import { hashRecord } from '../chain/hash.js';

const quantitySchema = z.coerce.number().positive().finite();
const checkpointSequence = {
  input: ['pickup', 'delivery'],
  produce: ['pickup', 'transit', 'delivery'],
};

function latestStatus(batch, type) {
  const events = ledgerRepo.events(batch.id);
  if (type === 'input') return batch.status;
  return events.reduce((status, event) => event.status || status, 'created');
}

function publicLocation(gps) {
  if (!gps) return null;
  const lat = Number(gps.lat);
  const lng = Number(gps.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat: Number(lat.toFixed(2)), lng: Number(lng.toFixed(2)) };
}

export function getBatch(type, id) {
  const batch = type === 'input' ? ledgerRepo.getInput(id) : ledgerRepo.getProduce(id);
  if (!batch) throw notFound('Batch not found.');
  const events = ledgerRepo.events(id);
  const projection = events.reduce(
    (current, event) => ({
      ...current,
      ...event.batchUpdates,
      status: event.status || current.status,
    }),
    { ...batch, status: latestStatus(batch, type), txHash: chainFields(id)?.txHash || null },
  );
  const ledgerEvent = events
    .map((event) => event.checkpoint || event.receipt || event.payment)
    .filter(Boolean)
    .at(-1);
  const txHash = ledgerEvent?.txHash || projection.txHash || null;
  const blockNumber = ledgerEvent?.blockNumber || projection.blockNumber || null;
  return {
    ...projection,
    txHash,
    blockNumber,
    tx: txHash ? { hash: txHash, block: blockNumber, at: ledgerEvent?.at || projection.createdAt } : null,
  };
}

export function isBatchParty(batch, user) {
  if (user.role === 'admin') return true;
  if (user.role === 'farmer') return batch.farmer === user.id;
  if (user.role === 'distributor') return batch.distributor === user.id || batch.assignedBy === user.id;
  if (user.role === 'transporter') return batch.transporter === user.id;
  if (user.role === 'factory') return batch.dest === user.id;
  return false;
}

export function requireBatchAccess(batch, user) {
  if (!isBatchParty(batch, user)) throw forbidden('You cannot view this batch.');
}

function requestKey(req) {
  const key = req.get('idempotency-key')?.trim();
  if (!key || key.length > 128) throw new ApiError(400, 'A valid Idempotency-Key header is required.');
  return key;
}

export function idempotentRequest(req, scope, work) {
  const key = requestKey(req);
  const fullScope = `${req.user.id}:${scope}`;
  const cached = ledgerRepo.findIdempotent(fullScope, key);
  if (cached) return cached;
  return ledgerRepo.transaction(() => {
    const result = work();
    ledgerRepo.saveIdempotent(fullScope, key, result, nowIso());
    return result;
  });
}

function withChain(entityType, entityId, record) {
  const chain = recordLedgerWrite(entityType, entityId, record);
  return {
    ...record,
    ...chain,
    block: chain.blockNumber,
    tx: { hash: chain.txHash, block: chain.blockNumber, at: record.at || record.createdAt },
  };
}

export function listBatches(type, user) {
  const batches = (type === 'input' ? ledgerRepo.listInputs() : ledgerRepo.listProduce()).map((batch) =>
    getBatch(type, batch.id),
  );
  if (user.role === 'admin') return batches;
  if (type === 'input' && user.role === 'distributor') return batches.filter((batch) => batch.distributor === user.id);
  return batches.filter((batch) => isBatchParty(batch, user));
}

export function createBatch(type, user, payload, req) {
  return idempotentRequest(req, `${type}-create`, () => {
    const at = nowIso();
    const id = newId(type === 'input' ? 'IB' : 'PB');
    let batch;
    if (type === 'input') {
      if (user.role !== 'distributor') throw forbidden();
      const qty = quantitySchema.parse(payload.qty);
      batch = withChain('input_batch', id, {
        id,
        product: z.string().trim().min(1).max(100).parse(payload.product),
        type: payload.type || 'Fertilizer',
        cert: payload.cert || '',
        qty,
        unit: payload.unit || 'kg',
        mfg: payload.mfg || '',
        exp: payload.exp || '',
        farmer: payload.farmer || null,
        distributor: user.id,
        status: 'created',
        createdAt: at,
        farmerQty: qty,
        mismatch: false,
      });
      if (batch.farmer) {
        const farmer = usersRepo.findById(batch.farmer);
        if (farmer?.role !== 'farmer' || farmer.status !== 'approved') throw notFound('Farmer not found.');
      }
    } else {
      if (user.role !== 'farmer') throw forbidden();
      const declared = quantitySchema.parse(payload.declared ?? payload.qty);
      const factory = usersRepo.findById(payload.dest);
      if (factory?.role !== 'factory' || factory.status !== 'approved') throw notFound('Factory not found.');
      batch = withChain('produce_batch', id, {
        id,
        farmer: user.id,
        crop: z.string().trim().min(1).max(100).parse(payload.crop),
        qty: declared,
        declared,
        unit: payload.unit || 'kg',
        grade: payload.grade || 'A',
        declaredGrade: payload.grade || 'A',
        dest: payload.dest || null,
        pickup: payload.pickup || null,
        status: 'created',
        createdAt: at,
        qrPayload: JSON.stringify({ batchId: id, batchType: 'produce' }),
      });
    }
    ledgerRepo.insertBatch(type, batch, user.id, requestKey(req));
    ledgerRepo.addEvent({
      id: newId('event'),
      batchId: id,
      batchType: type,
      eventType: 'created',
      actorId: user.id,
      payload: { label: `${type === 'input' ? 'Input' : 'Produce'} batch created`, status: 'created' },
      createdAt: at,
    });
    return batch;
  });
}

export function assignInput(user, id, payload) {
  if (user.role !== 'distributor') throw forbidden();
  return ledgerRepo.transaction(() => {
    const batch = getBatch('input', id);
    if (batch.distributor !== user.id) throw forbidden('You cannot assign this input batch.');
    if (batch.status !== 'created') throw new ApiError(409, 'Only a created batch can be assigned.');
    const farmer = usersRepo.findById(payload.farmerId);
    const transporter = usersRepo.findById(payload.transporterId);
    if (farmer?.role !== 'farmer' || farmer.status !== 'approved') throw notFound('Farmer not found.');
    if (transporter?.role !== 'transporter' || transporter.status !== 'approved')
      throw notFound('Verified transporter not found.');
    const assignedQty = quantitySchema.parse(payload.qtyAssigned);
    if (assignedQty > batch.qty) throw new ApiError(422, 'Assigned quantity cannot exceed the available quantity.');
    const at = nowIso();
    const updated = withChain('input_dispatch', id, {
      ...batch,
      farmer: farmer.id,
      transporter: transporter.id,
      assignedBy: user.id,
      assignedQty,
      assignedAt: at,
      status: 'dispatched',
    });
    ledgerRepo.dispatchInput(id, updated);
    ledgerRepo.addEvent({
      id: newId('event'),
      batchId: id,
      batchType: 'input',
      eventType: 'dispatched',
      actorId: user.id,
      payload: { label: 'Input batch dispatched', status: 'dispatched', batchUpdates: updated },
      createdAt: at,
    });
    return updated;
  });
}

export function scanCheckpoint(user, payload, req) {
  if (user.role !== 'transporter') throw forbidden();
  return idempotentRequest(req, `checkpoint:${payload.batchId}:${payload.type}`, () => {
    const type = payload.batchType;
    const batch = getBatch(type, payload.batchId);
    if (type === 'input' && batch.transporter !== user.id) throw forbidden('This batch is not assigned to you.');
    if (type === 'produce' && batch.transporter && batch.transporter !== user.id) {
      throw forbidden('This produce batch is assigned to another transporter.');
    }
    if (type === 'produce' && payload.type !== 'pickup' && batch.transporter !== user.id) {
      throw forbidden('Scan pickup before scanning this produce batch.');
    }
    const sequence = checkpointSequence[type];
    const current = ledgerRepo.checkpoints(batch.id).map((entry) => entry.type);
    const expected = sequence[current.length];
    if (payload.type !== expected) throw new ApiError(409, `Expected ${expected || 'no further checkpoint'} checkpoint.`);
    if (current.length === 0 && type === 'input' && batch.status !== 'dispatched') {
      throw new ApiError(409, 'Input batch must be dispatched before pickup.');
    }
    if (current.length === 0 && type === 'produce' && batch.status !== 'created') {
      throw new ApiError(409, 'Produce batch must be created before pickup.');
    }
    if (payload.type === 'delivery' && !payload.photo?.hash) {
      throw new ApiError(422, 'Photo evidence is required for delivery.');
    }
    const at = nowIso();
    const checkpointId = newId('CP');
    const nextStatus =
      payload.type === 'delivery'
        ? 'delivered'
        : payload.type === 'transit'
          ? 'in_transit'
          : type === 'produce'
            ? 'picked_up'
            : 'in_transit';
    const record = withChain('checkpoint', checkpointId, {
      id: checkpointId,
      batch: batch.id,
      batchType: type,
      type: payload.type,
      at,
      gps: { ...payload.gps, source: payload.gps.source || 'manual' },
      transporter: user.id,
      status: nextStatus,
    });
    ledgerRepo.addCheckpoint({
      id: checkpointId,
      batchId: batch.id,
      batchType: type,
      transporterId: user.id,
      type: payload.type,
      record,
      idempotencyKey: `${user.id}:${batch.id}:${payload.type}:${requestKey(req)}`,
    });
    ledgerRepo.addEvent({
      id: newId('event'),
      batchId: batch.id,
      batchType: type,
      eventType: `checkpoint_${payload.type}`,
      actorId: user.id,
      payload: {
        label: `${payload.type} checkpoint`,
        status: record.status,
        checkpoint: record,
        ...(type === 'produce' && payload.type === 'pickup' ? { batchUpdates: { transporter: user.id } } : {}),
      },
      createdAt: at,
    });
    return record;
  });
}

export function pingLocation(user, batchId, gps, req) {
  if (user.role !== 'transporter') throw forbidden();
  return idempotentRequest(req, `gps-ping:${batchId}`, () => {
    const batch = ledgerRepo.getInput(batchId)
      ? getBatch('input', batchId)
      : getBatch('produce', batchId);
    if (batch.transporter !== user.id) throw forbidden('This batch is not assigned to you.');
    if (!['picked_up', 'in_transit'].includes(batch.status)) {
      throw new ApiError(409, 'GPS pings are only accepted for active deliveries.');
    }
    const at = nowIso();
    const id = newId('GPS');
    const record = { id, batch: batchId, at, gps, simulated: false };
    ledgerRepo.addPing({ id, batchId, transporterId: user.id, record });
    Object.assign(record, recordLedgerWrite('gps_ping', id, record));
    return record;
  });
}

export function createPayment(user, payload, req) {
  if (user.role !== 'factory') throw forbidden();
  return idempotentRequest(req, `payment-create:${payload.batchId}`, () => {
    const batch = getBatch('produce', payload.batchId);
    if (batch.dest !== user.id) throw forbidden('This batch belongs to another factory.');
    if (batch.status !== 'received') throw new ApiError(409, 'Payment can only be created after receipt.');
    if (ledgerRepo.payments(batch.id).length) throw new ApiError(409, 'A payment entry already exists for this batch.');
    const amount = Number(payload.amount);
    const rate = Number(payload.rate) || amount / batch.qty;
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(rate) || rate <= 0) {
      throw new ApiError(422, 'Payment amount and agreed rate must be greater than zero.');
    }
    if (toPaise(Number(batch.qty) * rate) !== toPaise(amount)) {
      throw new ApiError(422, 'Payment amount must equal received quantity multiplied by the agreed rate.');
    }
    const at = nowIso();
    const id = newId('P');
    const payment = withChain('payment', id, {
      id,
      batch: batch.id,
      farmer: batch.farmer,
      factory: user.id,
      amount,
      amountPaise: toPaise(amount),
      rate,
      rateSource: 'Agmarknet reference',
      status: 'pending',
      at: null,
      createdAt: at,
    });
    ledgerRepo.addPayment({
      id,
      batchId: batch.id,
      farmerId: batch.farmer,
      factoryId: user.id,
      amountPaise: payment.amountPaise,
      status: 'pending',
      record: payment,
      createdAt: at,
    });
    return payment;
  });
}

export function confirmInputReceipt(user, id, payload, req) {
  if (user.role !== 'farmer') throw forbidden();
  return idempotentRequest(req, `input-receipt:${id}`, () => {
    const batch = getBatch('input', id);
    if (batch.farmer !== user.id) throw forbidden('This input batch is assigned to another farmer.');
    if (batch.status !== 'delivered') throw new ApiError(409, 'Confirm receipt after the delivery scan.');
    const qtyReceived = quantitySchema.parse(payload.qtyReceived);
    const declared = Number(batch.assignedQty || batch.qty);
    const evaluation = evaluateReceipt(declared, qtyReceived);
    const { diffPct, mismatch } = evaluation;
    const at = nowIso();
    const receiptId = newId('RCPT');
    const receipt = withChain('receipt', receiptId, {
      id: receiptId,
      batch: id,
      batchType: 'input',
      farmer: user.id,
      qtyReceived,
      note: String(payload.note || '').trim(),
      mismatch,
      diffPct,
      at,
      signedBy: user.id,
    });
    ledgerRepo.addReceipt({ id: receiptId, batchId: id, batchType: 'input', actorId: user.id, record: receipt, at });
    ledgerRepo.addEvent({
      id: newId('event'),
      batchId: id,
      batchType: 'input',
      eventType: 'receipt_confirmed',
      actorId: user.id,
      payload: { label: 'Farmer receipt confirmed', status: 'confirmed', receipt },
      createdAt: at,
    });
    if (mismatch) openAutomaticDispute(batch, user, receipt, at);
    return {
      batch: {
        ...batch,
        status: 'confirmed',
        farmerQty: qtyReceived,
        mismatch,
        diffPct,
        txHash: receipt.txHash,
        blockNumber: receipt.blockNumber,
        tx: receipt.tx,
      },
      receipt,
      mismatch,
    };
  });
}

function openAutomaticDispute(batch, actor, receipt, at) {
  const id = newId('D');
  const dispute = withChain('dispute', id, {
    id,
    batch: batch.id,
    raisedBy: actor.id,
    against: actor.role === 'factory' ? batch.farmer : batch.distributor,
    status: 'open',
    raisedAt: at,
    category: 'quantity',
    reason: `Received quantity differs by ${Math.abs(receipt.diffPct).toFixed(2)}% from declared quantity.`,
  });
  ledgerRepo.addDispute({
    id,
    batchId: batch.id,
    raisedBy: actor.id,
    against: dispute.against,
    record: dispute,
    createdAt: at,
  });
  return dispute;
}

export function receiveProduce(user, id, payload, req) {
  if (user.role !== 'factory') throw forbidden();
  return idempotentRequest(req, `produce-receipt:${id}`, () => {
    const batch = getBatch('produce', id);
    if (batch.dest !== user.id) throw forbidden('This batch is assigned to another factory.');
    if (batch.status !== 'delivered') throw new ApiError(409, 'Only delivered batches can be received.');
    const qtyReceived = quantitySchema.parse(payload.qtyReceived);
    const gradeReceived = z.enum(['A', 'B', 'C']).parse(payload.gradeReceived);
    const declared = Number(batch.declared || batch.qty);
    const evaluation = evaluateReceipt(declared, qtyReceived);
    const { diffPct, mismatch } = evaluation;
    const at = nowIso();
    const receiptId = newId('RCPT');
    const receipt = withChain('receipt', receiptId, {
      id: receiptId,
      batch: id,
      batchType: 'produce',
      factory: user.id,
      qtyReceived,
      gradeReceived,
      mismatch,
      diffPct,
      at,
      signedBy: user.id,
    });
    ledgerRepo.addReceipt({ id: receiptId, batchId: id, batchType: 'produce', actorId: user.id, record: receipt, at });
    const gradingId = newId('grade');
    const grading = { id: gradingId, batch: id, grade: gradeReceived, at };
    Object.assign(grading, recordLedgerWrite('grading', gradingId, grading));
    ledgerRepo.addGrading({ id: gradingId, batchId: id, factoryId: user.id, record: grading });
    ledgerRepo.addEvent({
      id: newId('event'),
      batchId: id,
      batchType: 'produce',
      eventType: 'produce_received',
      actorId: user.id,
      payload: { label: 'Factory receipt recorded', status: mismatch ? 'disputed' : 'received', receipt, batchUpdates: { qty: qtyReceived, grade: gradeReceived } },
      createdAt: at,
    });
    let dispute = null;
    let payment = null;
    if (mismatch) {
      dispute = openAutomaticDispute(batch, user, receipt, at);
    } else {
      const rate = Number(payload.agreedRate) || 40;
      const amount = Math.round(qtyReceived * rate * 100) / 100;
      const paymentId = newId('P');
      payment = withChain('payment', paymentId, {
        id: paymentId,
        batch: id,
        farmer: batch.farmer,
        factory: user.id,
        amount,
        amountPaise: toPaise(amount),
        rate,
        rateSource: 'Agmarknet reference',
        status: 'pending',
        at: null,
        createdAt: at,
      });
      ledgerRepo.addPayment({
        id: paymentId,
        batchId: id,
        farmerId: batch.farmer,
        factoryId: user.id,
        amountPaise: toPaise(amount),
        status: 'pending',
        record: payment,
        createdAt: at,
      });
    }
    return {
      receipt,
      batch: {
        ...batch,
        status: mismatch ? 'disputed' : 'received',
        qty: qtyReceived,
        grade: gradeReceived,
        txHash: receipt.txHash,
        blockNumber: receipt.blockNumber,
        tx: receipt.tx,
      },
      mismatch,
      evaluation: { diffPct, direction: evaluation.direction },
      gradeDowngrade: false,
      dispute,
      payment,
    };
  });
}

export function getPayments(user) {
  const rows = ledgerRepo.payments();
  if (user.role === 'admin') return rows;
  if (user.role !== 'farmer' && user.role !== 'factory') throw forbidden('You cannot view payments.');
  return rows.filter((item) => item[user.role] === user.id);
}

export function markPaymentPaid(user, id, payload, req) {
  if (user.role !== 'factory') throw forbidden();
  return idempotentRequest(req, `payment-paid:${id}`, () => {
    const old = ledgerRepo.payments().find((item) => item.id === id);
    if (!old) throw notFound('Payment not found.');
    if (old.factory !== user.id) throw forbidden('This payment belongs to another factory.');
    if (old.status !== 'pending') throw new ApiError(409, 'Only pending payments can be marked paid.');
    if (ledgerRepo.disputes().some((item) => item.batch === old.batch && item.status === 'open')) {
      throw new ApiError(409, 'Payment cannot be released while this batch has an open dispute.');
    }
    if (!String(payload.reference || '').trim()) throw new ApiError(422, 'Enter a payment reference (UTR or cheque number).');
    const paidAt = nowIso();
    const paid = withChain('payment_paid', id, { ...old, status: 'paid', reference: payload.reference.trim(), at: paidAt });
    ledgerRepo.addEvent({
      id: newId('event'),
      batchId: old.batch,
      batchType: 'produce',
      eventType: 'payment_paid',
      actorId: user.id,
      payload: { label: 'Payment marked paid', status: 'paid', payment: paid },
      createdAt: paidAt,
    });
    return paid;
  });
}

export function verifyBatch(batchId) {
  const type = ledgerRepo.getInput(batchId) ? 'input' : 'produce';
  const batch = getBatch(type, batchId);
  const receipt = ledgerRepo.receipt(batchId);
  const payments = ledgerRepo.payments(batchId);
  const disputes = ledgerRepo.disputes().filter((item) => item.batch === batchId);
  const checkpoints = ledgerRepo.checkpoints(batchId);
  const relatedChainIds = [
    batchId,
    ...checkpoints.map((item) => item.id),
    ...(receipt ? [receipt.id] : []),
    ...payments.map((item) => item.id),
    ...disputes.map((item) => item.id),
  ];
  const chainRecords = relatedChainIds.flatMap((id) => ledgerRepo.chainRecords(id));
  const firstBatchRecord = ledgerRepo.chainRecords(batchId)[0];
  const currentPublicRecord = {
    id: batch.id,
    batchType: type,
    item: batch.product || batch.crop || '',
    declaredQuantity: Number(batch.assignedQty ?? batch.declared ?? batch.qty),
    unit: batch.unit || '',
    declaredGrade: batch.declaredGrade || batch.grade || '',
  };
  const onChainRecord = firstBatchRecord?.record_json
    ? JSON.parse(firstBatchRecord.record_json)
    : currentPublicRecord;
  const publicRecord = {
    id: onChainRecord.id,
    batchType: onChainRecord.batchType,
    item: onChainRecord.product || onChainRecord.crop || onChainRecord.item || '',
    declaredQuantity: Number(onChainRecord.assignedQty ?? onChainRecord.declared ?? onChainRecord.qty ?? onChainRecord.declaredQuantity),
    unit: onChainRecord.unit || '',
    declaredGrade: onChainRecord.declaredGrade || onChainRecord.grade || '',
  };
  const latestBatchChain = ledgerRepo.chainRecords(batchId).at(-1);
  const safeReceipt = receipt
    ? {
        id: receipt.id,
        batch: receipt.batch,
        qtyReceived: receipt.qtyReceived,
        gradeReceived: receipt.gradeReceived,
        mismatch: receipt.mismatch,
        at: receipt.at,
        ...chainFields(receipt.id),
      }
    : null;
  const safePayments = payments.map((item) => ({
    id: item.id,
    batch: item.batch,
    amount: item.amount,
    status: item.status,
    at: item.at,
    ...chainFields(item.id),
  }));
  const safeDispute = disputes[0]
    ? {
        id: disputes[0].id,
        batch: disputes[0].batch,
        category: disputes[0].category,
        status: disputes[0].status,
        raisedAt: disputes[0].raisedAt,
        ...chainFields(disputes[0].id),
      }
    : null;
  const latestPing = ledgerRepo.pings(batchId).at(-1);
  return {
    batch: {
      id: batch.id,
      status: batch.status,
      crop: batch.crop,
      product: batch.product,
      qty: batch.qty,
      declared: batch.declared,
      unit: batch.unit,
      grade: batch.grade,
      createdAt: batch.createdAt,
      ...chainFields(batchId),
    },
    batchType: type,
    checkpoints: checkpoints.map((item) => ({
      id: item.id,
      type: item.type,
      at: item.at,
      gps: publicLocation(item.gps),
      ...chainFields(item.id),
    })),
    receipt: safeReceipt,
    payment: safePayments.at(-1) || null,
    dispute: safeDispute,
    events: ledgerRepo.events(batchId).map(({ id, type: eventType, at, label, status }) => ({ id, type: eventType, at, label, status })),
    chainRecords: chainRecords.map((record) => ({
      txHash: record.tx_hash,
      blockNumber: record.block_number,
      contractAddress: record.contract_address,
      network: record.network,
      explorerUrl: record.explorer_url,
      simulated: true,
    })),
    onChainRecord: publicRecord,
    onChainHash: firstBatchRecord?.record_hash || '',
    computedHash: latestBatchChain?.record_hash || hashRecord(currentPublicRecord),
    differingFields: [],
    latestPing: latestPing
      ? { ...latestPing, gps: publicLocation(latestPing.gps) }
      : null,
  };
}

export function routeForBatch(batchId, user) {
  const batch = ledgerRepo.getInput(batchId)
    ? getBatch('input', batchId)
    : getBatch('produce', batchId);
  requireBatchAccess(batch, user);
  return { batchId, checkpoints: ledgerRepo.checkpoints(batchId), gpsPings: ledgerRepo.pings(batchId) };
}

export function paymentAmountFromPaise(paise) {
  return fromPaise(paise);
}

export { requestKey };
