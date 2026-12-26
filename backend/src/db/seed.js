import { assertSafeDataMutation } from './safety.js';

assertSafeDataMutation('database seeding');
const [{ default: bcrypt }, { usersRepo }, { ledgerRepo }, { recordLedgerWrite }] = await Promise.all([
  import('bcryptjs'),
  import('../repositories/users.repo.js'),
  import('../repositories/ledger.repo.js'),
  import('../chain/index.js'),
]);

const demoPassword = 'srotchain-demo';
const demoUsers = [
  { id: 'u_farmer', name: 'Rajesh Patil', role: 'farmer', email: 'rajesh.patil@srot-chain.in', phone: '+91 98220 11223', region: 'Pune' },
  { id: 'u_dist', name: 'Meera Shah', role: 'distributor', email: 'meera.shah@srot-chain.in', phone: '+91 98220 22334', region: 'Pune' },
  { id: 'u_trans', name: 'Arjun More', role: 'transporter', email: 'arjun.more@srot-chain.in', phone: '+91 98220 33445', region: 'Pune' },
  { id: 'u_fact', name: 'Ananya Foods', role: 'factory', email: 'ananya.factory@srot-chain.in', phone: '+91 98220 44556', region: 'Pune' },
  { id: 'u_admin', name: 'Srot Chain Admin', role: 'admin', email: 'admin@srot-chain.in', phone: '+91 98220 55667', region: 'India' },
];

const passwordHash = await bcrypt.hash(demoPassword, 12);
for (const item of demoUsers) {
  if (!usersRepo.findById(item.id)) {
    usersRepo.insert({
      ...item,
      passwordHash,
      status: 'approved',
      meta: { demo: true },
      createdAt: '2026-10-01T00:00:00.000Z',
    });
  }
}

if (!ledgerRepo.getInput('IB-DEMO-001')) {
  const at = '2026-10-20T08:00:00.000Z';
  const batch = {
    id: 'IB-DEMO-001',
    product: 'Organic fertilizer',
    type: 'Fertilizer',
    cert: 'DEMO-CERT-01',
    qty: 500,
    assignedQty: 500,
    unit: 'kg',
    farmer: 'u_farmer',
    distributor: 'u_dist',
    assignedBy: 'u_dist',
    transporter: 'u_trans',
    assignedAt: at,
    status: 'dispatched',
    createdAt: at,
    demo: true,
  };
  ledgerRepo.insertBatch('input', batch, 'u_dist');
  ledgerRepo.dispatchInput(batch.id, batch);
  ledgerRepo.addEvent({
    id: 'event-demo-input',
    batchId: batch.id,
    batchType: 'input',
    eventType: 'dispatched',
    actorId: 'u_dist',
    payload: { label: 'Demo input batch dispatched', status: 'dispatched', batchUpdates: batch },
    createdAt: at,
  });
  recordLedgerWrite('input_batch', batch.id, batch);
}

if (!ledgerRepo.getProduce('PB-DEMO-001')) {
  const at = '2026-10-21T07:30:00.000Z';
  const batch = {
    id: 'PB-DEMO-001',
    crop: 'Wheat',
    qty: 1000,
    declared: 1000,
    unit: 'kg',
    grade: 'A',
    declaredGrade: 'A',
    farmer: 'u_farmer',
    dest: 'u_fact',
    status: 'created',
    createdAt: at,
    qrPayload: JSON.stringify({ batchId: 'PB-DEMO-001', batchType: 'produce' }),
    demo: true,
  };
  ledgerRepo.insertBatch('produce', batch, 'u_farmer');
  ledgerRepo.addEvent({
    id: 'event-demo-produce',
    batchId: batch.id,
    batchType: 'produce',
    eventType: 'created',
    actorId: 'u_farmer',
    payload: { label: 'Demo produce batch created', status: 'created' },
    createdAt: at,
  });
  recordLedgerWrite('produce_batch', batch.id, batch);
}

console.log('Demo users and sample records are ready.');
