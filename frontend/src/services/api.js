import { CROPS } from '../config/crops.js';
import { CHAIN } from '../config/chain.js';
import { mockTx, uid } from '../utils/format.js';
import { setDemoSession, state } from '../state.js';
import { evaluateReceipt, isGradeDowngrade, receiptMismatchReason } from '../utils/rules.js';
import { getLocale } from '../i18n/index.js';

const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false';
const mockModulePromise = USE_MOCK
  ? Promise.all([import('../data/mockDb.js'), import('../config/demo.js')])
  : Promise.resolve(null);
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const TOKEN_KEY = 'srot-access-token';
let accessToken = typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(TOKEN_KEY);
let currentUser = null;
let unauthorizedHandler = null;
let DB = null;
let mockDemoAccounts = null;
let mockDataReady = false;
const mockCredentials = new Map();
const mockOnChainRecords = new Map();

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.message = message;
    this.details = details;
  }
}

function setToken(token) {
  accessToken = token;
  if (!token) setDemoSession(false);
  if (typeof sessionStorage !== 'undefined') {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  }
}

function needsIdempotencyKey(method, path) {
  return (
    method === 'POST' &&
    /^\/(?:input-batches(?:\/[^/]+\/confirm-receipt)?|produce-batches(?:\/[^/]+\/receive)?|checkpoints\/(?:scan|[^/]+\/ping)|payments(?:\/[^/]+\/mark-paid)?|disputes)$/.test(
      path,
    )
  );
}

function normalizeApiResponse(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !Object.hasOwn(payload, 'data')) {
    return payload;
  }
  const envelopeKeys = new Set([
    'data',
    'success',
    'message',
    'status',
    'meta',
    'pagination',
    'requestId',
  ]);
  return Object.keys(payload).every((key) => envelopeKeys.has(key)) ? payload.data : payload;
}

async function handleUnauthorized() {
  setToken(null);
  currentUser = null;
  state.user = null;
  state.role = null;
  state.page = 'login';
  await unauthorizedHandler?.();
}

async function http(method, path, body, options = {}) {
  const headers = { Accept: 'application/json' };
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData) headers['Content-Type'] = 'application/json';
  if (!options.public && accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;
  else if (needsIdempotencyKey(method, path)) {
    headers['Idempotency-Key'] = globalThis.crypto?.randomUUID?.() || uid('srot-chain');
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
    });
  } catch (error) {
    throw new ApiError(0, 'Unable to reach the server. Check your connection and try again.', {
      cause: error instanceof Error ? error.message : String(error),
    });
  }

  let payload = null;
  const responseText = await response.text();
  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch (error) {
      if (response.ok) {
        throw new ApiError(502, 'The server returned an invalid JSON response.', {
          cause: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
  if (!response.ok) {
    const errorPayload = payload?.error || payload;
    const message = errorPayload?.message || payload?.message || `Request failed (${response.status}).`;
    if (response.status === 401 && !options.public) await handleUnauthorized();
    throw new ApiError(response.status, message, errorPayload?.details ?? payload?.details ?? null);
  }
  return normalizeApiResponse(payload);
}

const delay = () => new Promise((resolve) => setTimeout(resolve, 150 + Math.floor(Math.random() * 251)));
const clone = (value) => (value == null ? value : structuredClone(value));
const now = () => new Date().toISOString();
const makeId = (prefix) => `${prefix}-${Date.now().toString(36).toUpperCase()}`;
const fail = (status, message, details) => {
  throw new ApiError(status, message, details);
};
const ROLE_COLORS = {
  farmer: '#2F6B3C',
  distributor: '#B9762A',
  transporter: '#BC4238',
  factory: '#35659B',
};
const integrityRecord = (batch) => ({
  id: batch.id,
  batchType: DB.inputBatches.includes(batch) ? 'input' : 'produce',
  item: batch.product || batch.crop || '',
  declaredQuantity: Number(batch.assignedQty ?? batch.declared ?? batch.qty),
  unit: batch.unit || '',
  declaredGrade: batch.declaredGrade || batch.grade || '',
  farmer: batch.farmer || '',
  destination: batch.dest || batch.distributor || '',
});
async function ensureMockData() {
  if (!USE_MOCK || mockDataReady) return;
  const [mockModule, demoConfig] = await mockModulePromise;
  DB = mockModule.DB;
  mockDemoAccounts = demoConfig.DEMO_ACCOUNTS;
  for (const batch of [...DB.inputBatches, ...DB.produceBatches]) {
    mockOnChainRecords.set(batch.id, clone(integrityRecord(batch)));
  }
  mockDataReady = true;
}
const signerFor = (id) => {
  const user = DB.users.find((item) => item.id === id);
  return user
    ? { signerName: user.name, signerRole: user.role, signerWallet: `0x${mockTx(user.id).slice(2, 42)}` }
    : { signerName: 'Unknown signer', signerRole: 'unknown', signerWallet: '' };
};
const checkpointSignerFor = (checkpoint) => {
  const batch =
    DB.inputBatches.find((item) => item.id === checkpoint.batch) ||
    DB.produceBatches.find((item) => item.id === checkpoint.batch);
  return signerFor(checkpoint.by || batch?.transporter);
};
let corruptedMockBatch = null;
let corruptedMockItem = '';

function registrationFormData(payload) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(payload)) {
    if (key === 'documents') {
      for (const file of value || []) {
        if (typeof File !== 'undefined' && file instanceof File) formData.append('documents', file);
      }
    } else if (Array.isArray(value)) {
      const fieldName = key === 'certified_products' || key === 'crop_types' ? `${key}[]` : key;
      for (const item of value) formData.append(fieldName, String(item));
    } else {
      formData.append(key, String(value ?? ''));
    }
  }
  return formData;
}

function requireUser(...roles) {
  if (!currentUser) fail(401, 'Please sign in to continue.');
  if (roles.length && !roles.includes(currentUser.role))
    fail(403, 'You do not have permission to perform this action.');
  return currentUser;
}

function findOr404(collection, predicate, message = 'Record not found.') {
  const record = collection.find(predicate);
  if (!record) fail(404, message);
  return record;
}

function getBatch(id, type) {
  const collection = type === 'input' ? DB.inputBatches : DB.produceBatches;
  return findOr404(collection, (batch) => batch.id === id, 'Batch not found.');
}

function canAccessMockBatch(batch, user) {
  if (user.role === 'admin') return true;
  const isInput = DB.inputBatches.includes(batch);
  if (user.role === 'farmer') return batch.farmer === user.id;
  if (user.role === 'distributor') return isInput && batch.distributor === user.id;
  if (user.role === 'transporter') return batch.transporter === user.id;
  if (user.role === 'factory') return !isInput && batch.dest === user.id;
  return false;
}

function assertMockRole(...roles) {
  requireUser(...roles);
}

async function requestOrMock(mockOperation, method, path, body, options) {
  if (!USE_MOCK) return http(method, path, body, options);
  await ensureMockData();
  await delay();
  try {
    return normalizeApiResponse(clone(await mockOperation()));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) await handleUnauthorized();
    throw error;
  }
}

const auth = {
  async register(payload) {
    return requestOrMock(
      () => {
        const email = String(payload.email || '')
          .trim()
          .toLowerCase();
        if (!email || !payload.name || !payload.role) fail(422, 'Name, email and role are required.');
        if (!['farmer', 'distributor', 'transporter', 'factory'].includes(payload.role))
          fail(422, 'Choose a supported account role.');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
          fail(422, 'Enter a valid email address.', { errors: { email: 'Enter a valid email address.' } });
        if (!/^\+?[0-9\s()-]{7,20}$/.test(String(payload.phone || '')))
          fail(422, 'Enter a valid phone number.', { errors: { phone: 'Enter a valid phone number.' } });
        if (
          String(payload.password || '').length < 8 ||
          !/[A-Za-z]/.test(payload.password) ||
          !/\d/.test(payload.password)
        ) {
          fail(422, 'Use at least 8 characters with a letter and a number.', {
            errors: { password: 'Use at least 8 characters with a letter and a number.' },
          });
        }
        const roleErrors = {};
        if (payload.role === 'farmer') {
          if (!(Number(payload.land_size) > 0)) roleErrors.land_size = 'Enter a land size greater than zero.';
          if (!payload.crop_types?.length) roleErrors.crop_types = 'Choose at least one crop type.';
          if (!payload.bank_account_holder) roleErrors.bank_account_holder = 'This field is required.';
          if (!/^\d{8,18}$/.test(String(payload.bank_account_no || '')))
            roleErrors.bank_account_no = 'Enter an account number with 8–18 digits.';
          if (!/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(String(payload.bank_ifsc || '')))
            roleErrors.bank_ifsc = 'Enter a valid IFSC code.';
        } else if (payload.role === 'distributor') {
          if (!payload.company_name) roleErrors.company_name = 'This field is required.';
          if (!payload.license_number) roleErrors.license_number = 'This field is required.';
          if (!payload.certified_products?.length)
            roleErrors.certified_products_text = 'Add at least one certified product.';
        } else if (payload.role === 'transporter') {
          if (!/^MH-\d{2}-[A-Z]{2}-\d{4}$/i.test(String(payload.vehicle_number || '')))
            roleErrors.vehicle_number = 'Use vehicle format MH-12-AB-1234.';
          if (!payload.vehicle_type) roleErrors.vehicle_type = 'This field is required.';
          if (!payload.driver_name) roleErrors.driver_name = 'This field is required.';
        } else if (payload.role === 'factory') {
          if (!payload.factory_name) roleErrors.factory_name = 'This field is required.';
          if (!payload.license_number) roleErrors.license_number = 'This field is required.';
          if (!(Number(payload.capacity) > 0)) roleErrors.capacity = 'Enter a capacity greater than zero.';
        }
        if (Object.keys(roleErrors).length)
          fail(422, 'Check the required registration details.', { errors: roleErrors });
        if (
          DB.users.some((user) => user.email.toLowerCase() === email) ||
          DB.pendingUsers.some((user) => user.email?.toLowerCase() === email) ||
          DB.rejectedUsers.some((user) => user.email?.toLowerCase() === email)
        ) {
          fail(409, 'An account with this email already exists.');
        }
        if (payload.role === 'farmer' && (payload.crop_types || []).some((crop) => !CROPS.includes(crop))) {
          fail(422, 'Choose crop types from the supported list.', {
            errors: { crop_types: 'Choose crops from the supported list.' },
          });
        }
        if (
          payload.role === 'transporter' &&
          !/^MH-\d{2}-[A-Z]{2}-\d{4}$/.test(String(payload.vehicle_number || '').toUpperCase())
        ) {
          fail(422, 'Vehicle number must use the format MH-12-AB-1234.', {
            vehicle_number: 'Use format MH-12-AB-1234.',
          });
        }
        const pending = {
          ...payload,
          id: makeId('u'),
          name: String(payload.name).trim(),
          email,
          role: payload.role,
          region: payload.region || '',
          phone: payload.phone || '',
          status: 'pending',
          documents: (payload.documents || []).map((file) => (typeof file === 'string' ? file : file.name)),
          registeredAt: now(),
        };
        delete pending.password;
        mockCredentials.set(email, String(payload.password || ''));
        DB.pendingUsers.push(pending);
        return { message: 'Registration submitted for approval.', user: pending };
      },
      'POST',
      '/auth/register',
      USE_MOCK ? payload : registrationFormData(payload),
    );
  },

  async login(email, password) {
    const result = await requestOrMock(
      () => {
        const user = DB.users.find((item) => item.email.toLowerCase() === String(email).trim().toLowerCase());
        const normalizedEmail = String(email).trim().toLowerCase();
        if (!user) {
          if (DB.pendingUsers.some((item) => item.email?.toLowerCase() === normalizedEmail)) {
            fail(403, 'Pending approval. Your registration is awaiting admin review.', {
              state: 'pending_approval',
            });
          }
          const rejected = DB.rejectedUsers.find((item) => item.email?.toLowerCase() === normalizedEmail);
          if (rejected) {
            const reason = rejected.rejectionReason || 'No reason was provided.';
            fail(403, `Account rejected. Reason: ${reason}`, { state: 'rejected', rejectionReason: reason });
          }
          fail(401, 'Invalid email or password.');
        }
        if (user.status === 'suspended')
          fail(403, 'Account suspended. Contact the administrator.', { state: 'suspended' });
        if (password !== (mockCredentials.get(normalizedEmail) || mockDemoAccounts[user.role]?.password))
          fail(401, 'Invalid email or password.');
        currentUser = clone(user);
        setToken(`mock.${user.id}.${mockTx(user.id).slice(2)}`);
        state.user = currentUser;
        state.role = currentUser.role;
        state.page =
          { distributor: 'dist-dash', transporter: 'trans-dash' }[currentUser.role] ||
          `${currentUser.role}-dash`;
        return { user: currentUser, accessToken };
      },
      'POST',
      '/auth/login',
      { email, password },
    );
    if (!USE_MOCK) {
      if (['pending', 'pending_approval', 'rejected'].includes(result?.status || result?.state))
        return result;
      currentUser = result.user;
      setToken(result.accessToken);
      state.user = currentUser;
      state.role = currentUser.role;
      state.page =
        { distributor: 'dist-dash', transporter: 'trans-dash' }[currentUser.role] ||
        `${currentUser.role}-dash`;
    }
    return result;
  },

  async me() {
    if (!USE_MOCK) {
      if (!accessToken) {
        currentUser = null;
        state.user = null;
        state.role = null;
        return { user: null };
      }
      const result = await http('GET', '/auth/me');
      currentUser = result.user;
      state.user = currentUser;
      state.role = currentUser?.role || null;
      if (currentUser && state.page === 'login') {
        state.page =
          { distributor: 'dist-dash', transporter: 'trans-dash' }[currentUser.role] ||
          `${currentUser.role}-dash`;
      }
      return result;
    }
    await ensureMockData();
    await delay();
    const userId = accessToken?.split('.')[1];
    currentUser = DB.users.find((user) => user.id === userId) || null;
    if (!currentUser) {
      const hadToken = Boolean(accessToken);
      setToken(null);
      if (hadToken) await handleUnauthorized();
      fail(401, 'Your session has expired. Please sign in again.');
    }
    state.user = currentUser;
    state.role = currentUser.role;
    if (state.page === 'login') {
      state.page =
        { distributor: 'dist-dash', transporter: 'trans-dash' }[currentUser.role] ||
        `${currentUser.role}-dash`;
    }
    return { user: clone(currentUser) };
  },

  async logout() {
    const result = await requestOrMock(
      () => {
        setToken(null);
        currentUser = null;
        state.user = null;
        state.role = null;
        state.page = 'login';
        return { success: true };
      },
      'POST',
      '/auth/logout',
    );
    if (!USE_MOCK) {
      setToken(null);
      currentUser = null;
      state.user = null;
      state.role = null;
      state.page = 'login';
    }
    return result;
  },
};

const users = {
  async pending() {
    return requestOrMock(
      () => {
        assertMockRole('admin');
        return DB.pendingUsers;
      },
      'GET',
      '/users/pending',
    );
  },
  async approve(id) {
    return requestOrMock(
      () => {
        assertMockRole('admin');
        const pending = findOr404(DB.pendingUsers, (user) => user.id === id, 'Registration not found.');
        DB.pendingUsers = DB.pendingUsers.filter((user) => user.id !== id);
        const approved = {
          ...pending,
          verified: true,
          status: 'active',
          joinedAt: pending.registeredAt || now(),
          wallet: `0x${mockTx(id).slice(2, 42)}`,
          color: ROLE_COLORS[pending.role] || '#2F6B3C',
          meta: pending.meta || {},
        };
        DB.users.push(approved);
        return approved;
      },
      'POST',
      `/users/${encodeURIComponent(id)}/approve`,
    );
  },
  async reject(id, reason) {
    return requestOrMock(
      () => {
        assertMockRole('admin');
        if (typeof reason !== 'string' || reason.trim().length < 5)
          fail(422, 'Provide a rejection reason of at least 5 characters.');
        const pending = findOr404(DB.pendingUsers, (user) => user.id === id, 'Registration not found.');
        DB.pendingUsers = DB.pendingUsers.filter((user) => user.id !== id);
        DB.rejectedUsers.push({
          ...pending,
          status: 'rejected',
          rejectionReason: reason.trim(),
          rejectedAt: now(),
        });
        return { id: pending.id, rejected: true, rejectionReason: reason.trim() };
      },
      'POST',
      `/users/${encodeURIComponent(id)}/reject`,
      { reason },
    );
  },
  async suspend(id) {
    return requestOrMock(
      () => {
        assertMockRole('admin');
        const user = findOr404(DB.users, (item) => item.id === id, 'User not found.');
        if (user.role === 'admin') fail(409, 'Admin accounts cannot be suspended here.');
        user.status = 'suspended';
        return user;
      },
      'POST',
      `/users/${encodeURIComponent(id)}/suspend`,
    );
  },
  async activate(id) {
    return requestOrMock(
      () => {
        assertMockRole('admin');
        const user = findOr404(DB.users, (item) => item.id === id, 'User not found.');
        user.status = 'active';
        return user;
      },
      'POST',
      `/users/${encodeURIComponent(id)}/activate`,
    );
  },
  async list() {
    return requestOrMock(
      () => {
        const user = requireUser();
        if (user.role === 'admin')
          return DB.users.map((item) => ({
            ...item,
            wallet: `0x${mockTx(item.id).slice(2, 42)}`,
            joinedAt: item.joinedAt || item.registeredAt || null,
            status: item.status || 'active',
          }));
        if (user.role === 'distributor')
          return DB.users.filter(
            (member) => member.role === 'farmer' || (member.role === 'transporter' && member.verified),
          );
        fail(403, 'You cannot view the user directory.');
      },
      'GET',
      '/users',
    );
  },
};

const inputBatches = {
  async list() {
    return requestOrMock(
      () => {
        const user = requireUser();
        if (user.role === 'farmer') return DB.inputBatches.filter((batch) => batch.farmer === user.id);
        if (user.role === 'distributor')
          return DB.inputBatches.filter((batch) => batch.distributor === user.id);
        if (user.role === 'transporter')
          return DB.inputBatches.filter((batch) => batch.transporter === user.id);
        if (user.role === 'admin') return DB.inputBatches;
        fail(403, 'You cannot view input batches.');
      },
      'GET',
      '/input-batches',
    );
  },
  async get(id) {
    return requestOrMock(
      () => {
        const batch = getBatch(id, 'input');
        const user = requireUser();
        if (!canAccessMockBatch(batch, user)) fail(403, 'You cannot view this batch.');
        return batch;
      },
      'GET',
      `/input-batches/${encodeURIComponent(id)}`,
    );
  },
  async create(payload) {
    return requestOrMock(
      () => {
        const user = requireUser('distributor');
        const qty = Number(payload.qty);
        if (!payload.product || !Number.isFinite(qty) || qty <= 0)
          fail(422, 'Product and positive quantity are required.');
        if (payload.farmer)
          findOr404(
            DB.users,
            (member) => member.id === payload.farmer && member.role === 'farmer',
            'Farmer not found.',
          );
        const batch = {
          id: makeId('IB'),
          product: payload.product,
          type: payload.type || 'Fertilizer',
          cert: payload.cert || '',
          qty,
          unit: payload.unit || 'kg',
          mfg: payload.mfg || '',
          exp: payload.exp || '',
          farmer: payload.farmer || null,
          status: 'created',
          tx: { hash: mockTx(`${user.id}:${Date.now()}`), block: 48602, at: now() },
          createdAt: now(),
          farmerQty: qty,
          mismatch: false,
        };
        DB.inputBatches.unshift(batch);
        return batch;
      },
      'POST',
      '/input-batches',
      payload,
    );
  },
  async assign(id, payload) {
    return requestOrMock(
      () => {
        assertMockRole('distributor');
        const batch = getBatch(id, 'input');
        if (batch.status !== 'created')
          fail(409, 'Only a created batch can be assigned. Dispatches cannot be changed.');
        const farmer = findOr404(
          DB.users,
          (user) => user.id === payload.farmerId && user.role === 'farmer',
          'Farmer not found.',
        );
        const transporter = findOr404(
          DB.users,
          (user) => user.id === payload.transporterId && user.role === 'transporter' && user.verified,
          'Verified transporter not found.',
        );
        const assignedQty = Number(payload.qtyAssigned);
        if (!Number.isFinite(assignedQty) || assignedQty <= 0 || assignedQty > batch.qty) {
          fail(
            422,
            `Assigned quantity must be greater than zero and no more than ${batch.qty} ${batch.unit}.`,
            {
              errors: { qtyAssigned: `Enter a quantity from 0 to ${batch.qty}.` },
            },
          );
        }
        batch.farmer = farmer.id;
        batch.transporter = transporter.id;
        batch.distributor = currentUser.id;
        batch.assignedBy = currentUser.id;
        batch.assignedQty = assignedQty;
        batch.assignedAt = now();
        batch.status = 'dispatched';
        batch.tx = {
          ...batch.tx,
          hash: mockTx(`${id}:assign:${farmer.id}:${transporter.id}:${assignedQty}`),
          block: (batch.tx?.block || 48602) + 1,
          at: batch.assignedAt,
        };
        return batch;
      },
      'POST',
      `/input-batches/${encodeURIComponent(id)}/assign`,
      payload,
    );
  },
  async confirmReceipt(id, payload) {
    return requestOrMock(
      () => {
        const user = requireUser('farmer');
        const batch = getBatch(id, 'input');
        if (batch.farmer !== user.id) fail(403, 'This input batch is assigned to another farmer.');
        if (batch.status !== 'delivered') fail(409, 'Confirm receipt after the delivery scan.');
        const qtyReceived = Number(payload.qtyReceived);
        if (!Number.isFinite(qtyReceived) || qtyReceived <= 0)
          fail(422, 'Received quantity must be greater than zero.');
        const evaluation = evaluateReceipt(batch.assignedQty || batch.qty, qtyReceived);
        batch.farmerQty = qtyReceived;
        batch.mismatch = evaluation.mismatch;
        batch.diffPct = evaluation.diffPct;
        batch.receiptNote = String(payload.note || '').trim();
        batch.status = 'confirmed';
        const receipt = {
          id: makeId('RCPT'),
          batch: id,
          batchType: 'input',
          farmer: user.id,
          qtyReceived,
          note: batch.receiptNote,
          mismatch: batch.mismatch,
          at: now(),
          signedBy: user.id,
          tx: mockTx(`${id}:confirm:${qtyReceived}:${batch.receiptNote}`),
        };
        batch.assignedTx ||= clone(batch.tx);
        DB.receipts.push(receipt);
        batch.confirmedAt = receipt.at;
        batch.confirmedBy = user.id;
        batch.tx = { ...batch.tx, hash: receipt.tx, block: (batch.tx?.block || 48602) + 1, at: receipt.at };
        if (batch.mismatch) {
          DB.disputes.push({
            id: makeId('D'),
            batch: id,
            raisedBy: user.id,
            against: batch.distributor || 'u_dist',
            status: 'open',
            raisedAt: receipt.at,
            category: 'quantity',
            reason: `${receiptMismatchReason(batch.assignedQty || batch.qty, qtyReceived)}${batch.receiptNote ? ` Farmer note: ${batch.receiptNote}` : ''}`,
            resolution: '',
            tx: mockTx(`${id}:input-mismatch`),
            sideA: `Assigned ${batch.assignedQty || batch.qty} ${batch.unit}`,
            sideB: `Received ${qtyReceived} ${batch.unit}`,
          });
        }
        return { batch, receipt, mismatch: batch.mismatch };
      },
      'POST',
      `/input-batches/${encodeURIComponent(id)}/confirm-receipt`,
      payload,
    );
  },
};

const produceBatches = {
  async list() {
    return requestOrMock(
      () => {
        const user = requireUser();
        if (user.role === 'farmer') return DB.produceBatches.filter((batch) => batch.farmer === user.id);
        if (user.role === 'factory') return DB.produceBatches.filter((batch) => batch.dest === user.id);
        if (user.role === 'transporter')
          return DB.produceBatches.filter((batch) => batch.transporter === user.id);
        if (user.role === 'admin') return DB.produceBatches;
        fail(403, 'You cannot view produce batches.');
      },
      'GET',
      '/produce-batches',
    );
  },
  async get(id) {
    return requestOrMock(
      () => {
        const batch = getBatch(id, 'produce');
        const user = requireUser();
        if (!canAccessMockBatch(batch, user)) fail(403, 'You cannot view this batch.');
        return batch;
      },
      'GET',
      `/produce-batches/${encodeURIComponent(id)}`,
    );
  },
  async create(payload) {
    return requestOrMock(
      () => {
        const user = requireUser('farmer');
        const qty = Number(payload.qty ?? payload.declared);
        if (!payload.crop || !Number.isFinite(qty) || qty <= 0 || !payload.dest)
          fail(422, 'Crop, positive declared quantity and factory are required.');
        findOr404(
          DB.users,
          (member) => member.id === payload.dest && member.role === 'factory',
          'Factory not found.',
        );
        const batch = {
          id: makeId('PB'),
          farmer: user.id,
          crop: payload.crop,
          qty,
          declared: qty,
          unit: payload.unit || 'kg',
          grade: payload.grade || 'A',
          declaredGrade: payload.grade || 'A',
          pickup: payload.pickup || { lat: 18.506, lng: 73.857, label: `${user.name} Farm` },
          dest: payload.dest,
          status: 'created',
          tx: { hash: mockTx(`${user.id}:${Date.now()}`), block: 48602, at: now() },
        };
        DB.produceBatches.unshift(batch);
        return batch;
      },
      'POST',
      '/produce-batches',
      payload,
    );
  },
  async status(id) {
    return requestOrMock(
      () => {
        const batch = getBatch(id, 'produce');
        const user = requireUser();
        if (!canAccessMockBatch(batch, user)) fail(403, 'You cannot view this batch.');
        const pings = DB.gpsPings || [];
        return {
          id,
          status: batch.status,
          latestPing: pings.filter((ping) => ping.batch === id).at(-1) || null,
        };
      },
      'GET',
      `/produce-batches/${encodeURIComponent(id)}/status`,
    );
  },
  async receive(id, payload) {
    const mockOperation = () => {
      const user = requireUser('factory');
      const batch = getBatch(id, 'produce');
      if (batch.dest !== user.id) fail(403, 'This produce batch is assigned to another factory.');
      if (batch.status !== 'delivered') fail(409, 'Only delivered batches can be received.');
      const qtyReceived = Number(payload.qtyReceived);
      if (!Number.isFinite(qtyReceived) || qtyReceived <= 0 || !payload.gradeReceived)
        fail(422, 'Received quantity and grade are required.');
      const evaluation = evaluateReceipt(batch.declared, qtyReceived);
      const gradeDowngrade = isGradeDowngrade(batch.declaredGrade || batch.grade, payload.gradeReceived);
      const mismatch = evaluation.mismatch || gradeDowngrade;
      if (mismatch && !payload.photo?.hash)
        fail(422, 'A photo is required when the receipt is outside tolerance or the grade is downgraded.');
      batch.declaredTx ||= clone(batch.tx);
      const receipt = {
        id: makeId('RCPT'),
        batch: id,
        factory: user.id,
        qtyReceived,
        gradeReceived: payload.gradeReceived,
        photo: payload.photo
          ? { url: payload.photo.url, hash: payload.photo.hash, at: payload.photo.at || now() }
          : null,
        photoUrl: payload.photo?.url || payload.photoUrl || '',
        evidenceHash: payload.photo?.hash || '',
        mismatch,
        diffPct: evaluation.diffPct,
        direction: evaluation.direction,
        gradeDowngrade,
        at: now(),
        tx: mockTx(`${id}:receipt:${qtyReceived}:${payload.gradeReceived}`),
      };
      DB.receipts.push(receipt);
      batch.qty = qtyReceived;
      batch.grade = payload.gradeReceived;
      batch.gradeDowngrade = gradeDowngrade;
      batch.diffPct = evaluation.diffPct;
      batch.status = mismatch ? 'disputed' : 'received';
      receipt.signedBy = user.id;
      batch.tx = { ...batch.tx, hash: receipt.tx, block: 48603, at: receipt.at };
      if (mismatch) {
        DB.disputes.push({
          id: makeId('D'),
          batch: id,
          raisedBy: user.id,
          against: batch.farmer,
          status: 'open',
          raisedAt: receipt.at,
          category: gradeDowngrade ? 'quality' : 'quantity',
          reason: receiptMismatchReason(
            batch.declared,
            qtyReceived,
            batch.declaredGrade || batch.grade,
            payload.gradeReceived,
            evaluation,
          ),
          resolution: '',
          tx: mockTx(`${id}:mismatch`),
          sideA: `Declared ${batch.declared} ${batch.unit}`,
          sideB: `Received ${qtyReceived} ${batch.unit}`,
        });
      } else if (!DB.payments.some((payment) => payment.batch === id)) {
        const rate = Number(payload.agreedRate) || 40;
        const payment = {
          id: makeId('P'),
          batch: id,
          farmer: batch.farmer,
          factory: user.id,
          amount: Math.round(qtyReceived * rate),
          rate,
          rateSource: 'Agmarknet reference',
          status: 'pending',
          at: null,
          tx: null,
        };
        DB.payments.push(payment);
      }
      return {
        receipt,
        batch,
        mismatch,
        evaluation,
        gradeDowngrade,
        payment: DB.payments.find((item) => item.batch === id) || null,
      };
    };
    if (USE_MOCK)
      return requestOrMock(
        mockOperation,
        'POST',
        `/produce-batches/${encodeURIComponent(id)}/receive`,
        payload,
      );
    const body = new FormData();
    for (const [key, value] of Object.entries(payload)) {
      if (key === 'photo' && value?.blob) {
        body.append('photo', value.blob, value.name || 'receipt-evidence.jpg');
        body.append('photoHash', value.hash);
        body.append('photoAt', value.at || now());
      } else if (value !== undefined && value !== null)
        body.append(key, typeof value === 'object' ? JSON.stringify(value) : String(value));
    }
    return http('POST', `/produce-batches/${encodeURIComponent(id)}/receive`, body);
  },
};

const checkpoints = {
  async scan(payload) {
    const mockOperation = () => {
      const user = requireUser('transporter');
      if (!['input', 'produce'].includes(payload.batchType))
        fail(422, 'Batch type must be input or produce.');
      if (
        !payload.gps ||
        !Number.isFinite(Number(payload.gps.lat)) ||
        !Number.isFinite(Number(payload.gps.lng)) ||
        !['device', 'manual'].includes(payload.gps.source)
      )
        fail(422, 'A valid device or manual location is required.');
      if (payload.type === 'delivery' && !payload.photo?.hash)
        fail(422, 'Photo evidence is required for delivery.');
      const batchType = payload.batchType;
      const batch = getBatch(payload.batchId, batchType);
      if (batchType === 'input' && batch.transporter !== user.id)
        fail(403, 'This input batch is assigned to another transporter.');
      const type = payload.type;
      if (!['pickup', 'transit', 'delivery'].includes(type))
        fail(422, 'Checkpoint type must be pickup, transit, or delivery.');
      const existing = DB.checkpoints
        .filter(
          (item) =>
            item.batch === batch.id &&
            (item.batch_type ||
              (DB.inputBatches.some((candidate) => candidate.id === item.batch) ? 'input' : 'produce')) ===
              batchType,
        )
        .sort((a, b) => a.at.localeCompare(b.at));
      const types = existing.map((item) => item.type);
      const expected =
        types.length === 0
          ? 'pickup'
          : types.at(-1) === 'pickup'
            ? 'transit'
            : types.at(-1) === 'transit'
              ? 'delivery'
              : null;
      if (type !== expected)
        fail(
          409,
          expected
            ? `The next checkpoint must be ${expected}.`
            : 'This batch already has a delivery checkpoint.',
        );
      if (batchType === 'input' && type === 'pickup' && batch.status !== 'dispatched')
        fail(409, 'Input batch must be dispatched before pickup.');
      if (batchType === 'produce' && type === 'pickup' && batch.status !== 'created')
        fail(409, 'Produce batch must be created before pickup.');
      const checkpoint = {
        id: makeId('CP'),
        batch: batch.id,
        batch_type: batchType,
        type,
        by: user.id,
        gps: {
          lat: Number(payload.gps.lat),
          lng: Number(payload.gps.lng),
          accuracy: Number(payload.gps.accuracy) || null,
          source: payload.gps.source,
        },
        photo: payload.photo
          ? {
              url: URL.createObjectURL(payload.photo.blob),
              hash: payload.photo.hash,
              at: payload.photo.at || now(),
            }
          : null,
        at: now(),
        tx: mockTx(`${batch.id}:${type}:${existing.length}`),
      };
      DB.checkpoints.push(checkpoint);
      batch.status =
        batchType === 'input'
          ? type === 'delivery'
            ? 'delivered'
            : 'in_transit'
          : type === 'pickup'
            ? 'picked_up'
            : type === 'transit'
              ? 'in_transit'
              : 'delivered';
      batch.tx = {
        ...batch.tx,
        hash: checkpoint.tx,
        block: (batch.tx?.block || 48602) + 1,
        at: checkpoint.at,
      };
      return checkpoint;
    };
    if (USE_MOCK) return requestOrMock(mockOperation, 'POST', '/checkpoints/scan', payload);
    const body = new FormData();
    body.append('batchId', payload.batchId);
    body.append('batchType', payload.batchType);
    body.append('type', payload.type);
    body.append('gps', JSON.stringify(payload.gps));
    if (payload.photo?.blob) {
      body.append('photo', payload.photo.blob, payload.photo.name || 'checkpoint-evidence.jpg');
      body.append('photoHash', payload.photo.hash);
      body.append('photoAt', payload.photo.at || now());
    }
    return http('POST', '/checkpoints/scan', body);
  },
  async ping(batchId, gps) {
    return requestOrMock(
      () => {
        const user = requireUser('transporter');
        const batch =
          DB.produceBatches.find((item) => item.id === batchId) ||
          DB.inputBatches.find((item) => item.id === batchId);
        if (!batch) fail(404, 'Batch not found.');
        if (!['picked_up', 'in_transit'].includes(batch.status))
          fail(409, 'GPS pings are only accepted for active deliveries.');
        const ping = {
          batch: batchId,
          by: user.id,
          gps: {
            lat: Number(gps.lat),
            lng: Number(gps.lng),
            accuracy: Number(gps.accuracy) || null,
            source: 'device',
          },
          at: now(),
        };
        DB.gpsPings ||= [];
        DB.gpsPings.push(ping);
        return ping;
      },
      'POST',
      `/checkpoints/${encodeURIComponent(batchId)}/ping`,
      { gps },
    );
  },
  async listFor(batchId) {
    return requestOrMock(
      () => {
        const batch =
          DB.produceBatches.find((item) => item.id === batchId) ||
          DB.inputBatches.find((item) => item.id === batchId);
        if (!batch) fail(404, 'Batch not found.');
        const user = requireUser();
        const canRead = canAccessMockBatch(batch, user);
        if (!canRead) fail(403, 'You cannot view checkpoints for this batch.');
        return DB.checkpoints
          .filter(
            (item) =>
              item.batch === batchId &&
              (item.batch_type || (DB.inputBatches.includes(batch) ? 'input' : 'produce')) ===
                (DB.inputBatches.includes(batch) ? 'input' : 'produce'),
          )
          .sort((a, b) => a.at.localeCompare(b.at))
          .map((item) => ({ ...item, ...checkpointSignerFor(item) }));
      },
      'GET',
      `/checkpoints/${encodeURIComponent(batchId)}`,
    );
  },
};

const payments = {
  async list() {
    return requestOrMock(
      () => {
        const user = requireUser();
        const permitted =
          user.role === 'farmer'
            ? DB.payments.filter((item) => item.farmer === user.id)
            : user.role === 'factory'
              ? DB.payments.filter((item) => item.factory === user.id)
              : user.role === 'admin'
                ? DB.payments
                : null;
        if (permitted)
          return permitted.map((payment) => ({
            ...payment,
            receipt: DB.receipts.find((receipt) => receipt.batch === payment.batch) || null,
            openDispute: DB.disputes.some(
              (dispute) => dispute.batch === payment.batch && dispute.status === 'open',
            ),
          }));
        fail(403, 'You cannot view payments.');
      },
      'GET',
      '/payments',
    );
  },
  async create(payload) {
    return requestOrMock(
      () => {
        const user = requireUser('factory');
        const batch = getBatch(payload.batchId, 'produce');
        if (batch.dest !== user.id) fail(403, 'This batch belongs to another factory.');
        const adjustedDispute = DB.disputes
          .filter(
            (item) =>
              item.batch === batch.id && item.status === 'resolved' && item.outcome === 'adjusted_payment',
          )
          .at(-1);
        if (batch.status !== 'received' && !adjustedDispute)
          fail(409, 'Payment can only be created after a verified receipt or adjusted-payment resolution.');
        if (DB.disputes.some((item) => item.batch === batch.id && item.status === 'open'))
          fail(409, 'Payment cannot be created while this batch has an open dispute.');
        const existing = DB.payments.filter((item) => item.batch === batch.id);
        if (
          existing.length &&
          (!adjustedDispute || existing.some((item) => !adjustedDispute.priorPaymentIds?.includes(item.id)))
        ) {
          fail(409, 'A payment entry already exists for this batch.');
        }
        const amount = Number(payload.amount);
        const rate = Number(payload.rate) || amount / batch.qty;
        const qty = DB.receipts.find((item) => item.batch === batch.id)?.qtyReceived || batch.qty;
        if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(rate) || rate <= 0)
          fail(422, 'Payment amount and agreed rate must be greater than zero.');
        if (Math.round(qty * rate) !== Math.round(amount))
          fail(422, 'Payment amount must equal received quantity multiplied by the agreed rate.');
        const payment = {
          id: makeId('P'),
          batch: batch.id,
          factory: user.id,
          farmer: batch.farmer,
          amount,
          rate,
          rateSource: 'Agmarknet reference',
          status: 'pending',
          at: null,
          tx: null,
        };
        DB.payments.push(payment);
        return payment;
      },
      'POST',
      '/payments',
      payload,
    );
  },
  async updatePending(id, payload) {
    return requestOrMock(
      () => {
        const user = requireUser('factory');
        const payment = findOr404(DB.payments, (item) => item.id === id, 'Payment not found.');
        if (payment.factory !== user.id) fail(403, 'This payment belongs to another factory.');
        if (payment.status !== 'pending') fail(409, 'Only pending payments can be updated.');
        if (
          DB.disputes.some(
            (item) =>
              item.batch === payment.batch &&
              item.status === 'resolved' &&
              item.outcome === 'adjusted_payment' &&
              item.priorPaymentIds?.includes(payment.id),
          )
        ) {
          fail(409, 'This payment entry was replaced after dispute resolution; create a new entry instead.');
        }
        if (DB.disputes.some((item) => item.batch === payment.batch && item.status === 'open'))
          fail(409, 'Payment cannot be edited while this batch has an open dispute.');
        const amount = Number(payload.amount);
        const rate = Number(payload.rate);
        if (!Number.isFinite(amount) || amount <= 0 || !Number.isFinite(rate) || rate <= 0)
          fail(422, 'Enter a positive amount and agreed rate.');
        const qty =
          DB.receipts.find((item) => item.batch === payment.batch)?.qtyReceived ||
          DB.produceBatches.find((item) => item.id === payment.batch)?.qty;
        if (Math.round(qty * rate) !== Math.round(amount))
          fail(422, 'Payment amount must equal received quantity multiplied by the agreed rate.');
        payment.amount = amount;
        payment.rate = rate;
        payment.rateSource = 'Agmarknet reference';
        return payment;
      },
      'PATCH',
      `/payments/${encodeURIComponent(id)}`,
      payload,
    );
  },
  async markPaid(id, payload) {
    return requestOrMock(
      () => {
        const user = requireUser('factory');
        const payment = findOr404(DB.payments, (item) => item.id === id, 'Payment not found.');
        if (payment.factory !== user.id) fail(403, 'This payment belongs to another factory.');
        if (payment.status !== 'pending') fail(409, 'Only pending payments can be marked paid.');
        if (
          DB.disputes.some(
            (item) =>
              item.batch === payment.batch &&
              item.status === 'resolved' &&
              item.outcome === 'adjusted_payment' &&
              item.priorPaymentIds?.includes(payment.id),
          )
        ) {
          fail(409, 'This payment entry was replaced after dispute resolution; create a new entry instead.');
        }
        if (DB.disputes.some((item) => item.batch === payment.batch && item.status === 'open'))
          fail(409, 'Payment cannot be released while this batch has an open dispute.');
        if (!String(payload?.reference || '').trim())
          fail(422, 'Enter a payment reference (UTR or cheque number).');
        payment.status = 'paid';
        payment.reference = String(payload.reference).trim();
        payment.at = now();
        payment.tx = mockTx(`${id}:paid`);
        return payment;
      },
      'POST',
      `/payments/${encodeURIComponent(id)}/mark-paid`,
      payload,
    );
  },
};

const disputes = {
  async list() {
    return requestOrMock(
      () => {
        const user = requireUser();
        if (user.role === 'admin') return DB.disputes;
        if (user.role === 'farmer')
          return DB.disputes.filter((item) => {
            const batch =
              DB.produceBatches.find((produce) => produce.id === item.batch) ||
              DB.inputBatches.find((input) => input.id === item.batch);
            return batch?.farmer === user.id;
          });
        if (user.role === 'factory')
          return DB.disputes.filter((item) => item.raisedBy === user.id || item.against === user.id);
        fail(403, 'You cannot view disputes.');
      },
      'GET',
      '/disputes',
    );
  },
  async raise(payload) {
    const mockOperation = () => {
      const user = requireUser('farmer', 'factory');
      const batch = getBatch(payload.batchId, 'produce');
      if (user.role === 'farmer' && batch.farmer !== user.id)
        fail(403, 'You can only dispute your own produce batches.');
      if (user.role === 'factory' && batch.dest !== user.id)
        fail(403, 'You can only dispute batches assigned to your factory.');
      if (!['quantity', 'quality', 'payment', 'other'].includes(payload.category))
        fail(422, 'Choose a dispute category.');
      if (!payload.reason?.trim()) fail(422, 'A dispute reason is required.');
      if (DB.disputes.some((item) => item.batch === batch.id && item.status === 'open'))
        fail(409, 'An open dispute already exists for this batch.');
      const dispute = {
        id: makeId('D'),
        batch: batch.id,
        raisedBy: user.id,
        against: user.role === 'farmer' ? batch.dest : batch.farmer,
        status: 'open',
        raisedAt: now(),
        category: payload.category,
        reason: payload.reason.trim(),
        photo: payload.photo
          ? { url: payload.photo.url, hash: payload.photo.hash, at: payload.photo.at || now() }
          : null,
        resolution: '',
        tx: mockTx(`${batch.id}:dispute:${Date.now()}`),
      };
      DB.disputes.push(dispute);
      batch.status = 'disputed';
      return dispute;
    };
    if (USE_MOCK) return requestOrMock(mockOperation, 'POST', '/disputes', payload);
    const body = new FormData();
    for (const [key, value] of Object.entries(payload)) {
      if (key === 'photo' && value?.blob) {
        body.append('photo', value.blob, value.name || 'dispute-evidence.jpg');
        body.append('photoHash', value.hash);
      } else if (value !== undefined && value !== null) body.append(key, String(value));
    }
    return http('POST', '/disputes', body);
  },
  async review(id) {
    return requestOrMock(
      () => {
        requireUser('admin');
        const dispute = findOr404(DB.disputes, (item) => item.id === id, 'Dispute not found.');
        const batch =
          DB.produceBatches.find((item) => item.id === dispute.batch) ||
          DB.inputBatches.find((item) => item.id === dispute.batch);
        if (!batch) fail(404, 'Disputed batch not found.');
        const input = DB.inputBatches.includes(batch);
        const receipt = DB.receipts.find((item) => item.batch === batch.id) || null;
        return {
          dispute,
          batch,
          batchType: input ? 'input' : 'produce',
          receipt,
          farmer: DB.users.find((item) => item.id === batch.farmer) || null,
          factory: DB.users.find((item) => item.id === (batch.dest || receipt?.factory)) || null,
          checkpoints: DB.checkpoints
            .filter(
              (item) =>
                item.batch === batch.id &&
                (item.batch_type || (input ? 'input' : 'produce')) === (input ? 'input' : 'produce'),
            )
            .sort((a, b) => a.at.localeCompare(b.at)),
        };
      },
      'GET',
      `/disputes/${encodeURIComponent(id)}/review`,
    );
  },
  async resolve(id, payload) {
    return requestOrMock(
      () => {
        assertMockRole('admin');
        const dispute = findOr404(DB.disputes, (item) => item.id === id, 'Dispute not found.');
        if (dispute.status !== 'open') fail(409, 'Only open disputes can be resolved.');
        const resolution = typeof payload === 'string' ? payload : payload?.notes;
        if (!resolution?.trim() || resolution.trim().length < 20)
          fail(422, 'Resolution notes must be at least 20 characters.');
        const outcome = typeof payload === 'string' ? 'no_action' : payload?.outcome;
        if (!['farmer', 'factory', 'adjusted_payment', 'no_action'].includes(outcome))
          fail(422, 'Choose a resolution outcome.');
        if (typeof payload !== 'string' && payload?.adjustedAmount && Number(payload.adjustedAmount) <= 0)
          fail(422, 'Adjusted amount must be greater than zero.');
        dispute.status = 'resolved';
        dispute.resolution = resolution.trim();
        dispute.outcome = outcome;
        dispute.adjustedAmount = typeof payload === 'string' ? null : Number(payload.adjustedAmount) || null;
        dispute.priorPaymentIds =
          outcome === 'adjusted_payment'
            ? DB.payments.filter((item) => item.batch === dispute.batch).map((item) => item.id)
            : [];
        dispute.resolvedBy = currentUser.id;
        dispute.resolvedAt = now();
        return dispute;
      },
      'POST',
      `/disputes/${encodeURIComponent(id)}/resolve`,
      typeof payload === 'string' ? { notes: payload } : payload,
    );
  },
};

function notificationsFor(user) {
  const records = [];
  const add = (id, title, desc, tone, iconName, at, recipients, batch) => {
    if (recipients.includes(user.id) || user.role === 'admin') {
      const previous = DB.notifications.find((item) => item.id === `${user.id}:${id}`);
      records.push({ id, title, desc, tone, icon: iconName, at, batch, read: previous?.read || false });
    }
  };
  for (const dispute of DB.disputes) {
    const batch =
      DB.produceBatches.find((item) => item.id === dispute.batch) ||
      DB.inputBatches.find((item) => item.id === dispute.batch);
    if (!batch) continue;
    const recipients = [batch.farmer, batch.dest, dispute.raisedBy, dispute.against].filter(Boolean);
    add(
      `${dispute.id}:opened`,
      'Dispute opened',
      `${dispute.batch} · ${dispute.reason}`,
      'red',
      'gavel',
      dispute.raisedAt,
      recipients,
      dispute.batch,
    );
    if (dispute.status === 'resolved' && dispute.resolvedAt) {
      add(
        `${dispute.id}:resolved`,
        'Dispute resolved',
        `${dispute.batch} · ${dispute.outcome || dispute.resolution}`,
        'blue',
        'check-check',
        dispute.resolvedAt,
        [...recipients, dispute.resolvedBy],
        dispute.batch,
      );
    }
  }
  for (const payment of DB.payments.filter((item) => item.status === 'paid')) {
    add(
      `${payment.id}:paid`,
      'Payment marked paid',
      `${payment.batch} · ${new Intl.NumberFormat(getLocale(), { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(payment.amount))}`,
      'green',
      'banknote',
      payment.at,
      [payment.farmer, payment.factory],
      payment.batch,
    );
  }
  for (const checkpoint of DB.checkpoints) {
    const batch =
      DB.produceBatches.find((item) => item.id === checkpoint.batch) ||
      DB.inputBatches.find((item) => item.id === checkpoint.batch);
    if (!batch) continue;
    add(
      `${checkpoint.id}:checkpoint`,
      'Checkpoint logged',
      `${batch.id} · ${checkpoint.type}`,
      'amber',
      'map-pin',
      checkpoint.at,
      [batch.farmer, batch.dest, checkpoint.by],
      batch.id,
    );
  }
  return records.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

const notifications = {
  async list() {
    return requestOrMock(
      () => {
        const user = requireUser();
        return notificationsFor(user);
      },
      'GET',
      '/notifications',
    );
  },
  async markRead(id) {
    return requestOrMock(
      () => {
        const user = requireUser();
        const userNotificationId = `${user.id}:${id}`;
        const existing = DB.notifications.find((item) => item.id === userNotificationId);
        if (existing) existing.read = true;
        else DB.notifications.push({ id: userNotificationId, read: true });
        return { id, read: true };
      },
      'PATCH',
      `/notifications/${encodeURIComponent(id)}/read`,
    );
  },
  async markAllRead() {
    return requestOrMock(
      () => {
        const user = requireUser();
        for (const item of notificationsFor(user)) {
          const id = `${user.id}:${item.id}`;
          if (!DB.notifications.some((record) => record.id === id)) DB.notifications.push({ id, read: true });
          else DB.notifications.find((record) => record.id === id).read = true;
        }
        return { ok: true };
      },
      'PATCH',
      '/notifications/read-all',
    );
  },
};

const market = {
  async prices(crop) {
    const result = await requestOrMock(
      () => {
        requireUser();
        const prices = {
          Wheat: [42.1, 42.8, 43.5, 43.0, 44.2, 44.9, 45.6, 45.1, 46.0, 46.8, 47.2, 47.9],
          'Paddy Rice': [24.5, 24.9, 25.4, 25.1, 26.0, 26.4, 26.9, 27.2, 27.0, 27.6, 28.1, 28.4],
          Tomato: [31.0, 29.8, 33.5, 38.2, 41.0, 36.4, 34.1, 37.8, 40.5, 43.2, 39.6, 36.8],
          Onion: [28.4, 29.1, 27.6, 30.2, 32.8, 34.5, 31.9, 29.4, 33.1, 35.7, 34.0, 31.5],
          Sugarcane: [33.0, 33.4, 33.8, 34.1, 34.5, 34.9, 35.2, 34.8, 35.5, 35.9, 36.2, 36.5],
          Chickpea: [48.2, 48.9, 49.5, 50.1, 49.6, 51.0, 51.8, 52.4, 51.9, 53.1, 53.8, 54.2],
        };
        if (crop) return prices[crop] ? { crop, prices: prices[crop] } : fail(404, 'Crop prices not found.');
        return prices;
      },
      'GET',
      `/market/prices${crop ? `?crop=${encodeURIComponent(crop)}` : ''}`,
    );
    const length = crop ? result.prices.length : Object.values(result).find(Array.isArray)?.length || 0;
    const today = new Date();
    const dates = Array.from({ length }, (_, index) => {
      const monthsBack = length - index - 1;
      const month = today.getMonth() - monthsBack;
      const year = today.getFullYear() + Math.floor(month / 12);
      const monthIndex = ((month % 12) + 12) % 12;
      const day =
        index === length - 1
          ? today.getDate()
          : Math.min(today.getDate(), new Date(year, monthIndex + 1, 0).getDate());
      return new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);
    });
    return { ...result, dates };
  },
};

const verify = {
  async lookup(batchId) {
    return requestOrMock(
      () => {
        const batch =
          DB.produceBatches.find((item) => item.id === batchId) ||
          DB.inputBatches.find((item) => item.id === batchId);
        if (!batch) fail(404, 'Batch not found.');
        const input = DB.inputBatches.includes(batch);
        const batchType = input ? 'input' : 'produce';
        const checkpoints = DB.checkpoints
          .filter(
            (item) =>
              item.batch === batchId && (item.batch_type || (input ? 'input' : 'produce')) === batchType,
          )
          .sort((a, b) => a.at.localeCompare(b.at));
        const receipt =
          DB.receipts.find(
            (item) =>
              item.batch === batchId && (item.batchType || (input ? 'input' : 'produce')) === batchType,
          ) || null;
        const payment = DB.payments.find((item) => item.batch === batchId) || null;
        const dispute = DB.disputes.find((item) => item.batch === batchId) || null;
        const onChainRecord = mockOnChainRecords.get(batchId) || clone(integrityRecord(batch));
        if (!mockOnChainRecords.has(batchId)) mockOnChainRecords.set(batchId, clone(onChainRecord));
        const computedRecord = integrityRecord(batch);
        const differingFields = Object.keys(onChainRecord)
          .filter((field) => String(onChainRecord[field] ?? '') !== String(computedRecord[field] ?? ''))
          .map((field) => ({ field, onChain: onChainRecord[field], current: computedRecord[field] }));

        const createdBy = input ? batch.distributor || batch.assignedBy : batch.farmer;
        const events = [
          {
            id: `${batch.id}:created`,
            label: input ? 'Input batch created / dispatched' : 'Produce batch created',
            tx: input ? batch.assignedTx || batch.tx : batch.declaredTx || batch.tx,
            ...signerFor(createdBy),
            at: input ? batch.assignedAt || batch.tx?.at : batch.tx?.at,
          },
          ...checkpoints.map((item) => ({
            id: item.id,
            label: `${item.type[0].toUpperCase()}${item.type.slice(1)} checkpoint`,
            tx: item.tx,
            block: item.block ?? item.blockNumber,
            at: item.at,
            ...checkpointSignerFor(item),
          })),
        ];
        if (receipt)
          events.push({
            id: receipt.id,
            label: input ? 'Farmer receipt confirmed' : 'Factory receipt recorded',
            tx: receipt.tx,
            block: receipt.block ?? receipt.blockNumber,
            at: receipt.at,
            ...signerFor(
              receipt.signedBy || receipt.farmer || receipt.factory || (input ? batch.farmer : batch.dest),
            ),
          });
        if (payment)
          events.push({
            id: payment.id,
            label: payment.status === 'paid' ? 'Payment marked paid' : 'Payment pending',
            tx: payment.tx,
            block: payment.block ?? payment.blockNumber,
            at: payment.at || payment.createdAt,
            ...signerFor(payment.factory || batch.dest),
            status: payment.status,
          });
        if (dispute)
          events.push({
            id: dispute.id,
            label: dispute.status === 'resolved' ? 'Dispute resolved' : 'Dispute opened',
            tx: dispute.tx,
            block: dispute.block ?? dispute.blockNumber,
            at: dispute.resolvedAt || dispute.raisedAt,
            ...signerFor(dispute.raisedBy),
            status: dispute.status,
          });
        return {
          batch: {
            ...batch,
            ...(batch.assignedBy || batch.distributor
              ? {
                  ...signerFor(batch.assignedBy || batch.distributor),
                  assignedByName: signerFor(batch.assignedBy || batch.distributor).signerName,
                  assignedByRole: signerFor(batch.assignedBy || batch.distributor).signerRole,
                  assignedByWallet: signerFor(batch.assignedBy || batch.distributor).signerWallet,
                }
              : {}),
            ...(batch.confirmedBy
              ? {
                  confirmedByName: signerFor(batch.confirmedBy).signerName,
                  confirmedByRole: signerFor(batch.confirmedBy).signerRole,
                  confirmedByWallet: signerFor(batch.confirmedBy).signerWallet,
                }
              : {}),
          },
          batchType,
          checkpoints: checkpoints.map((item) => ({ ...item, ...checkpointSignerFor(item) })),
          receipt,
          payment,
          dispute,
          events,
          onChainRecord,
          onChainHash: mockTx(JSON.stringify(onChainRecord)),
          computedHash: mockTx(JSON.stringify(computedRecord)),
          differingFields,
          latestPing: DB.gpsPings?.filter((item) => item.batch === batchId).at(-1) || null,
        };
      },
      'GET',
      `/verify/${encodeURIComponent(batchId)}`,
      undefined,
      { public: true },
    );
  },
  async toggleDemoCorruption() {
    if (!USE_MOCK) fail(403, 'The demo integrity toggle is only available in mock mode.');
    await ensureMockData();
    await delay();
    if (corruptedMockBatch) {
      corruptedMockBatch[corruptedMockItem] = corruptedMockBatch.__demoOriginalValue;
      delete corruptedMockBatch.__demoOriginalValue;
      const id = corruptedMockBatch.id;
      corruptedMockBatch = null;
      corruptedMockItem = '';
      return { corrupted: false, batchId: id };
    }
    const batch = DB.produceBatches[0] || DB.inputBatches[0];
    if (!batch) fail(404, 'There is no mock batch to corrupt.');
    if (!mockOnChainRecords.has(batch.id)) mockOnChainRecords.set(batch.id, clone(integrityRecord(batch)));
    corruptedMockItem = DB.inputBatches.includes(batch) ? 'product' : 'crop';
    batch.__demoOriginalValue = batch[corruptedMockItem];
    batch[corruptedMockItem] = `${batch[corruptedMockItem]} · altered`;
    corruptedMockBatch = batch;
    return { corrupted: true, batchId: batch.id, field: corruptedMockItem };
  },
};

const chain = {
  async status() {
    return requestOrMock(
      () => {
        DB.chainWrites ||= [];
        const failedWrites = DB.chainWrites.filter((write) => write.status === 'failed');
        const queuedWrites = DB.chainWrites.filter((write) => write.status === 'pending').length;
        return {
          network: CHAIN.network,
          chainId: CHAIN.chainId,
          blockNumber: state.chainBlockNumber,
          simulated: CHAIN.simulated,
          lastEventSyncedAt:
            [...DB.checkpoints, ...DB.receipts, ...DB.payments, ...DB.disputes]
              .map((event) => event.at || event.raisedAt || event.resolvedAt)
              .filter(Boolean)
              .sort()
              .at(-1) || null,
          pendingWrites: CHAIN.simulated
            ? Math.min(2, queuedWrites + (state.chainBlockNumber % 2))
            : queuedWrites,
          failedWrites: clone(failedWrites),
        };
      },
      'GET',
      '/chain/status',
    );
  },
  async retryFailedWrites() {
    return requestOrMock(
      () => {
        assertMockRole('admin');
        DB.chainWrites ||= [];
        const failed = DB.chainWrites.filter((write) => write.status === 'failed');
        failed.forEach((write) => {
          write.status = 'pending';
          write.retriedAt = now();
        });
        return { retried: failed.length };
      },
      'POST',
      '/chain/retry-failed-writes',
    );
  },
};

const analytics = {
  async summary() {
    return requestOrMock(
      () => {
        requireUser('admin');
        const farmers = DB.users.filter((user) => user.role === 'farmer');
        const factories = DB.users.filter((user) => user.role === 'factory');
        const allBatches = [...DB.inputBatches, ...DB.produceBatches];
        const mismatches = allBatches.filter((batch) => batch.mismatch || batch.status === 'disputed');
        const rateByParty = (party, batchField, collections) =>
          party
            .map((user) => {
              const batches = collections.filter((batch) => batch[batchField] === user.id);
              const flagged = batches.filter((batch) => batch.mismatch || batch.status === 'disputed').length;
              return {
                label: user.name,
                rate: batches.length ? (flagged / batches.length) * 100 : 0,
                count: batches.length,
              };
            })
            .filter((item) => item.count);
        const deliveryDurations = DB.checkpoints.reduce((groups, checkpoint) => {
          const group = (groups[checkpoint.batch] ||= {});
          group[checkpoint.type] = checkpoint.at;
          return groups;
        }, {});
        const deliveryHours = Object.values(deliveryDurations)
          .filter((item) => item.pickup && item.delivery)
          .map((item) => (new Date(item.delivery).getTime() - new Date(item.pickup).getTime()) / 3600000)
          .filter((hours) => hours >= 0);
        const resolvedHours = DB.disputes
          .filter((item) => item.status === 'resolved' && item.resolvedAt)
          .map((item) => (new Date(item.resolvedAt).getTime() - new Date(item.raisedAt).getTime()) / 3600000)
          .filter((hours) => hours >= 0);
        const payments = ['pending', 'paid'].map((status) => {
          const matching = DB.payments.filter((payment) => payment.status === status);
          return {
            status,
            count: matching.length,
            amount: matching.reduce((sum, payment) => sum + Number(payment.amount || 0), 0),
          };
        });
        const assigned = DB.inputBatches.filter((batch) => batch.status !== 'created');
        return {
          mismatchCount: mismatches.length,
          farmerMismatch: rateByParty(farmers, 'farmer', allBatches),
          factoryMismatch: rateByParty(factories, 'dest', DB.produceBatches),
          averageDeliveryHours: deliveryHours.length
            ? deliveryHours.reduce((sum, hours) => sum + hours, 0) / deliveryHours.length
            : null,
          deliverySampleSize: deliveryHours.length,
          averageDisputeResolutionHours: resolvedHours.length
            ? resolvedHours.reduce((sum, hours) => sum + hours, 0) / resolvedHours.length
            : null,
          resolvedDisputeCount: resolvedHours.length,
          payments,
          inputReceiptRate: assigned.length
            ? (assigned.filter((batch) => batch.status === 'confirmed').length / assigned.length) * 100
            : null,
          inputReceiptCount: assigned.length,
        };
      },
      'GET',
      '/admin/analytics',
    );
  },
};

const activity = {
  async list() {
    return requestOrMock(
      () => {
        requireUser('admin');
        const entries = [];
        for (const batch of [...DB.inputBatches, ...DB.produceBatches]) {
          const input = DB.inputBatches.includes(batch);
          const creator = input ? batch.distributor || batch.assignedBy : batch.farmer;
          entries.push({
            id: `${batch.id}:created`,
            batch: batch.id,
            label: input ? 'Input batch created / dispatched' : 'Produce batch created',
            at: input ? batch.assignedAt || batch.tx?.at : batch.tx?.at,
            tx: input ? batch.assignedTx || batch.tx : batch.declaredTx || batch.tx,
            ...signerFor(creator),
          });
        }
        for (const item of DB.checkpoints)
          entries.push({
            id: item.id,
            batch: item.batch,
            label: `${item.type[0].toUpperCase()}${item.type.slice(1)} checkpoint`,
            at: item.at,
            tx: item.tx,
            ...checkpointSignerFor(item),
          });
        for (const receipt of DB.receipts)
          entries.push({
            id: receipt.id,
            batch: receipt.batch,
            label: 'Receipt recorded',
            at: receipt.at,
            tx: receipt.tx,
            ...signerFor(receipt.signedBy || receipt.farmer || receipt.factory),
          });
        for (const payment of DB.payments)
          entries.push({
            id: payment.id,
            batch: payment.batch,
            label: `Payment ${payment.status}`,
            at: payment.at || payment.createdAt,
            tx: payment.tx,
            ...signerFor(payment.factory),
          });
        for (const dispute of DB.disputes)
          entries.push({
            id: dispute.id,
            batch: dispute.batch,
            label: `Dispute ${dispute.status}`,
            at: dispute.resolvedAt || dispute.raisedAt,
            tx: dispute.tx,
            ...signerFor(dispute.raisedBy),
          });
        return entries.filter((item) => item.at).sort((a, b) => b.at.localeCompare(a.at));
      },
      'GET',
      '/admin/activity',
    );
  },
};

/** @type {import('./api.types').ApiContract} */
export const api = {
  auth,
  users,
  inputBatches,
  produceBatches,
  checkpoints,
  payments,
  disputes,
  notifications,
  market,
  verify,
  chain,
  analytics,
  activity,
};

export { USE_MOCK };
