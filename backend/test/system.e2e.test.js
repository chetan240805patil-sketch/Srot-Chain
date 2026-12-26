import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { assertSafeDataMutation } from '../src/db/safety.js';

assertSafeDataMutation('system e2e tests');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'srot-chain-e2e-'));
process.env.SROT_DB_PATH = path.join(tempDir, 'system.db');
process.env.SROT_JWT_SECRET = 'system-test-secret-with-at-least-thirty-two-characters';
process.env.SROT_CORS_ORIGIN = 'http://localhost:5173';

let db;
let server;
let baseUrl;
const tokens = {};

before(async () => {
  const migration = fs.readFileSync(
    new URL('../src/db/migrations/001_init.sql', import.meta.url),
    'utf8',
  );
  const connection = await import('../src/db/connection.js');
  db = connection.db;
  db.exec(migration);
  await import('../src/db/seed.js');

  const { createApp } = await import('../src/app.js');
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;

  for (const role of ['admin', 'farmer', 'distributor', 'transporter', 'factory']) {
    tokens[role] = await login(
      `${role === 'farmer' ? 'rajesh.patil' : role === 'distributor' ? 'meera.shah' : role === 'transporter' ? 'arjun.more' : role === 'factory' ? 'ananya.factory' : 'admin'}@srot-chain.in`,
      'srotchain-demo',
    );
  }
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
  return { response, payload: await response.json() };
}

async function login(email, password) {
  const { response, payload } = await request('POST', '/api/auth/login', null, { email, password });
  assert.equal(response.status, 200);
  return payload.accessToken;
}

async function createProduceBatch(key, declared = 100) {
  const result = await request(
    'POST',
    '/api/produce-batches',
    tokens.farmer,
    { crop: 'Wheat', declared, unit: 'kg', grade: 'A', dest: 'u_fact' },
    key,
  );
  assert.equal(result.response.status, 201);
  return result.payload.id;
}

async function deliverProduceBatch(batchId, prefix) {
  const gps = { lat: 18.526, lng: 73.857, accuracy: 3, source: 'manual' };
  for (const [type, suffix] of [
    ['pickup', 'pickup'],
    ['transit', 'transit'],
    ['delivery', 'delivery'],
  ]) {
    const result = await request(
      'POST',
      '/api/checkpoints/scan',
      tokens.transporter,
      {
        batchId,
        batchType: 'produce',
        type,
        gps,
        ...(type === 'delivery' ? { photo: { hash: `${prefix}-delivery-proof` } } : {}),
      },
      `${prefix}-${suffix}`,
    );
    assert.equal(result.response.status, 201);
    if (type === 'pickup') {
      const ping = await request(
        'POST',
        `/api/checkpoints/${batchId}/ping`,
        tokens.transporter,
        { gps },
        `${prefix}-gps`,
      );
      assert.equal(ping.response.status, 201);
    }
  }
}

test('auth requires a token, rejects wrong passwords, and gates registration on admin approval', async () => {
  const unauthenticated = await request('GET', '/api/input-batches');
  assert.equal(unauthenticated.response.status, 401);

  const wrongPassword = await request('POST', '/api/auth/login', null, {
    email: 'admin@srot-chain.in',
    password: 'incorrect-password',
  });
  assert.equal(wrongPassword.response.status, 401);

  const invalidRegistration = await request('POST', '/api/auth/register', null, {
    email: 'invalid',
    password: 'short',
  });
  assert.equal(invalidRegistration.response.status, 422);

  const registered = await request('POST', '/api/auth/register', null, {
    name: 'QA Farm',
    email: 'qa.farmer@srot-chain.in',
    password: 'QaPass123',
    phone: '+91 90000 00000',
    role: 'farmer',
    region: 'Pune',
  });
  assert.equal(registered.response.status, 201);
  assert.equal(registered.payload.user.status, 'pending');
  assert.equal('passwordHash' in registered.payload.user, false);

  const pendingLogin = await request('POST', '/api/auth/login', null, {
    email: 'qa.farmer@srot-chain.in',
    password: 'QaPass123',
  });
  assert.equal(pendingLogin.response.status, 401);

  const approve = await request(
    'POST',
    `/api/users/${registered.payload.user.id}/approve`,
    tokens.admin,
  );
  assert.equal(approve.response.status, 200);
  tokens.qaFarmer = await login('qa.farmer@srot-chain.in', 'QaPass123');
});

test('input shipment enforces role, ownership, checkpoint order, receipt idempotency, and route access', async () => {
  const wrongRole = await request(
    'POST',
    '/api/input-batches',
    tokens.farmer,
    { product: 'Fertilizer', qty: 100 },
    'e2e-wrong-role',
  );
  assert.equal(wrongRole.response.status, 403);

  const created = await request(
    'POST',
    '/api/input-batches',
    tokens.distributor,
    { product: 'Fertilizer', qty: 100, unit: 'kg' },
    'e2e-input-create',
  );
  assert.equal(created.response.status, 201);
  const batchId = created.payload.id;

  const assigned = await request('POST', `/api/input-batches/${batchId}/assign`, tokens.distributor, {
    farmerId: 'u_farmer',
    transporterId: 'u_trans',
    qtyAssigned: 100,
  });
  assert.equal(assigned.response.status, 200);

  const unauthorizedRead = await request(
    'GET',
    `/api/input-batches/${batchId}`,
    tokens.factory,
  );
  assert.equal(unauthorizedRead.response.status, 403);
  const otherFarmerRead = await request(
    'GET',
    `/api/input-batches/${batchId}`,
    tokens.qaFarmer,
  );
  assert.equal(otherFarmerRead.response.status, 403);

  const gps = { lat: 18.525, lng: 73.857, accuracy: 3, source: 'manual' };
  const skippedCheckpoint = await request(
    'POST',
    '/api/checkpoints/scan',
    tokens.transporter,
    { batchId, batchType: 'input', type: 'delivery', gps, photo: { hash: 'input-proof' } },
    'e2e-input-skipped-delivery',
  );
  assert.equal(skippedCheckpoint.response.status, 409);

  const pickup = await request(
    'POST',
    '/api/checkpoints/scan',
    tokens.transporter,
    { batchId, batchType: 'input', type: 'pickup', gps },
    'e2e-input-pickup',
  );
  assert.equal(pickup.response.status, 201);

  const invalidPing = await request(
    'POST',
    `/api/checkpoints/${batchId}/ping`,
    tokens.transporter,
    { gps: { lat: 91, lng: 0 } },
    'e2e-invalid-ping',
  );
  assert.equal(invalidPing.response.status, 422);

  const ping = await request(
    'POST',
    `/api/checkpoints/${batchId}/ping`,
    tokens.transporter,
    { gps },
    'e2e-input-ping',
  );
  assert.equal(ping.response.status, 201);

  const delivery = await request(
    'POST',
    '/api/checkpoints/scan',
    tokens.transporter,
    { batchId, batchType: 'input', type: 'delivery', gps, photo: { hash: 'input-proof' } },
    'e2e-input-delivery',
  );
  assert.equal(delivery.response.status, 201);

  const receiptBody = { qtyReceived: 100, note: 'Received in good condition.' };
  const receipt = await request(
    'POST',
    `/api/input-batches/${batchId}/confirm-receipt`,
    tokens.farmer,
    receiptBody,
    'e2e-input-receipt',
  );
  assert.equal(receipt.response.status, 200);

  const repeatedReceipt = await request(
    'POST',
    `/api/input-batches/${batchId}/confirm-receipt`,
    tokens.farmer,
    receiptBody,
    'e2e-input-receipt',
  );
  assert.equal(repeatedReceipt.payload.receipt.id, receipt.payload.receipt.id);

  const ownedRoute = await request('GET', `/api/routes/${batchId}`, tokens.transporter);
  assert.equal(ownedRoute.response.status, 200);
  assert.equal(ownedRoute.payload.checkpoints.length, 2);
  assert.equal(ownedRoute.payload.gpsPings.length, 1);
  const unauthorizedRoute = await request('GET', `/api/routes/${batchId}`, tokens.factory);
  assert.equal(unauthorizedRoute.response.status, 403);
});

test('produce receipt threshold, dispute blocking, payment transition, and public privacy', async () => {
  const exactThresholdId = await createProduceBatch('e2e-produce-exact');
  await deliverProduceBatch(exactThresholdId, 'e2e-exact');

  const exact = await request(
    'POST',
    `/api/produce-batches/${exactThresholdId}/receive`,
    tokens.factory,
    { qtyReceived: 105, gradeReceived: 'A', agreedRate: 40 },
    'e2e-produce-exact-receipt',
  );
  assert.equal(exact.response.status, 200);
  assert.equal(exact.payload.mismatch, false);
  assert.equal(exact.payload.payment.status, 'pending');

  const paid = await request(
    'POST',
    `/api/payments/${exact.payload.payment.id}/mark-paid`,
    tokens.factory,
    { reference: 'QA-UTR-001' },
    'e2e-produce-payment',
  );
  assert.equal(paid.response.status, 200);
  assert.equal(paid.payload.status, 'paid');

  const secondId = await createProduceBatch('e2e-produce-mismatch');
  await deliverProduceBatch(secondId, 'e2e-mismatch');
  const mismatch = await request(
    'POST',
    `/api/produce-batches/${secondId}/receive`,
    tokens.factory,
    { qtyReceived: 105.01, gradeReceived: 'A' },
    'e2e-produce-mismatch-receipt',
  );
  assert.equal(mismatch.response.status, 200);
  assert.equal(mismatch.payload.mismatch, true);
  assert.equal(mismatch.payload.dispute.status, 'open');

  const blockedPayment = await request(
    'POST',
    '/api/payments',
    tokens.factory,
    { batchId: secondId, amount: 4200, rate: 40 },
    'e2e-blocked-payment',
  );
  assert.equal(blockedPayment.response.status, 409);

  const resolution = await request(
    'POST',
    `/api/disputes/${mismatch.payload.dispute.id}/resolve`,
    tokens.admin,
    { notes: 'QA reviewed the receipt and delivery evidence.', outcome: 'upheld' },
  );
  assert.equal(resolution.response.status, 200);
  assert.equal(resolution.payload.status, 'resolved');

  const publicResult = await request('GET', `/api/verify/${secondId}`);
  assert.equal(publicResult.response.status, 200);
  const publicJson = JSON.stringify(publicResult.payload);
  assert.equal(publicJson.includes('@srot-chain.in'), false);
  assert.equal(publicJson.includes('+91'), false);
  assert.deepEqual(publicResult.payload.checkpoints.at(-1).gps, { lat: 18.53, lng: 73.86 });
  assert.deepEqual(publicResult.payload.latestPing.gps, { lat: 18.53, lng: 73.86 });
});

test('public verification validates identifiers, rate limits requests, and history has no edit/delete routes', async () => {
  const invalidId = await request('GET', `/api/verify/${'x'.repeat(101)}`);
  assert.equal(invalidId.response.status, 422);

  let limited;
  for (let attempt = 0; attempt < 65; attempt += 1) {
    limited = await request('GET', '/api/verify/PB-DEMO-001');
    if (limited.response.status === 429) break;
  }
  assert.equal(limited.response.status, 429);

  const admin = tokens.admin;
  for (const resource of [
    '/api/input-batches/IB-DEMO-001',
    '/api/produce-batches/PB-DEMO-001',
    '/api/checkpoints/IB-DEMO-001',
    '/api/receipts/IB-DEMO-001',
    '/api/payments/P-DEMO-001',
  ]) {
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      const result = await request(method, resource, admin, { status: 'changed' });
      assert.equal(result.response.status, 404, `${method} ${resource} should not exist`);
    }
  }
});
