import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import bcrypt from 'bcryptjs';
import { evaluateReceipt } from '../src/utils/receiptRule.js';
import { hashRecord } from '../src/chain/hash.js';
import { simulateWrite } from '../src/chain/simulatedChain.js';
import { assertSafeDataMutation } from '../src/db/safety.js';

assertSafeDataMutation('backend tests');
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'srot-chain-test-'));
process.env.SROT_DB_PATH = path.join(tempDir, 'test.db');
process.env.SROT_JWT_SECRET = 'test-secret-with-at-least-thirty-two-characters';
process.env.SROT_CORS_ORIGIN = 'http://localhost:5173';

let db;
let usersRepo;
let app;
let isBatchParty;
let server;
let baseUrl;

before(async () => {
  ({ db } = await import('../src/db/connection.js'));
  const migration = fs.readFileSync(new URL('../src/db/migrations/001_init.sql', import.meta.url), 'utf8');
  db.exec(migration);
  ({ usersRepo } = await import('../src/repositories/users.repo.js'));
  ({ isBatchParty } = await import('../src/services/ledger.service.js'));
  const passwordHash = await bcrypt.hash('DemoPass123', 4);
  const roles = ['farmer', 'distributor', 'transporter', 'factory', 'admin'];
  for (const role of roles) {
    usersRepo.insert({
      id: `test-${role}`,
      name: `Test ${role}`,
      email: `${role}@srot-chain.in`,
      passwordHash,
      role,
      status: 'approved',
      phone: '',
      region: 'Test',
      meta: {},
      createdAt: new Date().toISOString(),
    });
  }
  ({ createApp: app } = await import('../src/app.js'));
  const instance = app();
  server = instance.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server?.close();
  db?.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

async function request(method, url, token, body, idempotencyKey) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;
  const response = await fetch(`${baseUrl}${url}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json();
  return { response, payload };
}

async function login(role) {
  const { response, payload } = await request('POST', '/api/auth/login', null, {
    email: `${role}@srot-chain.in`,
    password: 'DemoPass123',
  });
  assert.equal(response.status, 200);
  return payload.accessToken;
}

test('receipt mismatch uses strict greater-than-five-percent threshold', () => {
  assert.equal(evaluateReceipt(100, 105).mismatch, false);
  assert.equal(evaluateReceipt(100, 105.0001).mismatch, true);
  assert.equal(evaluateReceipt(100, 95).mismatch, false);
  assert.equal(evaluateReceipt(100, 94.9999).mismatch, true);
});

test('simulated chain output is deterministic from canonical record content', () => {
  const recordA = { b: 2, a: { y: 1, x: true } };
  const recordB = { a: { x: true, y: 1 }, b: 2 };
  assert.equal(hashRecord(recordA), hashRecord(recordB));
  assert.deepEqual(
    (({ txHash, blockNumber, contractAddress }) => ({ txHash, blockNumber, contractAddress }))(
      simulateWrite({ entityType: 'test', entityId: 'fixed', record: recordA }),
    ),
    (({ txHash, blockNumber, contractAddress }) => ({ txHash, blockNumber, contractAddress }))(
      simulateWrite({ entityType: 'test', entityId: 'fixed', record: recordB }),
    ),
  );
});

test('role permission matrix follows batch-party ownership', () => {
  const inputBatch = {
    farmer: 'test-farmer',
    distributor: 'test-distributor',
    transporter: 'test-transporter',
  };
  const produceBatch = { farmer: 'test-farmer', dest: 'test-factory', crop: 'Wheat', transporter: 'test-transporter' };
  for (const role of ['farmer', 'distributor', 'transporter', 'factory', 'admin']) {
    assert.equal(
      isBatchParty(inputBatch, { id: `test-${role}`, role }),
      ['farmer', 'distributor', 'transporter', 'admin'].includes(role),
    );
    assert.equal(
      isBatchParty(produceBatch, { id: `test-${role}`, role }),
      ['farmer', 'factory', 'admin'].includes(role) || (role === 'transporter' && produceBatch.transporter === 'test-transporter'),
    );
  }
  assert.equal(isBatchParty(inputBatch, { id: 'outside-user', role: 'farmer' }), false);
});

test('auth, role permission, input immutability, produce receipt and dispute transitions', async () => {
  const distributorToken = await login('distributor');
  const transporterToken = await login('transporter');
  const farmerToken = await login('farmer');
  const factoryToken = await login('factory');
  const adminToken = await login('admin');

  const created = await request(
    'POST',
    '/api/input-batches',
    distributorToken,
    { product: 'Demo fertilizer', qty: 100, unit: 'kg' },
    'input-create-test-1',
  );
  assert.equal(created.response.status, 201);
  const inputId = created.payload.id;
  const duplicate = await request(
    'POST',
    '/api/input-batches',
    distributorToken,
    { product: 'Demo fertilizer', qty: 100, unit: 'kg' },
    'input-create-test-1',
  );
  assert.equal(duplicate.payload.id, inputId);
  const assigned = await request('POST', `/api/input-batches/${inputId}/assign`, distributorToken, {
    farmerId: 'test-farmer',
    transporterId: 'test-transporter',
    qtyAssigned: 100,
  });
  assert.equal(assigned.response.status, 200);

  const deniedRead = await request('GET', `/api/input-batches/${inputId}`, factoryToken);
  assert.equal(deniedRead.response.status, 403);

  const gps = { lat: 18.52, lng: 73.85, accuracy: 10, source: 'manual' };
  const pickup = await request(
    'POST',
    '/api/checkpoints/scan',
    transporterToken,
    { batchId: inputId, batchType: 'input', type: 'pickup', gps },
    'input-pickup-test',
  );
  assert.equal(pickup.response.status, 201);
  const ping = await request('POST', `/api/checkpoints/${inputId}/ping`, transporterToken, { gps }, 'input-ping-test');
  assert.equal(ping.response.status, 201);
  const delivery = await request(
    'POST',
    '/api/checkpoints/scan',
    transporterToken,
    { batchId: inputId, batchType: 'input', type: 'delivery', gps, photo: { hash: 'sha256-demo' } },
    'input-delivery-test',
  );
  assert.equal(delivery.response.status, 201);

  const receipt = await request('POST', `/api/input-batches/${inputId}/confirm-receipt`, farmerToken, {
    qtyReceived: 100,
    note: 'Received in good condition.',
  }, 'input-receipt-test');
  assert.equal(receipt.response.status, 200);
  assert.equal(receipt.payload.mismatch, false);
  const repeatedReceipt = await request('POST', `/api/input-batches/${inputId}/confirm-receipt`, farmerToken, {
    qtyReceived: 100,
    note: 'Received in good condition.',
  }, 'input-receipt-test');
  assert.equal(repeatedReceipt.payload.receipt.id, receipt.payload.receipt.id);

  const dispatchedBatch = db.prepare('SELECT status FROM input_batches WHERE id = ?').get(inputId);
  assert.equal(dispatchedBatch.status, 'dispatched');
  assert.throws(() => db.prepare('UPDATE input_batches SET status = ? WHERE id = ?').run('changed', inputId));
  assert.throws(() => db.prepare('DELETE FROM input_batches WHERE id = ?').run(inputId));
  assert.throws(() => db.prepare('UPDATE checkpoints SET checkpoint_type = ? WHERE id = ?').run('transit', pickup.payload.id));
  assert.throws(() => db.prepare('DELETE FROM checkpoints WHERE id = ?').run(pickup.payload.id));
  assert.throws(() => db.prepare('UPDATE gps_pings SET created_at = ? WHERE batch_id = ?').run('bad', inputId));
  assert.throws(() => db.prepare('DELETE FROM gps_pings WHERE batch_id = ?').run(inputId));
  assert.throws(() => db.prepare('DELETE FROM receipts WHERE batch_id = ?').run(inputId));
  assert.throws(() => db.prepare('UPDATE receipts SET created_at = ? WHERE batch_id = ?').run('bad', inputId));
  assert.throws(() => db.prepare('UPDATE chain_records SET network = ?').run('other'));
  assert.throws(() => db.prepare('DELETE FROM chain_records').run());

  const produce = await request(
    'POST',
    '/api/produce-batches',
    farmerToken,
    { crop: 'Wheat', declared: 100, unit: 'kg', grade: 'A', dest: 'test-factory' },
    'produce-create-test-1',
  );
  assert.equal(produce.response.status, 201);
  const produceId = produce.payload.id;
  assert.equal(isBatchParty(produce.payload, { id: 'test-transporter', role: 'transporter' }), false);
  const unassignedRead = await request('GET', `/api/produce-batches/${produceId}`, transporterToken);
  assert.equal(unassignedRead.response.status, 403);
  for (const [type, key] of [['pickup', 'produce-pickup-test'], ['transit', 'produce-transit-test'], ['delivery', 'produce-delivery-test']]) {
    const scanned = await request('POST', '/api/checkpoints/scan', transporterToken, {
      batchId: produceId,
      batchType: 'produce',
      type,
      gps,
      ...(type === 'delivery' ? { photo: { hash: 'delivery-proof' } } : {}),
    }, key);
    assert.equal(scanned.response.status, 201);
    if (type === 'pickup') {
      const assignedRead = await request('GET', `/api/produce-batches/${produceId}`, transporterToken);
      assert.equal(assignedRead.response.status, 200);
      assert.equal(assignedRead.payload.transporter, 'test-transporter');
    }
  }
  const exactThreshold = await request('POST', `/api/produce-batches/${produceId}/receive`, factoryToken, {
    qtyReceived: 105,
    gradeReceived: 'A',
    agreedRate: 40,
  }, 'produce-receive-test-1');
  assert.equal(exactThreshold.response.status, 200);
  assert.equal(exactThreshold.payload.mismatch, false);
  assert.equal(exactThreshold.payload.payment.status, 'pending');
  const gradingId = db.prepare('SELECT id FROM grading_records WHERE batch_id = ?').get(produceId).id;
  const paymentId = exactThreshold.payload.payment.id;
  assert.throws(() => db.prepare('UPDATE grading_records SET created_at = ? WHERE id = ?').run('bad', gradingId));
  assert.throws(() => db.prepare('DELETE FROM grading_records WHERE id = ?').run(gradingId));
  assert.throws(() => db.prepare('UPDATE payments SET status = ? WHERE id = ?').run('paid', paymentId));
  assert.throws(() => db.prepare('DELETE FROM payments WHERE id = ?').run(paymentId));

  const overThreshold = await request(
    'POST',
    '/api/produce-batches',
    farmerToken,
    { crop: 'Wheat', declared: 100, unit: 'kg', grade: 'A', dest: 'test-factory' },
    'produce-create-test-2',
  );
  const secondId = overThreshold.payload.id;
  for (const [type, key] of [['pickup', 'produce2-pickup-test'], ['transit', 'produce2-transit-test'], ['delivery', 'produce2-delivery-test']]) {
    const scanned = await request('POST', '/api/checkpoints/scan', transporterToken, {
      batchId: secondId,
      batchType: 'produce',
      type,
      gps,
      ...(type === 'delivery' ? { photo: { hash: 'delivery-proof-2' } } : {}),
    }, key);
    assert.equal(scanned.response.status, 201);
  }
  const over = await request('POST', `/api/produce-batches/${secondId}/receive`, factoryToken, {
    qtyReceived: 105.01,
    gradeReceived: 'A',
  }, 'produce-receive-test-2');
  assert.equal(over.response.status, 200);
  assert.equal(over.payload.mismatch, true);
  assert.equal(over.payload.dispute.status, 'open');
  assert.throws(() => db.prepare('UPDATE disputes SET status = ? WHERE id = ?').run('resolved', over.payload.dispute.id));
  assert.throws(() => db.prepare('DELETE FROM disputes WHERE id = ?').run(over.payload.dispute.id));
  assert.throws(() => db.prepare('UPDATE batch_events SET event_type = ?').run('rewritten'));
  assert.throws(() => db.prepare('DELETE FROM batch_events').run());

  const disputeReview = await request('GET', `/api/disputes/${over.payload.dispute.id}/review`, adminToken);
  assert.equal(disputeReview.response.status, 200);
  assert.equal(disputeReview.payload.farmer.id, 'test-farmer');
  const resolved = await request('POST', `/api/disputes/${over.payload.dispute.id}/resolve`, adminToken, {
    notes: 'Reviewed both immutable records and supporting delivery evidence.',
    outcome: 'upheld',
  });
  assert.equal(resolved.response.status, 200);
  assert.equal(resolved.payload.status, 'resolved');
  assert.throws(() => db.prepare('UPDATE dispute_resolution_notes SET notes = ? WHERE dispute_id = ?').run('edited', over.payload.dispute.id));
  assert.throws(() => db.prepare('DELETE FROM dispute_resolution_notes WHERE dispute_id = ?').run(over.payload.dispute.id));

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'ok');

  for (const method of ['PUT', 'PATCH', 'DELETE']) {
    const response = await request(method, `/api/input-batches/${inputId}`, adminToken, { status: 'edited' });
    assert.ok([404, 405].includes(response.response.status));
  }
});
