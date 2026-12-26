import { CHAIN } from '../config/chain.js';
import { CROPS } from '../config/crops.js';
import { DEMO_ACCOUNTS } from '../config/demo.js';
import { mockTx } from '../utils/format.js';

export { CHAIN };
export { CROPS };

export const DB = {
  users: [
    {
      id: 'u_farmer',
      name: 'Rajesh Patil',
      role: 'farmer',
      phone: '+91 98220 11223',
      email: DEMO_ACCOUNTS.farmer.email,
      region: 'Hadapsar, Pune',
      verified: true,
      status: 'active',
      joinedAt: '2026-03-12T08:30:00Z',
      wallet: '0x7F4c…a1B2',
      color: '#2F6B3C',
      meta: { land: '12 acres', crops: ['Wheat', 'Tomato', 'Onion'], bank: 'HDFC •••• 4471' },
    },
    {
      id: 'u_farmer2',
      name: 'Suresh Yadav',
      role: 'farmer',
      phone: '+91 97650 22331',
      email: 'suresh.yadav@srot-chain.in',
      region: 'Nashik',
      verified: true,
      status: 'active',
      joinedAt: '2026-03-18T10:00:00Z',
      wallet: '0x9A2d…c4E7',
      color: '#35659B',
      meta: { land: '8 acres', crops: ['Paddy Rice', 'Chickpea'] },
    },
    {
      id: 'u_farmer3',
      name: 'Anita Deshmukh',
      role: 'farmer',
      phone: '+91 90040 88992',
      email: 'anita.d@srot-chain.in',
      region: 'Aurangabad',
      verified: true,
      status: 'active',
      joinedAt: '2026-04-04T10:00:00Z',
      wallet: '0x3B7e…f9D1',
      color: '#6A5AA8',
      meta: { land: '15 acres', crops: ['Sugarcane', 'Wheat'] },
    },
    {
      id: 'u_dist',
      name: 'GreenGrow Agri Inputs',
      role: 'distributor',
      phone: '+91 98230 44556',
      email: DEMO_ACCOUNTS.distributor.email,
      region: 'Pune, MH',
      verified: true,
      status: 'active',
      joinedAt: '2026-02-20T10:00:00Z',
      wallet: '0x1C8b…77A0',
      color: '#B9762A',
      meta: {
        company: 'GreenGrow Agri Inputs Pvt Ltd',
        license: 'AGD-LIC-2214-88',
        certified: ['Fertilizer', 'Seed', 'Nutrient'],
      },
    },
    {
      id: 'u_trans',
      name: 'Mahadev Transports',
      role: 'transporter',
      phone: '+91 99700 12345',
      email: DEMO_ACCOUNTS.transporter.email,
      region: 'Pune, MH',
      verified: true,
      status: 'active',
      joinedAt: '2026-02-26T10:00:00Z',
      wallet: '0x5E0a…b2C3',
      color: '#BC4238',
      meta: { vehicle: 'MH-12-AB-4321', vtype: 'Truck · 10T', driver: 'Mahadeo Jadhav', gps: true },
    },
    {
      id: 'u_fact',
      name: 'Shree Grains Processing',
      role: 'factory',
      phone: '+91 98500 77889',
      email: DEMO_ACCOUNTS.factory.email,
      region: 'MIDC, Chakan, Pune',
      verified: true,
      status: 'active',
      joinedAt: '2026-01-30T10:00:00Z',
      wallet: '0x2D4f…e8F9',
      color: '#1B1A16',
      meta: {
        company: 'Shree Grains Processing Ltd',
        license: 'FSSAI-2099-4412',
        capacity: '25 T / day',
        lines: 3,
      },
    },
    {
      id: 'u_admin',
      name: 'Platform Admin',
      role: 'admin',
      phone: '+91 90000 10000',
      email: DEMO_ACCOUNTS.admin.email,
      region: 'Head Office',
      verified: true,
      status: 'active',
      joinedAt: '2026-01-01T10:00:00Z',
      wallet: '0x00AA…FF10',
      color: '#3a3f47',
      meta: { scope: 'Full ledger (read-only)' },
    },
  ],
  inputBatches: [
    {
      id: 'IB-2026-0512',
      product: 'NPK 19:19:19',
      type: 'Fertilizer',
      cert: 'AGRI-CERT-4471',
      qty: 500,
      unit: 'kg',
      mfg: '2026-02-10',
      exp: '2028-02-10',
      farmer: 'u_farmer',
      status: 'confirmed',
      tx: {
        hash: '0xa0b5681ed4ff19576251ec7c2475d1a58118208a55303c8318a8e908ef261101',
        block: 48291,
        at: '2026-05-12T08:14:00Z',
      },
      farmerQty: 500,
    },
    {
      id: 'IB-2026-0515',
      product: 'Wheat Seed HD-3086',
      type: 'Seed',
      cert: 'SEED-2026-118',
      qty: 200,
      unit: 'kg',
      mfg: '2025-11-02',
      exp: '2026-11-02',
      farmer: 'u_farmer',
      status: 'in_transit',
      tx: {
        hash: '0xa3b56cd7d1ff149e6151eae91d75c6a07c1818ab5a3044621fa8f40df0261294',
        block: 48355,
        at: '2026-05-15T10:02:00Z',
      },
      farmerQty: 200,
    },
    {
      id: 'IB-2026-0518',
      product: 'Urea 46%',
      type: 'Fertilizer',
      cert: 'AGRI-CERT-5590',
      qty: 1000,
      unit: 'kg',
      mfg: '2026-03-22',
      exp: '2028-03-22',
      farmer: 'u_farmer',
      status: 'dispatched',
      tx: {
        hash: '0x96b55860ceff0fe56c51fc3a2a75db17771810cc5f304c4112a8df96e5260143',
        block: 48410,
        at: '2026-05-18T06:40:00Z',
      },
      farmerQty: 1000,
    },
    {
      id: 'IB-2026-0520',
      product: 'MOP (Potash) 60%',
      type: 'Nutrient',
      cert: 'NUTR-2026-034',
      qty: 300,
      unit: 'kg',
      mfg: '2026-04-01',
      exp: '2028-04-01',
      farmer: 'u_farmer',
      status: 'created',
      tx: {
        hash: '0x10bcd433bd0132265e4fa799b06e5f44f11f8c9f5d3287b214a6a4255b1e6c40',
        block: 48462,
        at: '2026-05-20T12:20:00Z',
      },
      farmerQty: 300,
    },
    {
      id: 'IB-2026-0508',
      product: 'Wheat Seed HD-3086',
      type: 'Seed',
      cert: 'SEED-2026-118',
      qty: 150,
      unit: 'kg',
      mfg: '2025-11-02',
      exp: '2026-11-02',
      farmer: 'u_farmer2',
      status: 'delivered',
      tx: {
        hash: '0x9cb7a069c8fcc7dc62542b132473930efd1b2255592e043818ab279fef23d26a',
        block: 48210,
        at: '2026-05-08T09:00:00Z',
      },
      farmerQty: 150,
    },
    {
      id: 'IB-2026-0501',
      product: 'DAP 18:46:0',
      type: 'Fertilizer',
      cert: 'AGRI-CERT-3320',
      qty: 800,
      unit: 'kg',
      mfg: '2026-01-15',
      exp: '2028-01-15',
      farmer: 'u_farmer3',
      status: 'confirmed',
      tx: {
        hash: '0xa3b7ab6ed1fcd607695436181d738809041b2d5a522df9331fab32a4e823c765',
        block: 48002,
        at: '2026-05-01T07:30:00Z',
      },
      farmerQty: 800,
    },
  ],
  produceBatches: [
    {
      id: 'PB-2026-0147',
      farmer: 'u_farmer',
      crop: 'Wheat',
      qty: 2800,
      unit: 'kg',
      grade: 'A',
      pickup: { lat: 18.506, lng: 73.857, label: 'Rajesh Patil Farm, Hadapsar' },
      dest: 'u_fact',
      status: 'disputed',
      declared: 2800,
      declaredGrade: 'A',
      tx: {
        hash: '0x575fe5813ae3c6841e829d8797cd353a19320675985a0be8ac6a4c6b1c20e69e',
        block: 48501,
        at: '2026-06-28T05:12:00Z',
      },
    },
    {
      id: 'PB-2026-0148',
      farmer: 'u_farmer',
      crop: 'Wheat',
      qty: 2500,
      unit: 'kg',
      grade: 'A',
      pickup: { lat: 18.506, lng: 73.857, label: 'Rajesh Patil Farm, Hadapsar' },
      dest: 'u_fact',
      status: 'received',
      declared: 2500,
      declaredGrade: 'A',
      tx: {
        hash: '0x505fda7c31e3b85913828c368acd20c31a320808975a0a55a96a47b21720debf',
        block: 48512,
        at: '2026-07-02T05:40:00Z',
      },
    },
    {
      id: 'PB-2026-0149',
      farmer: 'u_farmer',
      crop: 'Tomato',
      qty: 800,
      unit: 'kg',
      grade: 'A',
      pickup: { lat: 18.506, lng: 73.857, label: 'Rajesh Patil Farm, Hadapsar' },
      dest: 'u_fact',
      status: 'in_transit',
      declared: 800,
      declaredGrade: 'A',
      tx: {
        hash: '0x515fdc0f30e3b6c614828dc989cd1f301b32099b965a08c2aa6a49451620dd2c',
        block: 48540,
        at: '2026-07-10T06:15:00Z',
      },
    },
    {
      id: 'PB-2026-0150',
      farmer: 'u_farmer',
      crop: 'Paddy Rice',
      qty: 4000,
      unit: 'kg',
      grade: 'B',
      pickup: { lat: 18.506, lng: 73.857, label: 'Rajesh Patil Farm, Hadapsar' },
      dest: 'u_fact',
      status: 'delivered',
      declared: 4000,
      declaredGrade: 'B',
      tx: {
        hash: '0x5e622f1d33e17ce82184e0d78ccae5521834437919570564176d3373191ea34e',
        block: 48588,
        at: '2026-07-14T07:00:00Z',
      },
    },
    {
      id: 'PB-2026-0151',
      farmer: 'u_farmer',
      crop: 'Onion',
      qty: 3200,
      unit: 'kg',
      grade: 'A',
      pickup: { lat: 18.506, lng: 73.857, label: 'Rajesh Patil Farm, Hadapsar' },
      dest: 'u_fact',
      status: 'created',
      declared: 3200,
      declaredGrade: 'A',
      tx: {
        hash: '0x5d622d8a34e17e7b2084df448dcae6e5173441e61a5706f7166d31e01a1ea4e1',
        block: 48602,
        at: '2026-07-18T09:30:00Z',
      },
    },
    {
      id: 'PB-2026-0146',
      farmer: 'u_farmer2',
      crop: 'Paddy Rice',
      qty: 3600,
      unit: 'kg',
      grade: 'A',
      pickup: { lat: 19.997, lng: 73.789, label: 'Suresh Yadav Farm, Nashik' },
      dest: 'u_fact',
      status: 'received',
      declared: 3600,
      declaredGrade: 'A',
      tx: {
        hash: '0x565fe3ee3be3c8171d829bf498cd36cd183204e2995a0d7bab6a4ad81d20e831',
        block: 48495,
        at: '2026-06-25T05:00:00Z',
      },
    },
    {
      id: 'PB-2026-0145',
      farmer: 'u_farmer3',
      crop: 'Sugarcane',
      qty: 12000,
      unit: 'kg',
      grade: 'A',
      pickup: { lat: 19.876, lng: 75.335, label: 'Anita Deshmukh Farm, Aurangabad' },
      dest: 'u_fact',
      status: 'received',
      declared: 12000,
      declaredGrade: 'A',
      tx: {
        hash: '0x555fe25b3ce3c9aa2082a0ad95cd32141732034f9a5a0f0eae6a4f911a20e378',
        block: 48470,
        at: '2026-06-20T04:30:00Z',
      },
    },
    {
      id: 'PB-2026-0141',
      farmer: 'u_farmer2',
      crop: 'Paddy Rice',
      qty: 1500,
      unit: 'kg',
      grade: 'A',
      pickup: { lat: 19.997, lng: 73.789, label: 'Suresh Yadav Farm, Nashik' },
      dest: 'u_fact',
      status: 'received',
      declared: 1500,
      declaredGrade: 'A',
      tx: {
        hash: '0x595fe8a738e3c35e1c829a6191cd2bc81331fd039e5a155ab26a55dd1e20e9c4',
        block: 48180,
        at: '2026-06-02T04:45:00Z',
      },
    },
    {
      id: 'PB-2026-0138',
      farmer: 'u_farmer',
      crop: 'Tomato',
      qty: 900,
      unit: 'kg',
      grade: 'A',
      pickup: { lat: 18.506, lng: 73.857, label: 'Rajesh Patil Farm, Hadapsar' },
      dest: 'u_fact',
      status: 'received',
      declared: 900,
      declaredGrade: 'A',
      tx: {
        hash: '0x4a5d9273afefb7a61575c36990cf68cc244360e7155281ea2b71d01d0d0f85e0',
        block: 48102,
        at: '2026-05-24T05:30:00Z',
      },
    },
  ],
  checkpoints: [
    {
      id: 'CP-8841',
      batch: 'PB-2026-0149',
      type: 'pickup',
      by: 'u_trans',
      gps: { lat: 18.506, lng: 73.857 },
      at: '2026-07-10T06:42:00Z',
      tx: '0x7acffa628d15eec57d99323c1f8fbc577e6ec9f61078c29951145bd05cea93eb',
    },
    {
      id: 'CP-8842',
      batch: 'PB-2026-0149',
      type: 'transit',
      by: 'u_trans',
      gps: { lat: 18.56, lng: 73.82 },
      at: '2026-07-10T08:10:00Z',
      tx: '0x79cff8cf8a15ea0c809936f5208fbdea7d6ec8630d78bde0541460895dea957e',
    },
    {
      id: 'CP-8820',
      batch: 'PB-2026-0148',
      type: 'pickup',
      by: 'u_trans',
      gps: { lat: 18.506, lng: 73.857 },
      at: '2026-07-02T06:05:00Z',
      tx: '0x6fcb6be3181b46c47a8a22f9928a6132037d12df0b69b0305e18ed755ff9a32e',
    },
    {
      id: 'CP-8821',
      batch: 'PB-2026-0148',
      type: 'transit',
      by: 'u_trans',
      gps: { lat: 18.6, lng: 73.79 },
      at: '2026-07-02T07:30:00Z',
      tx: '0x6ecb6a50191b4857798a2166938a62c5027d114c0c69b1c35d18ebe260f9a4c1',
    },
    {
      id: 'CP-8822',
      batch: 'PB-2026-0148',
      type: 'delivery',
      by: 'u_trans',
      gps: { lat: 18.619, lng: 73.768 },
      at: '2026-07-02T09:05:00Z',
      tx: '0x71cb6f091a1b49ea788a1fd3908a5e0c057d16050d69b3565c18ea4f5df9a008',
    },
    {
      id: 'CP-8850',
      batch: 'PB-2026-0150',
      type: 'pickup',
      by: 'u_trans',
      gps: { lat: 18.506, lng: 73.857 },
      at: '2026-07-14T07:20:00Z',
      tx: '0x75cdb3ec1218febb7896ebc6249202cdf96bba00157b090fec117e3ae1eda3e1',
    },
    {
      id: 'CP-8851',
      batch: 'PB-2026-0150',
      type: 'delivery',
      by: 'u_trans',
      gps: { lat: 18.619, lng: 73.768 },
      at: '2026-07-14T09:25:00Z',
      tx: '0x76cdb57f1118fd287996ed592392013afa6bbb93147b077ced117fcde0eda24e',
    },
  ],
  receipts: [
    {
      id: 'RCPT-2026-0051',
      batch: 'PB-2026-0148',
      factory: 'u_fact',
      qtyReceived: 2500,
      gradeReceived: 'A',
      at: '2026-07-02T09:30:00Z',
      tx: '0x84a4fbe0cf1d6129e832e69e6f12ef3f0d44e6442fed8ccd8f7b761216718623',
      status: 'verified',
    },
    {
      id: 'RCPT-2026-0052',
      batch: 'PB-2026-0146',
      factory: 'u_fact',
      qtyReceived: 3600,
      gradeReceived: 'A',
      at: '2026-06-25T05:30:00Z',
      tx: '0x87a50099cc1d5c70e732e50b7012f0d21044eafd2ced88148e7b747f177187b6',
      status: 'verified',
    },
    {
      id: 'RCPT-2026-0053',
      batch: 'PB-2026-0145',
      factory: 'u_fact',
      qtyReceived: 12000,
      gradeReceived: 'A',
      at: '2026-06-20T05:00:00Z',
      tx: '0x86a4ff06cd1d5e03e632e3787112f2650f44e96a2ded89a78d7b72ec18718949',
      status: 'verified',
    },
    {
      id: 'RCPT-2026-0054',
      batch: 'PB-2026-0141',
      factory: 'u_fact',
      qtyReceived: 1500,
      gradeReceived: 'A',
      at: '2026-06-02T05:30:00Z',
      tx: '0x89a503bfd21d65e2ed32ee7d6a12e7600a44e18b2aed84ee8c7b715919718adc',
      status: 'verified',
    },
  ],
  payments: [
    {
      id: 'P-9801',
      batch: 'PB-2026-0148',
      factory: 'u_fact',
      farmer: 'u_farmer',
      rate: 45,
      amount: 112500,
      status: 'paid',
      at: '2026-07-05T10:00:00Z',
      tx: '0x7173711453ee3d451669301609628c8f51f6fae80013af69e07e286ac429db43',
    },
    {
      id: 'P-9802',
      batch: 'PB-2026-0146',
      factory: 'u_fact',
      farmer: 'u_farmer2',
      rate: 42,
      amount: 151200,
      status: 'paid',
      at: '2026-06-28T10:45:00Z',
      tx: '0x747375cd50ee388c15692e830a628e2254f6ffa1fd13aab0df7e26d7c529dcd6',
    },
    {
      id: 'P-9803',
      batch: 'PB-2026-0145',
      factory: 'u_fact',
      farmer: 'u_farmer3',
      rate: 36,
      amount: 432000,
      status: 'pending',
      at: '2026-06-22T11:00:00Z',
      tx: '0x7373743a51ee3a1f14692cf00b628fb553f6fe0efe13ac43de7e2544c629de69',
    },
  ],
  disputes: [
    {
      id: 'D-1001',
      batch: 'PB-2026-0147',
      raisedBy: 'u_farmer',
      against: 'u_fact',
      status: 'open',
      raisedAt: '2026-06-28T09:00:00Z',
      reason: 'Weight mismatch between declared and actual quantity.',
      resolution: '',
      tx: '0x4d910778da2d7649c735e0fad608e6a38a5e8a34a351a1a5747059160639cd9f',
      sideA: 'Farmer declared 2800kg, received 2500kg',
      sideB: 'Factory recorded 2550kg in intake sample',
    },
    {
      id: 'D-1002',
      batch: 'PB-2026-0148',
      raisedBy: 'u_factory',
      against: 'u_farmer',
      status: 'resolved',
      raisedAt: '2026-06-30T12:10:00Z',
      resolvedAt: '2026-07-01T08:30:00Z',
      reason: 'Grade note discrepancy',
      resolution: 'Grade corrected to A after audit',
      tx: '0x50910c31d72d7190c635df67d708e8368d5e8eeda0519cec737057830739cf32',
      sideA: 'Farmer claimed grade A',
      sideB: 'Factory recorded minor quality variance',
    },
  ],
  pendingUsers: [
    {
      id: 'u_farmer4',
      name: 'Kavita More',
      email: 'kavita.more@srot-chain.in',
      phone: '+91 98900 11223',
      role: 'farmer',
      region: 'Satara',
      land_size: 6.5,
      crop_types: ['Onion', 'Chickpea'],
      land_record_id: 'MH-SAT-2241',
      bank_account_holder: 'Kavita More',
      bank_account_no: '••••••3210',
      bank_ifsc: 'HDFC0001287',
      documents: ['aadhaar-front.jpg', 'land-record.pdf'],
      registeredAt: '2026-07-20T10:00:00Z',
      status: 'pending',
    },
    {
      id: 'u_dist2',
      name: 'FreshLeaf Supply',
      email: 'contact@freshleaf.in',
      phone: '+91 98221 33445',
      role: 'distributor',
      region: 'Nashik',
      company_name: 'FreshLeaf Supply LLP',
      license_number: 'MH-DIST-88442',
      certified_products: ['Seeds', 'Organic fertilizer'],
      documents: ['gst-certificate.pdf', 'license.pdf'],
      registeredAt: '2026-07-22T10:00:00Z',
      status: 'pending',
    },
  ],
  rejectedUsers: [],
  chainWrites: [
    {
      id: 'CW-001',
      label: 'Receipt event PB-2026-0147',
      status: 'failed',
      failedAt: '2026-07-18T09:32:00Z',
      error: 'Polygon Amoy RPC timeout',
    },
  ],
  notifications: [
    {
      title: 'Tomato shipment in transit',
      desc: 'PB-2026-0149 · 800 kg moving to Shree Grains',
      tone: 'amber',
      icon: 'truck',
      at: new Date(Date.now() - 1 * 36e5).toISOString(),
      read: false,
    },
    {
      title: 'Payment released',
      desc: 'PB-2026-0148 · ₹1,10,000 credited to Rajesh Patil',
      tone: 'green',
      icon: 'banknote',
      at: new Date(Date.now() - 2 * 36e5).toISOString(),
      read: false,
    },
    {
      title: 'Mismatch flagged',
      desc: 'PB-2026-0147 · −7.5% variance, dispute auto-opened',
      tone: 'red',
      icon: 'alert-triangle',
      at: new Date(Date.now() - 3 * 36e5).toISOString(),
      read: true,
    },
    {
      title: 'Input batch confirmed',
      desc: 'IB-2026-0512 · NPK 19:19:19 receipt confirmed on-chain',
      tone: 'green',
      icon: 'check-check',
      at: new Date(Date.now() - 4 * 36e5).toISOString(),
      read: true,
    },
  ],
};

const eventDateFields = new Set([
  'at',
  'assignedAt',
  'raisedAt',
  'resolvedAt',
  'registeredAt',
  'joinedAt',
  'failedAt',
]);
const seedTimelineEnd = Date.parse('2026-07-22T10:00:00Z');
const timelineOffset = Date.now() - seedTimelineEnd;

function refreshSeedDates(value) {
  if (Array.isArray(value)) {
    value.forEach(refreshSeedDates);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, entry] of Object.entries(value)) {
    if (eventDateFields.has(key) && typeof entry === 'string') {
      const timestamp = Date.parse(entry);
      if (Number.isFinite(timestamp) && timestamp < seedTimelineEnd) {
        value[key] = new Date(timestamp + timelineOffset).toISOString();
      }
    } else {
      refreshSeedDates(entry);
    }
  }
}

refreshSeedDates(DB);

for (const collection of ['inputBatches', 'produceBatches']) {
  DB[collection].forEach((record) => {
    if (record.tx?.hash) record.tx.hash = mockTx(record.id);
    if (collection === 'produceBatches') record.declaredTx = { ...record.tx };
  });
}
for (const collection of ['checkpoints', 'receipts', 'payments', 'disputes']) {
  DB[collection].forEach((record) => {
    if (record.tx) record.tx = mockTx(record.id);
  });
}

for (const batch of DB.inputBatches) {
  if (batch.status !== 'created') {
    batch.transporter ||= 'u_trans';
    batch.distributor ||= 'u_dist';
    batch.assignedBy ||= batch.distributor;
    batch.assignedQty ||= batch.qty;
    batch.assignedAt ||= batch.tx.at;
    batch.assignedTx ||= { ...batch.tx };
    batch.mismatch ??= false;
  }
  for (const checkpoint of DB.checkpoints.filter((item) => item.batch === batch.id)) {
    checkpoint.batch_type = 'input';
  }
  if (batch.status === 'created' || DB.checkpoints.some((item) => item.batch === batch.id)) continue;
  const checkpointCount = batch.status === 'dispatched' ? 0 : batch.status === 'in_transit' ? 2 : 3;
  const checkpointTypes = ['pickup', 'transit', 'delivery'].slice(0, checkpointCount);
  checkpointTypes.forEach((type, index) => {
    const at = new Date(Date.parse(batch.tx.at) - (checkpointCount - index) * 60 * 60 * 1000).toISOString();
    DB.checkpoints.push({
      id: `CP-${batch.id}-${type}`,
      batch: batch.id,
      batch_type: 'input',
      type,
      by: batch.transporter,
      gps: type === 'delivery' ? { lat: 18.619, lng: 73.768 } : { lat: 18.506, lng: 73.857 },
      at,
      tx: mockTx(`${batch.id}:seed:${type}`),
    });
  });
}
for (const checkpoint of DB.checkpoints) {
  checkpoint.batch_type ||= DB.inputBatches.some((batch) => batch.id === checkpoint.batch)
    ? 'input'
    : 'produce';
}

export default DB;
