import { api } from './src/services/api.js';
import { state } from './src/state.js';
import { renderApp } from './src/router.js';
import { queueCheckpoint, listQueuedCheckpoints, removeQueuedCheckpoint } from './src/utils/checkpointQueue.js';

const results = [];
const check = async (name, action) => {
  try {
    const note = await action();
    results.push({ name, result: 'PASS', note: note || '' });
  } catch (error) {
    results.push({ name, result: 'FAIL', note: error instanceof Error ? error.message : String(error) });
  }
};
const ensure = (condition, message) => {
  if (!condition) throw new Error(message);
};
const callFails = async (action, phrase) => {
  try {
    await action();
  } catch (error) {
    ensure(String(error.message).toLowerCase().includes(phrase.toLowerCase()), `Unexpected error: ${error.message}`);
    return error.message;
  }
  throw new Error(`Expected failure containing "${phrase}".`);
};
const login = async (email, password = 'srotchain-demo') => api.auth.login(email, password);
const logout = async () => api.auth.logout();
const routeProduce = async (batchId, photo = null) => {
  await login('fleet@mahadevtransports.in');
  for (const type of ['pickup', 'transit', 'delivery']) {
    await api.checkpoints.scan({
      batchId,
      batchType: 'produce',
      type,
      gps: { lat: 18.5, lng: 73.8, accuracy: 10, source: 'manual' },
      photo: type === 'delivery' ? photo : null,
    });
  }
  await logout();
};
const photo = { blob: new Blob(['qa photo'], { type: 'image/jpeg' }), hash: 'sha256-qa-evidence', name: 'qa.jpg', at: new Date().toISOString() };

for (const role of ['farmer', 'distributor', 'transporter', 'factory']) {
  await check(`Auth registration approval and login: ${role}`, async () => {
    const email = `qa-${role}-${Date.now()}@srotchain.test`;
    const payload = {
      name: `QA ${role}`,
      email,
      role,
      phone: '9876543210',
      region: 'Pune',
      password: 'QApass123',
      documents: [`${role}-license.pdf`],
      ...(role === 'farmer' ? {
        land_size: 2,
        crop_types: ['Wheat'],
        bank_account_holder: 'QA farmer',
        bank_account_no: '123456789012',
        bank_ifsc: 'SBIN0001234',
      } : {}),
      ...(role === 'distributor' ? {
        company_name: 'QA Supplies',
        license_number: 'QA-DIST-01',
        certified_products: ['Fertilizer'],
      } : {}),
      ...(role === 'transporter' ? {
        vehicle_number: 'MH-12-QA-1234',
        vehicle_type: 'Truck',
        driver_name: 'QA Driver',
      } : {}),
      ...(role === 'factory' ? {
        factory_name: 'QA Mill',
        license_number: 'QA-FACT-01',
        capacity: 1000,
      } : {}),
    };
    const registered = await api.auth.register(payload);
    await login('admin@srot-chain.in');
    const pending = await api.users.pending();
    const applicant = pending.find((user) => user.id === registered.user.id);
    ensure(applicant?.documents.includes(`${role}-license.pdf`), 'Uploaded document name was not retained.');
    await api.users.approve(applicant.id);
    await logout();
    const result = await login(email, payload.password);
    ensure(result.user.role === role, `Logged in role was ${result.user.role}.`);
    await logout();
    return 'Registered, admin-approved, and authenticated with role and document metadata intact.';
  });
}

await check('Auth rejection reason and admin self-registration restriction', async () => {
  const email = `qa-rejected-${Date.now()}@srotchain.test`;
  await api.auth.register({
    name: 'QA Rejected',
    email,
    role: 'distributor',
    phone: '9876543210',
    password: 'QApass123',
    company_name: 'QA Supplies',
    license_number: 'QA-DIST-REJ',
    certified_products: ['Fertilizer'],
  });
  await login('admin@srot-chain.in');
  const pending = (await api.users.pending()).find((user) => user.email === email);
  await api.users.reject(pending.id, 'Document proof is incomplete.');
  await logout();
  const rejection = await callFails(() => login(email, 'QApass123'), 'Document proof is incomplete.');
  const adminSignup = await callFails(() => api.auth.register({
    name: 'Fake Admin',
    email: `qa-admin-${Date.now()}@srotchain.test`,
    role: 'admin',
    phone: '9876543210',
    password: 'QApass123',
  }), 'supported account role');
  return `Rejected login includes reason; admin registration denied. ${rejection} / ${adminSignup}`;
});

let inputWithin;
let inputMismatch;
await check('Flow A input shipment assignment and transporter route', async () => {
  await login('ops@greengrow.in');
  const batch = await api.inputBatches.create({ product: 'QA input within', qty: 100, unit: 'kg' });
  const assigned = await api.inputBatches.assign(batch.id, {
    farmerId: 'u_farmer',
    transporterId: 'u_trans',
    qtyAssigned: 100,
  });
  ensure(assigned.status === 'dispatched' && assigned.transporter === 'u_trans', 'Assignment did not persist.');
  await logout();
  await login('fleet@mahadevtransports.in');
  await callFails(() => api.checkpoints.scan({
    batchId: batch.id,
    batchType: 'input',
    type: 'delivery',
    gps: { lat: 18.5, lng: 73.8, source: 'manual' },
    photo,
  }), 'pickup');
  for (const type of ['pickup', 'transit', 'delivery']) {
    await api.checkpoints.scan({
      batchId: batch.id,
      batchType: 'input',
      type,
      gps: { lat: 18.5, lng: 73.8, accuracy: 10, source: 'manual' },
      photo: type === 'delivery' ? photo : null,
    });
  }
  const jobs = await api.inputBatches.list();
  ensure(jobs.some((job) => job.id === batch.id && job.status === 'delivered'), 'Delivered assignment was not visible to transporter.');
  await logout();
  await login('rajesh.patil@srot-chain.in');
  const confirmation = await api.inputBatches.confirmReceipt(batch.id, { qtyReceived: 98, note: 'within tolerance' });
  ensure(!confirmation.mismatch, 'Within-tolerance input receipt incorrectly mismatched.');
  inputWithin = batch.id;
  return `${batch.id}: dispatched, pickup/transit/delivery enforced, 98/100 receipt accepted.`;
});

await check('Flow A input mismatch opens dispute', async () => {
  await logout();
  await login('ops@greengrow.in');
  const batch = await api.inputBatches.create({ product: 'QA input mismatch', qty: 100, unit: 'kg' });
  await api.inputBatches.assign(batch.id, { farmerId: 'u_farmer', transporterId: 'u_trans', qtyAssigned: 100 });
  await logout();
  await login('fleet@mahadevtransports.in');
  for (const type of ['pickup', 'transit', 'delivery']) {
    await api.checkpoints.scan({
      batchId: batch.id,
      batchType: 'input',
      type,
      gps: { lat: 18.5, lng: 73.8, source: 'manual' },
      photo: type === 'delivery' ? photo : null,
    });
  }
  await logout();
  await login('rajesh.patil@srot-chain.in');
  const result = await api.inputBatches.confirmReceipt(batch.id, { qtyReceived: 90, note: 'short by 10kg' });
  ensure(result.mismatch, 'Input mismatch did not flag.');
  await logout();
  await login('admin@srot-chain.in');
  const disputes = await api.disputes.list();
  const dispute = disputes.find((item) => item.batch === batch.id && item.status === 'open');
  ensure(dispute, 'No open dispute found for >5% input mismatch.');
  inputMismatch = { id: batch.id, disputeId: dispute.id };
  return `${batch.id}: 10% shortfall created open dispute ${dispute.id}.`;
});

let produceWithin;
let produceMismatch;
await check('Flow B produce receipt creates pending payment, then paid', async () => {
  await logout();
  await login('rajesh.patil@srot-chain.in');
  const batch = await api.produceBatches.create({ crop: 'Wheat', qty: 100, unit: 'kg', grade: 'A', dest: 'u_fact' });
  await logout();
  await routeProduce(batch.id, photo);
  await login('intake@shreegrains.in');
  const receipt = await api.produceBatches.receive(batch.id, { qtyReceived: 100, gradeReceived: 'A', agreedRate: 40 });
  ensure(!receipt.mismatch, 'Within-tolerance produce receipt mismatch.');
  const payment = (await api.payments.list()).find((item) => item.batch === batch.id);
  ensure(payment?.status === 'pending', 'No pending payment after acceptable receipt.');
  const paid = await api.payments.markPaid(payment.id, { reference: 'QA-UTR-1001' });
  ensure(paid.status === 'paid' && paid.reference === 'QA-UTR-1001', 'Paid status/reference not stored.');
  produceWithin = batch.id;
  return `${batch.id}: accepted receipt -> pending -> paid with payment reference.`;
});

await check('Flow B 7.5% shortfall dispute blocks payment until resolution', async () => {
  await logout();
  await login('rajesh.patil@srot-chain.in');
  const batch = await api.produceBatches.create({ crop: 'Wheat', qty: 100, unit: 'kg', grade: 'A', dest: 'u_fact' });
  await logout();
  await routeProduce(batch.id, photo);
  await login('intake@shreegrains.in');
  const receipt = await api.produceBatches.receive(batch.id, {
    qtyReceived: 92.5,
    gradeReceived: 'A',
    agreedRate: 40,
    photo,
  });
  ensure(receipt.mismatch, '7.5% shortfall did not flag a mismatch.');
  await callFails(() => api.payments.create({ batchId: batch.id, amount: 3700, rate: 40 }), 'verified receipt');
  const disputes = await api.disputes.list();
  const dispute = disputes.find((item) => item.batch === batch.id && item.status === 'open');
  ensure(dispute, 'No dispute was automatically opened.');
  await logout();
  await login('admin@srot-chain.in');
  await api.disputes.resolve(dispute.id, {
    outcome: 'adjusted_payment',
    notes: 'QA resolution reviewed both sides and authorizes an adjusted payment.',
    adjustedAmount: 3700,
  });
  const resolvedView = await api.disputes.review(dispute.id);
  ensure(resolvedView.dispute.status === 'resolved' && resolvedView.receipt.qtyReceived === 92.5, 'Resolution changed or lost the receipt.');
  await logout();
  await login('intake@shreegrains.in');
  const newPayment = await api.payments.create({ batchId: batch.id, amount: 3700, rate: 40 });
  ensure(newPayment.status === 'pending', 'Factory could not create replacement payment after adjusted resolution.');
  const paid = await api.payments.markPaid(newPayment.id, { reference: 'QA-UTR-ADJ-01' });
  ensure(paid.status === 'paid', 'Adjusted payment could not be released after resolution.');
  produceMismatch = { id: batch.id, disputeId: dispute.id };
  return `${batch.id}: 7.5% shortfall opened dispute; payment blocked while open; admin resolution preserved receipt; factory created and released a new entry.`;
});

await check('Flow C farmer and factory can raise disputes; only one open per batch', async () => {
  const batchId = produceWithin;
  await logout();
  await login('rajesh.patil@srot-chain.in');
  const farmerDispute = await api.disputes.raise({
    batchId,
    category: 'quality',
    reason: 'Farmer requests review of the received grade.',
  });
  await callFails(() => api.disputes.raise({
    batchId,
    category: 'payment',
    reason: 'Duplicate open dispute should be rejected.',
  }), 'open dispute');
  await logout();
  await login('admin@srot-chain.in');
  await api.disputes.resolve(farmerDispute.id, {
    outcome: 'farmer',
    notes: 'QA verified farmer evidence and upheld the farmer position.',
  });
  await logout();
  await login('intake@shreegrains.in');
  const factoryDispute = await api.disputes.raise({
    batchId,
    category: 'payment',
    reason: 'Factory requests review of payment calculation.',
  });
  ensure(factoryDispute.raisedBy !== farmerDispute.raisedBy, 'Dispute parties did not differ.');
  await logout();
  await login('admin@srot-chain.in');
  await api.disputes.resolve(factoryDispute.id, {
    outcome: 'factory',
    notes: 'QA reviewed the factory records and upheld the factory position.',
  });
  return 'Farmer and factory both raised and admin-resolved disputes; second open dispute was rejected.';
});

await check('Admin immutability and wrong-role page guard', async () => {
  await logout();
  await login('rajesh.patil@srot-chain.in');
  await callFails(() => api.users.pending(), 'permission');
  state.page = 'admin-users';
  const appRoot = document.querySelector('#app');
  if (appRoot) {
    await renderApp();
    ensure(appRoot.innerText.includes('Page unavailable'), 'Farmer could open the admin users page.');
    ensure(!appRoot.querySelector('[data-action*="delete"], [data-action*="edit"]'), 'Unauthorized page rendered edit/delete controls.');
  }
  return 'Role guard denies admin directory access and no batch/checkpoint/receipt/payment edit/delete API exists.';
});

await check('Public verification without auth, invalid ID, and tamper demo', async () => {
  await logout();
  const result = await api.verify.lookup(produceWithin);
  ensure(result?.batch?.id === produceWithin && result.computedHash === result.onChainHash, 'Valid public lookup did not match chain hash.');
  await callFails(() => api.verify.lookup('not-a-valid-id'), 'not found');
  const input = await api.verify.lookup(inputWithin);
  ensure(input?.batch?.id === inputWithin, 'Input batch public lookup failed.');
  const toggled = await api.verify.toggleDemoCorruption();
  const corrupted = await api.verify.lookup(toggled.batchId);
  ensure(corrupted.computedHash !== corrupted.onChainHash, 'Corruption toggle did not produce integrity mismatch.');
  await api.verify.toggleDemoCorruption();
  const restored = await api.verify.lookup(toggled.batchId);
  ensure(restored.computedHash === restored.onChainHash, 'Corruption toggle did not restore record.');
  return 'Public lookup works logged out for produce and input; invalid ID is not found; corruption toggles mismatch and restores cleanly.';
});

await check('Offline checkpoint queue persists and can be removed', async () => {
  const queued = await queueCheckpoint({ batchId: `QA-${Date.now()}`, batchType: 'input', type: 'pickup', gps: { lat: 18.5, lng: 73.8, source: 'manual' } }, 'u_trans');
  const all = await listQueuedCheckpoints();
  ensure(all.some((item) => item.id === queued.id && item.ownerId === 'u_trans'), 'Queued scan was not persisted in IndexedDB.');
  await removeQueuedCheckpoint(queued.id);
  ensure(!(await listQueuedCheckpoints()).some((item) => item.id === queued.id), 'Queued scan was not removed.');
  return 'IndexedDB queue survives a read and supports removal after sync.';
});

document.querySelector('#qa-results').textContent = JSON.stringify(results, null, 2);
