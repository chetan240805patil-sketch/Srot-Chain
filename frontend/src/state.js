export const state = {
  user: null,
  page: 'login',
  role: null,
  roleSel: 'farmer',
  loginEmail: '',
  loginPassword: '',
  demoLoginRole: null,
  demoSession: typeof sessionStorage !== 'undefined' && sessionStorage.getItem('srot-demo-session') === 'true',
  loginSheetOpen: false,
  loginSlide: 0,
  sideOpen: false,
  search: '',
  charts: [],
  mapTimer: null,
  liveWatchId: null,
  livePingTimer: null,
  liveBatchId: null,
  liveBatchType: null,
  liveGpsFix: null,
  checkpointGpsFix: null,
  checkpointEvidence: null,
  receiptEvidence: null,
  disputeEvidence: null,
  liveMapInstances: new Map(),
  liveMapTimer: null,
  chainBlockNumber: 48602,
  toastStack: [],
  notifications: [],
  notificationsOpen: false,
  navCounts: { approvals: 0, disputes: 0 },
  requestInFlight: false,
  registerDraft: {},
  registerStep: 1,
  registrationMessage: null,
  authNotice: null,
  loginError: null,
  profileOpen: false,
  selectedApproval: null,
  selectedRejectUser: null,
  createdBatch: null,
  selectedPaymentId: null,
  selectedInputReceipt: null,
  ledgerFilters: null,
  adminUserFilters: { role: '', search: '' },
  assignmentBatchId: null,
  scanBatchKey: null,
  disputeDraft: null,
  paymentPollTimer: null,
  paymentStatusSnapshot: {},
  verifyBatchId: '',
  verifyLookup: false,
  verifyResult: null,
  verifyReturnTo: null,
  verifyReturnScroll: 0,
  verifyReturnSearch: '',
  verifyOriginPushed: false,
  verifyRouteError: false,
  verifyAutoLookup: false,
  renderRequestId: 0,
};

export function setDemoSession(enabled) {
  state.demoSession = Boolean(enabled);
  if (typeof sessionStorage === 'undefined') return;
  if (state.demoSession) sessionStorage.setItem('srot-demo-session', 'true');
  else sessionStorage.removeItem('srot-demo-session');
}

const THEME_KEY = 'srot-chain-theme';

export function effectiveTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

export function setTheme(theme, persist = true) {
  const next = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  document.documentElement.style.colorScheme = next;
  if (persist) localStorage.setItem(THEME_KEY, next);
}

export function initializeTheme() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch (_) { saved = null; }
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  setTheme(saved === 'dark' || saved === 'light' ? saved : (systemDark ? 'dark' : 'light'), false);
}
