import { state } from './state.js';
import { api, ApiError } from './services/api.js';
import { esc, initials, inr, fmtDate, fmtTime, shortHash } from './utils/format.js';
import { $, $$, icon, refreshIcons } from './utils/dom.js';
import { brandMark } from './components/brandMark.js';
import { blockchainPanel } from './components/blockchainPanel.js';
import { createdBatchModal, renderQrCodes } from './components/qrCode.js';
import { mountQrScanners, qrScanner } from './components/qrScanner.js';
import { CHAIN, addrUrl, txUrl } from './config/chain.js';
import { initMobileLogin, renderLogin } from './pages/auth/login.js';
import { renderRegister, renderRegistrationReceived } from './pages/auth/register.js';
import { evidenceGallery } from './components/evidence.js';
import {
  destroyLive,
  liveLocationPanel,
  mountLiveLocationMaps,
  stopLiveSharing,
} from './components/liveLocation.js';
import { getLocale, t, translateText } from './i18n/index.js';
import { languageSwitcher } from './components/languageSwitcher.js';
import { loadChart, loadLeaflet } from './utils/libraries.js';
import { listQueuedCheckpoints, withQueuedProgress } from './utils/checkpointQueue.js';
import { verifyButton } from './components/verifyButton.js';
import { themeToggle } from './components/themeToggle.js';

export const ROLE_META = {
  farmer: { label: 'Farmer', ic: 'sprout', color: '#2F6B3C', desc: 'Grow & ship produce' },
  distributor: { label: 'Distributor', ic: 'package', color: '#B9762A', desc: 'Supply seeds & inputs' },
  transporter: { label: 'Transporter', ic: 'truck', color: '#BC4238', desc: 'Move & scan checkpoints' },
  factory: { label: 'Factory', ic: 'factory', color: '#35659B', desc: 'Receive & grade produce' },
  admin: { label: 'Admin', ic: 'shield-check', color: '#3a3f47', desc: 'Approve & resolve' },
};

export const KNOWN_ROUTES = [
  'login', 'register', 'registration-received', 'verify',
  ...Object.values({
    farmer: ['farmer-dash', 'input-shipments', 'produce-batches', 'create-produce', 'farmer-payments', 'farmer-disputes', 'market'],
    distributor: ['dist-dash', 'create-input', 'assignments', 'dispatch-history'],
    transporter: ['trans-dash', 'scan-checkpoint', 'routes'],
    factory: ['factory-dash', 'receive-grade', 'factory-payments', 'supplier-history'],
    admin: ['admin-dash', 'admin-users', 'approvals', 'all-batches', 'admin-disputes', 'analytics', 'activity'],
  }).flat(),
];

export function isKnownRoute(page) {
  return KNOWN_ROUTES.includes(page);
}

export const NAV = {
  farmer: [
    { id: 'farmer-dash', label: 'Dashboard', ic: 'layout-dashboard', sec: 'Operations' },
    { id: 'input-shipments', label: 'Input Shipments', ic: 'package' },
    { id: 'produce-batches', label: 'Produce Batches', ic: 'wheat' },
    { id: 'create-produce', label: 'Create Batch', ic: 'qr-code' },
    { id: 'farmer-payments', label: 'Payments', ic: 'banknote', sec: 'Finance' },
    { id: 'farmer-disputes', label: 'Disputes', ic: 'gavel', badge: 'disputes' },
    { id: 'market', label: 'Market Prices', ic: 'trending-up' },
  ],
  distributor: [
    { id: 'dist-dash', label: 'Dashboard', ic: 'layout-dashboard', sec: 'Catalogue' },
    { id: 'create-input', label: 'Create Input Batch', ic: 'qr-code' },
    { id: 'assignments', label: 'Assignments', ic: 'users' },
    { id: 'dispatch-history', label: 'Dispatch History', ic: 'history' },
  ],
  transporter: [
    { id: 'trans-dash', label: 'Deliveries', ic: 'layout-dashboard', sec: 'Fleet' },
    { id: 'scan-checkpoint', label: 'Scan Checkpoint', ic: 'scan' },
    { id: 'routes', label: 'Routes', ic: 'route' },
  ],
  factory: [
    { id: 'factory-dash', label: 'Dashboard', ic: 'layout-dashboard', sec: 'Intake' },
    { id: 'receive-grade', label: 'Receive & Grade', ic: 'clipboard-check' },
    { id: 'factory-payments', label: 'Payments', ic: 'banknote', sec: 'Records' },
    { id: 'supplier-history', label: 'Supplier History', ic: 'history' },
  ],
  admin: [
    { id: 'admin-dash', label: 'Dashboard', ic: 'layout-dashboard', sec: 'Governance' },
    { id: 'admin-users', label: 'Users', ic: 'users' },
    { id: 'approvals', label: 'Approvals', ic: 'user-check', badge: 'approvals' },
    { id: 'all-batches', label: 'All Batches', ic: 'boxes' },
    { id: 'admin-disputes', label: 'Disputes', ic: 'gavel', badge: 'disputes' },
    { id: 'analytics', label: 'Analytics', ic: 'bar-chart-3', sec: 'Insights' },
    { id: 'activity', label: 'Activity', ic: 'activity' },
  ],
};

const PAGE_TITLE = Object.fromEntries(
  Object.values(NAV).flatMap((items) => items.map((item) => [item.id, item.label])),
);
let verifyMapInstance = null;
let verifyMapContainer = null;
const adminCharts = new Map();
let activeDialog = null;

export function resetVerifySeo() {
  const title = 'Srot Chain — Farm-to-Factory Traceability';
  const description = 'Srot Chain — farm-to-factory traceability for every handoff.';
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
  document.querySelector('meta[property="og:description"]')?.setAttribute('content', description);
  document.querySelector('meta[name="twitter:title"]')?.setAttribute('content', title);
  document.querySelector('meta[name="twitter:description"]')?.setAttribute('content', description);
}

function verifyMapMarkup(checkpoints) {
  const mappable = checkpoints.filter(
    (item) => Number.isFinite(Number(item.gps?.lat)) && Number.isFinite(Number(item.gps?.lng)),
  );
  if (!mappable.length) return `<div class="verify-map-empty">${t('verify.mapEmpty')}</div>`;
  return `<div class="verify-map" data-verify-map aria-label="Map of shipment checkpoints"
    data-points="${esc(JSON.stringify(mappable.map((item) => ({ type: item.type, at: item.at, lat: Number(item.gps.lat), lng: Number(item.gps.lng) }))))}"></div>`;
}

async function mountVerifyMap(root = document) {
  const container = root.querySelector('[data-verify-map]');
  if (!container) {
    if (
      (root.id === 'verify-result' || (verifyMapContainer && !verifyMapContainer.isConnected)) &&
      verifyMapInstance
    ) {
      verifyMapInstance.remove();
      verifyMapInstance = null;
      verifyMapContainer = null;
    }
    return;
  }
  if (verifyMapInstance && verifyMapContainer === container) return;
  if (verifyMapInstance) {
    verifyMapInstance.remove();
    verifyMapInstance = null;
    verifyMapContainer = null;
  }
  const leaflet = await loadLeaflet();
  if (!container.isConnected) return;
  const points = JSON.parse(container.dataset.points || '[]');
  if (!points.length) return;
  const map = leaflet.map(container, { scrollWheelZoom: false }).setView([points[0].lat, points[0].lng], 7);
  leaflet
    .tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    })
    .addTo(map);
  const line = [];
  for (const point of points) {
    const latLng = [point.lat, point.lng];
    line.push(latLng);
    leaflet
      .circleMarker(latLng, { radius: 7, color: '#2f6b3c', fillColor: '#ffffff', fillOpacity: 1, weight: 3 })
      .addTo(map)
      .bindPopup(`${esc(point.type)} · ${esc(fmtTime(point.at))}`);
  }
  if (line.length > 1) leaflet.polyline(line, { color: '#2f6b3c', weight: 4, opacity: 0.75 }).addTo(map);
  if (line.length > 1) map.fitBounds(line, { padding: [24, 24] });
  verifyMapInstance = map;
  verifyMapContainer = container;
}

function eventTx(event) {
  if (typeof event.tx === 'string') return event.tx;
  return event.tx?.hash || '';
}

function renderSigner(event) {
  const signer = event.signerName || 'Unknown signer';
  const rawRole = String(event.signerRole || 'unknown').replaceAll('_', ' ');
  const roleKey = `role.${rawRole}`;
  const role = t(roleKey) || rawRole;
  const wallet = event.signerWallet ? shortHash(event.signerWallet) : t('verify.walletUnavailable');
  return t('verify.signedBy', { name: esc(signer), role: esc(role), wallet: esc(wallet) });
}

function renderVerifyEvent(event) {
  const hash = eventTx(event);
  const block = event.block ?? event.tx?.block ?? event.tx?.blockNumber;
  const at = event.at || event.tx?.at;
  return `<li class="verify-event"><div class="verify-event-heading"><b>${esc(translateText(event.label))}</b>${event.status ? badge(event.status) : ''}</div>
    <dl><div><dt>${t('verify.transaction')}</dt><dd>${hash ? `<a class="mono" href="${esc(txUrl(hash))}" target="_blank" rel="noopener noreferrer">${esc(shortHash(hash))}</a>` : `<span class="muted">${t('verify.notRecorded')}</span>`}</dd></div>
      <div><dt>${t('verify.block')}</dt><dd>${block ? `#${Number(block).toLocaleString(getLocale())}` : '—'}</dd></div>
      <div><dt>${t('verify.timestamp')}</dt><dd>${esc(fmtTime(at))}</dd></div>
      <div><dt>${t('verify.signer')}</dt><dd>${renderSigner(event)}${event.signerWallet ? ` · <a href="${esc(addrUrl(event.signerWallet))}" target="_blank" rel="noopener noreferrer">${t('verify.walletLink')}</a>` : ''}</dd></div>
    </dl></li>`;
}

export function renderPublicVerifyResult(result) {
  const { batch, batchType, checkpoints = [], receipt, payment, dispute, events = [] } = result;
  const item = batchType === 'input' ? batch.product : batch.crop;
  const quantity =
    batchType === 'input'
      ? (batch.assignedQty ?? batch.declared ?? batch.qty)
      : (batch.declared ?? batch.qty);
  const receiptQty = receipt?.qtyReceived ?? batch.farmerQty;
  const receiptGrade = receipt?.gradeReceived;
  const title = `Srot Chain · ${item} ${Number(quantity).toLocaleString(getLocale())} ${batch.unit || 'kg'} · ${t('verify.verified')}`;
  document.title = title;
  document
    .querySelector('meta[name="description"]')
    ?.setAttribute(
      'content',
      `${title}. Public shipment journey, receipt status, evidence and blockchain transaction details.`,
    );
  document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
  document
    .querySelector('meta[property="og:description"]')
    ?.setAttribute(
      'content',
      `${title}. Public shipment journey, receipt status and blockchain integrity verification.`,
    );
  document.querySelector('meta[name="twitter:title"]')?.setAttribute('content', title);
  document
    .querySelector('meta[name="twitter:description"]')
    ?.setAttribute(
      'content',
      `${title}. Public shipment journey, receipt status and blockchain integrity verification.`,
    );
  const equal = result.onChainHash && result.computedHash && result.onChainHash === result.computedHash;
  const integrity = `<section class="verify-integrity ${equal ? 'matches' : 'mismatch'}" aria-live="polite">
    <div class="verify-integrity-status"><span class="verify-integrity-icon">${equal ? '✓' : '!'}</span><div>
      <b>${equal ? t('verify.integrityMatch') : t('verify.integrityMismatch')}</b>
      <small>${t('verify.integrityDescription')}</small></div></div>
    <div class="integrity-hashes"><div><small>${t('verify.onChainHash')}</small><code>${esc(result.onChainHash || t('verify.unavailable'))}</code></div>
      <div><small>${t('verify.computedHash')}</small><code>${esc(result.computedHash || t('verify.unavailable'))}</code></div></div>
    ${
      !equal
        ? `<div class="integrity-differences"><b>${t('verify.fieldsDiffer')}</b><ul>${(
            result.differingFields || []
          )
            .map(
              (field) =>
                `<li><b>${esc(field.field)}</b><span>${t('verify.onBlockchain')} ${esc(field.onChain)}</span><span>${t('verify.currentRecord')} ${esc(field.current)}</span></li>`,
            )
            .join('')}</ul></div>`
        : ''
    }
  </section>`;
  const receiptStatus = receipt
    ? `${batchType === 'input' ? t('verify.receiptFarmer') : t('verify.receiptFactory')} · ${Number(receiptQty || 0).toLocaleString(getLocale())} ${esc(batch.unit || 'kg')}${receiptGrade ? ` · Grade ${esc(receiptGrade)}` : ''}`
    : t('verify.receiptMissing');
  const paymentStatus = payment
    ? `${esc(statusText(payment.status))}${payment.amount != null ? ` · ${inr(payment.amount)}` : ''}${payment.reference ? ` · Ref ${esc(payment.reference)}` : ''}`
    : batchType === 'input'
      ? t('verify.paymentNotApplicable')
      : t('verify.paymentAwaiting');
  const receiptTx = receipt?.tx?.hash || receipt?.tx || '';
  const paymentTx = payment?.tx?.hash || payment?.tx || '';
  const evidenceItems = [
    ...checkpoints.filter((item) => item.photo?.url).map((item) => ({ ...item.photo, type: item.type })),
    ...(receipt?.photo?.url ? [{ ...receipt.photo, type: 'Receipt' }] : []),
    ...(dispute?.photo?.url ? [{ ...dispute.photo, type: 'Dispute' }] : []),
  ];
  const evidence = evidenceItems.length
    ? `<section class="evidence-gallery"><h2>${t('verify.photoEvidence')}</h2><div class="evidence-grid">${evidenceItems
        .map(
          (photo) =>
            `<button class="evidence-item" type="button" data-action="view-evidence" data-url="${esc(photo.url)}" data-hash="${esc(photo.hash || '')}" data-at="${esc(photo.at || '')}">
      <img src="${esc(photo.url)}" alt="${esc(photo.type)} evidence photo" loading="lazy"><span><b>${esc(photo.type)}</b><small>${esc(fmtTime(photo.at))}</small><small class="mono">Evidence hash: ${esc(photo.hash || 'Unavailable')}</small></span></button>`,
        )
        .join('')}</div></section>`
    : `<section class="verify-section"><h2>${t('verify.photoEvidence')}</h2><p class="muted">${t('verify.noPhotos')}</p></section>`;
  const tx = batch.tx?.hash || '';
  return `<article class="verify-result" id="verify-result-card">
    <section class="verify-summary card card-pad"><div class="verify-summary-top"><div><span class="tag ${batchType === 'input' ? 'batch-type-input' : 'batch-type-produce'}">${batchType === 'input' ? t('verify.batchInput') : t('verify.batchProduce')}</span>
      ${dispute ? `<span class="badge b-${esc(dispute.status)}">${t('verify.dispute')} ${badge(dispute.status)}</span>` : ''}<h2>${esc(batch.id)}</h2>
      <p class="verify-crop">${esc(item)} · ${Number(quantity).toLocaleString(getLocale())} ${esc(batch.unit || 'kg')}${batch.grade || batch.declaredGrade ? ` · Grade ${esc(batch.declaredGrade || batch.grade)}` : ''}</p>
      <p class="muted">${t('verify.statusPrefix')} ${badge(batch.status)}${batch.farmer ? ` · ${t('verify.farmerRecord')} ${esc(batch.farmer)}` : ''}</p></div>
      <div class="verify-actions"><button class="btn btn-soft" type="button" data-action="copy-verify-link">${t('verify.copyLink')}</button>
        <button class="btn btn-soft" type="button" data-action="share-verify">${t('verify.share')}</button>
        <button class="btn btn-soft" type="button" data-action="print-verify">${t('verify.downloadPdf')}</button>
        ${tx ? `<a class="btn btn-primary" href="${esc(txUrl(tx))}" target="_blank" rel="noopener noreferrer">${t('verify.openTransaction')}</a>` : ''}</div>
    </div></section>
    ${integrity}
    <section class="verify-section"><h2>${t('verify.fullJourney')}</h2>${renderBatchProgress(batchType, batch, checkpoints)}
      <ol class="verify-event-list">${events.map(renderVerifyEvent).join('')}</ol></section>
    <section class="verify-section"><h2>${t('verify.checkpointMap')}</h2>${verifyMapMarkup(checkpoints)}</section>
    <section class="verify-section verify-receipt-payment"><div><h2>${t('verify.receiptStatus')}</h2><p>${receiptStatus}</p>
      ${receiptTx ? `<a class="mono" href="${esc(txUrl(receiptTx))}" target="_blank" rel="noopener noreferrer">Receipt transaction ${esc(shortHash(receiptTx))}</a>` : ''}
      ${receipt?.at ? `<small>${t('verify.recorded')} ${esc(fmtTime(receipt.at))}</small>` : ''}</div>
      <div><h2>${t('verify.paymentStatus')}</h2><p>${esc(paymentStatus)}</p>
      ${paymentTx ? `<a class="mono" href="${esc(txUrl(paymentTx))}" target="_blank" rel="noopener noreferrer">Payment transaction ${esc(shortHash(paymentTx))}</a>` : ''}
      ${payment?.at ? `<small>${t('verify.updated')} ${esc(fmtTime(payment.at))}</small>` : ''}</div></section>
    ${dispute ? `<section class="verify-dispute"><b>Dispute ${esc(dispute.status)}</b><p>${esc(dispute.reason)}</p>${dispute.resolution ? `<small>Resolution: ${esc(dispute.resolution)}</small>` : ''}</section>` : ''}
    ${evidence}</article>`;
}

export function renderVerifyLookupState(kind, batchId = '', message = '') {
  if (kind === 'loading')
    return `<section class="verify-loading card" role="status"><span class="skeleton skeleton-title"></span><span class="skeleton"></span><span class="skeleton"></span><span class="spinner"></span><span>${t('verify.loading')}</span></section>`;
  if (kind === 'error')
    return `<section class="verify-not-found card card-pad" role="alert"><h2>Unable to verify right now</h2><p>${esc(message || 'The public record could not be loaded. Please try again.')}</p><small>Check your connection, then submit the lookup again.</small></section>`;
  const notFound = kind === 'not-found';
  return `<section class="verify-not-found card card-pad" role="status"><h2>${notFound ? t('verify.notFound') : t('verify.invalidFormat')}</h2>
    <p>${notFound ? esc(t('verify.notFoundHelp', { id: batchId || 'that batch' })) : t('verify.invalidHelp')}</p>
    <div class="verify-samples"><button type="button" class="chip" data-action="sample-verify" data-id="PB-2026-0148">${t('verify.sampleProduce')}</button>
      <button type="button" class="chip" data-action="sample-verify" data-id="IB-2026-0512">${t('verify.sampleInput')}</button></div></section>`;
}

function rowTable(headers, rows) {
  if (!rows.length) return empty('Nothing here yet', 'Records will appear here when available.');
  return `<div class="table-wrap"><table class="table"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}

function renderPaymentReferenceModal(payment) {
  if (!payment) return '';
  return `<div class="batch-modal-backdrop" data-action="close-payment-reference"><section class="batch-modal" role="dialog" aria-modal="true" aria-labelledby="payment-reference-title">
    <button class="icon-btn batch-modal-close" data-action="close-payment-reference" aria-label="Close payment release">${icon('x')}</button>
    <h2 id="payment-reference-title">Release payment</h2><p>${esc(payment.batch)} · ${inr(payment.amount)}</p>
    <form data-form="mark-paid"><input type="hidden" name="id" value="${esc(payment.id)}">
      <div class="field"><label for="payment-reference">Payment reference (UTR / cheque no.)</label><input class="input" id="payment-reference" name="reference" required></div>
      <div class="row-act"><button class="btn btn-ghost" type="button" data-action="close-payment-reference">Cancel</button><button class="btn btn-primary" type="submit">Confirm payment</button></div>
    </form>
  </section></div>`;
}

function renderRaiseDisputeForm() {
  return `<form data-form="raise-dispute" class="card"><div class="card-pad"><h2>${t('farmer.disputes.raise')}</h2><div class="form-grid">
      <div class="field"><label>${t('farmer.disputes.batchId')}</label><input class="input" name="batchId" required /></div>
      <div class="field"><label>${t('farmer.disputes.category')}</label><select class="select" name="category" required><option value="">${t('farmer.disputes.chooseCategory')}</option><option value="quantity">${t('farmer.disputes.quantity')}</option><option value="quality">${t('farmer.disputes.quality')}</option><option value="payment">${t('farmer.disputes.payment')}</option><option value="other">${t('farmer.disputes.other')}</option></select></div>
      <div class="field span2"><label>${t('farmer.disputes.details')}</label><textarea class="input" name="reason" required rows="3"></textarea></div>
      <div class="field span2"><label>${t('farmer.disputes.photo')}</label><input class="input" name="disputePhoto" type="file" accept="image/*" capture="environment"><div class="photo-preview" data-dispute-photo-preview hidden></div></div>
    </div><button class="btn btn-primary" type="submit">${t('farmer.disputes.submit')}</button></div></form>`;
}

function empty(title, sub) {
  return `<div class="empty"><div class="eic">${icon('inbox')}</div><b>${esc(title)}</b><span>${esc(sub)}</span></div>`;
}

function badge(status) {
  const badgeIcon =
    {
      created: 'circle-dashed',
      dispatched: 'send',
      in_transit: 'truck',
      picked_up: 'package-check',
      delivered: 'package-check',
      confirmed: 'check-circle-2',
      received: 'check-circle-2',
      paid: 'check-circle-2',
      pending: 'clock-3',
      disputed: 'triangle-alert',
      open: 'triangle-alert',
      resolved: 'check-circle-2',
    }[status] || 'circle-help';
  return `<span class="badge b-${esc(status)}">${icon(badgeIcon)}<span>${esc(statusText(status))}</span></span>`;
}

function statusText(status) {
  const key = `status.${status}`;
  const label = t(key) || status.replaceAll('_', ' ');
  return label;
}

function stat(label, value, tone = 'green') {
  return `<div class="stat"><div class="top"><span class="label">${esc(label)}</span><div class="ic tone-${tone}">${icon('activity')}</div></div><div class="val">${value}</div></div>`;
}

function loadingCard() {
  return `<div class="loading-card" role="status" aria-label="Loading page"><span class="skeleton skeleton-title"></span><span class="skeleton"></span><span class="skeleton"></span><span class="spinner"></span></div>`;
}

function errorCard(error) {
  const message = error instanceof ApiError ? error.message : 'Unable to load this page.';
  return `<div class="card error-card"><div class="card-pad"><h2>Could not load this page</h2><p>${esc(message)}</p><button class="btn btn-primary" data-action="retry-page">${icon('refresh-cw')}Retry</button></div></div>`;
}

export function showToast(message, tone = 'red') {
  const root = $('#toast-root');
  if (!root) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${tone}`;
  toast.setAttribute('role', 'status');
  toast.textContent = translateText(message);
  root.append(toast);
  window.setTimeout(() => toast.remove(), 4500);
}

export async function renderApp() {
  const app = $('#app');
  if (!app) return;
  document.body.classList.toggle('public-verify', state.page === 'verify');
  destroyLive();
  if (!state.user) stopLiveSharing();
  const publicPage = ['login', 'register', 'verify', 'registration-received'];
  if (!state.user && !publicPage.includes(state.page)) state.page = 'login';
  if (state.user && state.page !== 'verify' && !NAV[state.role]?.some((item) => item.id === state.page)) {
    app.innerHTML = renderForbidden();
    afterRender(app);
    return;
  }
  if (!state.user && state.page === 'register') {
    app.innerHTML = renderRegister();
    afterRender(app);
    return;
  }
  if (!state.user && state.page === 'registration-received') {
    app.innerHTML = renderRegistrationReceived();
    afterRender(app);
    return;
  }
  if (state.page === 'verify') {
    app.innerHTML = renderVerify();
    afterRender(app);
    return;
  }
  if (!state.user) {
    app.innerHTML = renderLogin();
    afterRender(app);
    return;
  }
  if (!NAV[state.role]) {
    state.user = null;
    state.role = null;
    state.page = 'login';
    return renderApp();
  }
  try {
    state.notifications = await api.notifications.list();
    if (state.role === 'admin') {
      const [pending, disputes] = await Promise.all([api.users.pending(), api.disputes.list()]);
      state.navCounts = {
        approvals: pending.length,
        disputes: disputes.filter((item) => item.status === 'open').length,
      };
    } else if (state.role === 'farmer' || state.role === 'factory') {
      const disputes = await api.disputes.list();
      state.navCounts = {
        ...state.navCounts,
        disputes: disputes.filter((item) => item.status === 'open').length,
      };
    }
  } catch (error) {
    showToast(error instanceof ApiError ? error.message : 'Could not refresh navigation counts.');
  }
  app.innerHTML = shellHTML();
  afterRender(app);
  await renderPage();
}

export async function renderPage() {
  if (state.paymentPollTimer) {
    window.clearInterval(state.paymentPollTimer);
    state.paymentPollTimer = null;
  }
  destroyLive();
  if (state.checkpointEvidence?.url) URL.revokeObjectURL(state.checkpointEvidence.url);
  state.checkpointEvidence = null;
  state.checkpointGpsFix = null;
  const page = state.page;
  const content = $('#content');
  if (!content) return;
  const rolePages = pageFunctions[state.role] || {};
  const render = rolePages[page] || pageFunctions.common[page];
  if (!render) {
    content.innerHTML = `<div class="page">${empty('Page unavailable', 'This page is not available for your role.')}</div>`;
    return;
  }
  const requestId = Symbol(page);
  state.renderRequestId = requestId;
  content.innerHTML = `<div class="page">${loadingCard()}</div>`;
  afterRender(content);
  try {
    const html = await render();
    if (state.renderRequestId !== requestId || state.page !== page) return;
    content.innerHTML = `<div class="page">${html}</div>`;
    afterRender(content);
    syncCreatedBatchModal();
  } catch (error) {
    if (state.renderRequestId !== requestId || state.page !== page) return;
    content.innerHTML = `<div class="page">${errorCard(error)}</div>`;
    afterRender(content);
    syncCreatedBatchModal();
    if (error instanceof ApiError) showToast(error.message);
  }
}

export function navigate(page, options = {}) {
  if (!isKnownRoute(page)) return;
  if (page === 'verify' && state.page !== 'verify') {
    state.verifyReturnTo = state.user ? state.page : 'login';
    state.verifyReturnScroll = window.scrollY;
    state.verifyReturnSearch = state.search;
    state.verifyOriginPushed = true;
  }
  if (page !== 'verify') state.search = options.keepSearch ? state.search : '';
  state.page = page;
  state.sideOpen = false;
  if (window.location.hash !== `#/${page}`) {
    window.location.hash = `/${page}`;
  }
  void renderApp();
  window.scrollTo(0, 0);
}

export function verifyBack() {
  if (state.verifyOriginPushed && window.history.length > 1) {
    window.history.back();
    return;
  }
  const fallback = state.user
    ? ({ distributor: 'dist-dash', transporter: 'trans-dash' }[state.role] || `${state.role}-dash`)
    : 'login';
  navigate(isKnownRoute(state.verifyReturnTo) ? state.verifyReturnTo : fallback);
}

export function afterRender(root = document) {
  refreshIcons(root);
  initMobileLogin(root);
  $$('form[data-form]', root).forEach((form) => {
    form.noValidate = true;
  });
  root.querySelectorAll('button:not([aria-label])').forEach((button) => {
    if (button.textContent.trim()) return;
    const action = button.dataset.action || button.title || 'Action';
    button.setAttribute('aria-label', action.replaceAll('-', ' '));
  });
  root.querySelectorAll('.table').forEach((table) => {
    const labels = [...table.querySelectorAll('thead th')].map((cell) => cell.textContent.trim());
    table.querySelectorAll('tbody tr').forEach((row) => {
      [...row.cells].forEach((cell, index) => {
        if (labels[index] && !cell.hasAttribute('data-label')) cell.dataset.label = labels[index];
      });
    });
  });
  const dialog = root.querySelector('[role="dialog"][aria-modal="true"]');
  if (dialog && activeDialog !== dialog) {
    activeDialog = dialog;
    dialog.setAttribute('tabindex', '-1');
    const first = dialog.querySelector(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]',
    );
    (first || dialog).focus({ preventScroll: true });
  } else if (!dialog && activeDialog && !activeDialog.isConnected) {
    activeDialog = null;
  }
  void renderQrCodes(document).catch((error) => {
    console.error('Could not render batch QR code.', error);
    showToast('Could not generate the batch QR code.');
  });
  mountQrScanners(document);
  void mountLiveLocationMaps(root).catch((error) =>
    console.error('Could not load live-location map.', error),
  );
  void mountVerifyMap(root).catch((error) => console.error('Could not load verification map.', error));
  const chartCanvases = [...root.querySelectorAll('canvas[data-admin-chart]')];
  if (chartCanvases.some((canvas) => !adminCharts.has(canvas))) {
    void loadChart()
      .then((Chart) => mountAdminCharts(chartCanvases, Chart))
      .catch((error) => {
        console.error('Could not load analytics charts.', error);
      });
  }
  for (const [canvas, chart] of adminCharts) {
    if (!canvas.isConnected) {
      chart.destroy();
      adminCharts.delete(canvas);
    }
  }
}

function mountAdminCharts(canvases, Chart) {
  canvases.forEach((canvas) => {
    if (adminCharts.has(canvas)) return;
    if (!canvas.isConnected) return;
    const config = JSON.parse(canvas.dataset.config || '{}');
    const palette = ['#2F6B3C', '#B9762A', '#35659B', '#BC4238', '#6A5AA8'];
    const isPayments = canvas.closest('.admin-chart')?.textContent.includes('Payments pending');
    const chart = new Chart(canvas, {
      type: isPayments ? 'doughnut' : 'bar',
      data: {
        labels: config.labels || [],
        datasets: [
          {
            data: config.values || [],
            backgroundColor: (config.labels || []).map((_, index) => palette[index % palette.length]),
            borderColor: (config.labels || []).map((_, index) => palette[index % palette.length]),
            borderWidth: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: isPayments, position: 'bottom' },
          tooltip: {
            callbacks: {
              label: (context) =>
                isPayments
                  ? `${context.label}: ${inr(context.raw)}`
                  : `${context.label}: ${Number(context.raw).toFixed(1)}%`,
            },
          },
        },
        scales: isPayments
          ? {}
          : { y: { beginAtZero: true, max: 100, ticks: { callback: (value) => `${value}%` } } },
      },
    });
    adminCharts.set(canvas, chart);
  });
}

function syncCreatedBatchModal() {
  const root = $('#modal-root');
  if (!root) return;
  root.innerHTML = state.createdBatch ? createdBatchModal(state.createdBatch) : '';
  afterRender(root);
}

function shellHTML() {
  return `<div class="app-shell">
    <aside class="sidebar ${state.sideOpen ? 'open' : ''}" id="sidebar">${sidebarHTML()}</aside>
    <div class="scrim ${state.sideOpen ? 'show' : ''}" id="scrim" data-action="close-sidebar"></div>
    <div class="main">${topbarHTML()}<main class="content" id="content"></main>${
      state.role === 'transporter'
        ? `<nav class="mobile-action-bar" aria-label="Transporter actions">
      <button class="btn btn-soft" type="button" data-action="focus-checkpoint-scanner">${icon('scan')}${t('transporter.mobile.scan')}</button>
      ${state.page === 'scan-checkpoint' ? `<button class="btn btn-primary" type="button" data-action="submit-checkpoint">${icon('check')}${t('transporter.scan.log')}</button>` : ''}
    </nav>`
        : ''
    }</div>
  </div>`;
}

function sidebarHTML() {
  const user = state.user;
  let nav = '';
  let section = '';
  for (const item of NAV[user.role]) {
    if (item.sec && section !== item.sec) {
      section = item.sec;
      nav += `<div class="nav-sec">${esc(t(`section.${section.toLowerCase()}`) || section)}</div>`;
    }
    const count =
      item.badge === 'approvals'
        ? state.navCounts.approvals
        : item.badge === 'disputes'
          ? state.navCounts.disputes
          : 0;
    const navLabel = {
      'farmer-dash': 'farmer.dashboard.title',
      'input-shipments': 'farmer.inputs.title',
      'produce-batches': 'farmer.produce.title',
      'create-produce': 'farmer.create.title',
      'farmer-payments': 'farmer.payments.title',
      'farmer-disputes': 'farmer.disputes.title',
      market: 'nav.market',
      'trans-dash': 'transporter.dashboard.nav',
      'scan-checkpoint': 'transporter.scan.nav',
      routes: 'transporter.routes.nav',
    }[item.id];
    nav += `<button class="nav-item ${state.page === item.id ? 'active' : ''}" data-action="nav" data-page="${item.id}">${icon(item.ic)}<span>${esc(navLabel ? t(navLabel) : item.label)}</span>${count ? `<span class="nav-badge">${count}</span>` : ''}</button>`;
  }
  nav += `<div class="nav-sec">${t('section.platform')}</div><div class="verify-nav-item">${verifyButton({ className: 'nav-item' })}</div>`;
  return `<div class="side-brand">${brandMark()}<div><div class="brand-name">Srot Chain</div><div class="brand-sub">${t('common.brandSub')}</div></div></div>
    <div class="side-role"><div class="av" style="background:${esc(user.color)}">${initials(user.name)}</div><div style="min-width:0"><div class="nm">${esc(user.name)}</div><div class="rl">${t('common.workspace', { role: t(`role.${user.role}`) })}</div></div></div>
    <nav class="side-nav">${nav}</nav><div class="side-foot"><div class="chain-footnote">${t('common.immutableChain')}</div>
    <button class="switch-role" data-action="switch-role">${icon('refresh-cw')}${t('common.switchRole')}</button>
    <button class="switch-role" data-action="logout">${icon('log-out')}${t('common.signOut')}</button></div>`;
}

function topbarHTML() {
  const user = state.user;
  const unread = state.notifications.filter((item) => !item.read).length;
  const notifications = state.notificationsOpen
    ? `<section class="notification-menu" role="dialog" aria-label="Notifications">
    <div class="notification-menu-head"><b>${t('common.notifications')}</b><button type="button" class="text-button" data-action="mark-all-notifications">${t('common.markAllRead')}</button></div>
    ${
      state.notifications.length
        ? state.notifications
            .slice(0, 12)
            .map(
              (
                item,
              ) => `<button type="button" class="notification-item ${item.read ? '' : 'unread'}" data-action="open-notification" data-id="${esc(item.id)}" data-batch="${esc(item.batch || '')}">
      <span class="notification-icon tone-${esc(item.tone)}">${icon(item.icon || 'bell')}</span><span><b>${esc(item.title)}</b><small>${esc(item.desc)}</small><small>${esc(fmtTime(item.at))}</small></span>
    </button>`,
            )
            .join('')
        : `<p class="muted">${t('common.noNotifications')}</p>`
    }
  </section>`
    : '';
  return `<header class="topbar"><button class="icon-btn mobile-only" data-action="toggle-sidebar" aria-label="menu">${icon('menu')}</button>
    <div class="topbar-verify">${verifyButton({ className: 'btn btn-soft' })}</div>
    <div class="crumb"><span class="t">${esc(
      {
        'farmer-dash': t('farmer.dashboard.title'),
        'input-shipments': t('farmer.inputs.title'),
        'produce-batches': t('farmer.produce.title'),
        'create-produce': t('farmer.create.title'),
        'farmer-payments': t('farmer.payments.title'),
        'farmer-disputes': t('farmer.disputes.title'),
      }[state.page] ||
        PAGE_TITLE[state.page] ||
        t('farmer.dashboard.title'),
    )}</span>    <span class="s">· ${t(`role.${user.role}`)}</span></div>${state.demoSession ? '<span class="demo-mode-chip">Demo mode</span>' : ''}
    <div class="spacer"></div>${languageSwitcher()}<div class="chain-status"><span class="chain-dot"></span><span class="chain-status-value">Amoy · block #${state.chainBlockNumber.toLocaleString(getLocale())}</span></div>
    <div class="search">${icon('search')}<input placeholder="${t('common.searchPlaceholder')}" value="${esc(state.search)}" data-search /></div>
    <div class="notification-wrap"><button class="icon-btn notification-bell" data-action="toggle-notifications" aria-label="${t('common.notifications')}" aria-expanded="${state.notificationsOpen}">${icon('bell')}${unread ? `<span class="notification-count">${unread}</span>` : ''}</button>${notifications}</div>
    ${themeToggle({ iconOnly: true })}
    <div class="profile-wrap"><button class="profile-btn" data-action="profile-toggle" aria-expanded="${state.profileOpen}">
      <span class="av" style="background:${esc(user.color)}">${initials(user.name)}</span><span class="meta"><span class="n">${esc(user.name.split(' ')[0])}</span><span class="r">${t(`role.${user.role}`)}</span></span>${icon('chevron-down')}
    </button>${
      state.profileOpen
        ? `<div class="profile-menu">
      <b>${esc(user.name)}</b><span>${t(`role.${user.role}`)}</span>
      <span class="verified-state ${user.verified ? 'verified' : ''}">${icon(user.verified ? 'badge-check' : 'clock-3')}${user.verified ? t('common.verified') : t('common.pendingVerification')}</span>
      <div class="wallet-copy"><span class="mono">${esc(shortHash(user.wallet || 'Wallet not assigned'))}</span>${user.wallet ? `<button type="button" class="copy" data-action="copy" data-val="${esc(user.wallet)}" aria-label="${t('common.copyWallet')}">${icon('copy')}</button>` : ''}</div>
      <button type="button" data-action="logout">${icon('log-out')}${t('common.signOut')}</button>
    </div>`
        : ''
    }</div>
  </header>`;
}

function renderForbidden() {
  return `<div class="auth-wrap"><div class="auth-card forbidden-card">${icon('shield-alert')}
    <h1>403 · Page unavailable</h1><p>This page is not available to your account role.</p>
    <button class="btn btn-primary" type="button" data-action="back-to-app">Return to your workspace</button></div></div>`;
}

function renderVerify() {
  if (!state.verifyResult) resetVerifySeo();
  return `<main class="public-verify-page">
    <header class="verify-landing"><div class="verify-brand"><button type="button" class="icon-btn verify-back" data-action="verify-back" aria-label="Back">${icon('arrow-left')}</button>${brandMark()}<div><b>Srot Chain</b><span>${t('verify.brand')}</span></div><div class="verify-header-controls">${languageSwitcher()}${themeToggle({ iconOnly: true })}</div></div>
      <div class="verify-landing-copy"><div class="eyebrow">${t('verify.eyebrow')}</div><h1>${t('verify.title')}</h1>
        <p>${t('verify.subtitle')}</p>
        <ol class="verify-steps"><li><b>1</b><span><strong>${t('verify.step.scan')}</strong><small>${t('verify.step.scanHelp')}</small></span></li>
          <li><b>2</b><span><strong>${t('verify.step.verify')}</strong><small>${t('verify.step.verifyHelp')}</small></span></li>
          <li><b>3</b><span><strong>${t('verify.step.trust')}</strong><small>${t('verify.step.trustHelp')}</small></span></li></ol>
      </div>
    </header>
    <section class="verify-lookup card card-pad"><div><div class="eyebrow">${t('verify.lookup')}</div><h2>${t('verify.lookupTitle')}</h2><p>${t('verify.lookupHelp')}</p></div>
      <form data-form="verify" class="verify-lookup-form"><div class="field"><label for="verify-batch-id">${t('verify.batchId')}</label>
        <input class="input" id="verify-batch-id" name="batchId" value="${esc(state.verifyBatchId || '')}" placeholder="e.g. PB-2026-0148" required autocomplete="off">
        <small>${t('verify.formatHelp')}</small></div>
        <button class="btn btn-primary" type="submit">${icon('search')}${t('verify.lookupButton')}</button>
      </form>${qrScanner('verify-qr-reader', 'verify', t('verify.scanTitle'))}
      <div id="verify-result">${
        state.verifyResult
          ? renderPublicVerifyResult(state.verifyResult)
          : state.verifyRouteError
            ? renderVerifyLookupState('format', state.verifyBatchId)
            : ''
      }</div>
    </section>
    <footer class="verify-footer">${CHAIN.network} · ${t('verify.scanFooter')}</footer>
  </main>`;
}

function renderRows(rows, type) {
  if (type === 'input')
    return rowTable(
      state.role === 'farmer'
        ? [
            'farmer.table.batch',
            'farmer.table.product',
            'farmer.table.assignedQuantity',
            'farmer.table.farmer',
            'farmer.table.status',
            'farmer.table.actions',
          ].map(t)
        : ['Batch', 'Product', 'Assigned quantity', 'Farmer', 'Status', 'Actions'],
      rows.map((item) => {
        const action =
          state.role === 'distributor' && item.status === 'created'
            ? `<button class="btn btn-primary btn-sm" data-action="open-assign-input" data-id="${esc(item.id)}">Assign &amp; dispatch</button>`
            : `<button class="btn btn-soft btn-sm" data-action="view-journey" data-batch-type="input" data-id="${esc(item.id)}">${state.role === 'farmer' ? t('farmer.table.viewJourney') : 'View journey'}</button>`;
        return `<tr><td class="mono">${esc(item.id)} <span class="tag batch-type-input">${state.role === 'farmer' ? t('type.input') : 'Input'}</span></td><td>${esc(item.product)}</td><td>${Number(item.assignedQty ?? item.qty).toLocaleString(getLocale())} / ${Number(item.qty).toLocaleString(getLocale())} ${esc(item.unit)}</td><td>${esc(item.farmer || 'Unassigned')}</td><td>${badge(item.status)}${item.mismatch ? ` ${badge('disputed')}` : ''}</td><td><div class="row-act">${action}${item.tx?.hash ? `<a class="mono" href="${txUrl(item.tx.hash)}" target="_blank" rel="noopener noreferrer">${esc(shortHash(item.tx.hash))}</a>` : ''}</div></td></tr>`;
      }),
    );
  if (type === 'produce')
    return rowTable(
      state.role === 'farmer'
        ? [
            'farmer.table.batch',
            'farmer.table.crop',
            'farmer.table.declared',
            'farmer.table.status',
            'farmer.table.transaction',
          ].map(t)
        : ['Batch', 'Crop', 'Declared', 'Status', 'Transaction'],
      rows.map(
        (item) =>
          `<tr><td class="mono">${esc(item.id)} <span class="tag batch-type-produce">${state.role === 'farmer' ? t('type.produce') : 'Produce'}</span></td><td>${esc(item.crop)}</td><td>${Number(item.declared).toLocaleString(getLocale())} ${esc(item.unit)}</td><td>${badge(item.status)}</td><td><div class="row-act"><button class="btn btn-soft btn-sm" data-action="view-journey" data-batch-type="produce" data-id="${esc(item.id)}">${state.role === 'farmer' ? t('farmer.table.viewJourney') : 'View journey'}</button>${item.tx?.hash ? `<a class="mono" href="${txUrl(item.tx.hash)}" target="_blank" rel="noopener noreferrer">${esc(shortHash(item.tx.hash))}</a>` : ''}</div></td></tr>`,
      ),
    );
  if (type === 'payments')
    return rowTable(
      ['Payment', 'Batch', 'Amount / Agreed rate', 'Status', 'Action'],
      rows.map((item) => {
        const adjusted = item.superseded || false;
        const blocked = item.openDispute || adjusted;
        const reason = adjusted
          ? 'Replaced by a new payment entry after dispute resolution.'
          : 'An open dispute blocks payment release.';
        const amountRate =
          item.status === 'pending' && state.role === 'factory' && !adjusted
            ? `<form data-form="update-payment" class="payment-edit-form"><input type="hidden" name="id" value="${esc(item.id)}"><input type="hidden" name="qty" value="${Number(item.receipt?.qtyReceived || item.qty || item.amount / (item.rate || 1))}">
          <label><span class="sr-only">Agreed rate for ${esc(item.batch)}</span><input class="input input-sm" name="rate" type="number" min="0.01" step="any" value="${Number(item.rate || 0)}" data-payment-rate></label>
          <span>₹ × qty</span><input class="input input-sm" name="amount" type="number" min="0.01" step="any" value="${Number(item.amount)}" data-payment-amount>
          <small>Agmarknet reference · amount = received qty × rate</small><button class="btn btn-soft btn-sm" type="submit">Save amount</button></form>`
            : `<div>${inr(item.amount)} <small class="muted">(${inr(item.rate || 0)}/kg · ${esc(item.rateSource || 'Agmarknet reference')})</small></div>`;
        const action =
          item.status === 'pending' && state.role === 'factory' && !adjusted
            ? `<div class="payment-release">${blocked ? `<button class="btn btn-primary btn-sm" disabled title="${esc(reason)}">Release payment</button><small>${esc(reason)}</small>` : `<button class="btn btn-primary btn-sm" data-action="mark-paid" data-id="${esc(item.id)}">Release payment</button>`}</div>`
            : item.status === 'paid'
              ? `<small>Reference: ${esc(item.reference || '—')}</small>`
              : '—';
        return `<tr><td class="mono">${esc(item.id)}</td><td>${esc(item.batch)}${item.openDispute ? `<br><small class="error-text">Open dispute · release blocked</small>` : ''}</td><td>${amountRate}</td><td>${badge(adjusted ? 'superseded' : item.status)}</td><td>${action}</td></tr>`;
      }),
    );
  if (type === 'disputes')
    return rowTable(
      state.role === 'farmer'
        ? [
            'farmer.table.dispute',
            'farmer.table.batch',
            'farmer.table.reason',
            'farmer.table.status',
            'farmer.table.action',
          ].map(t)
        : ['Dispute', 'Batch', 'Reason', 'Status', 'Action'],
      rows.map(
        (item) =>
          `<tr><td class="mono">${esc(item.id)}</td><td>${esc(item.batch)}</td><td>${esc(item.reason)}</td><td>${badge(item.status)}</td><td>${state.role === 'admin' ? `<button class="btn btn-soft btn-sm" data-action="review-dispute" data-id="${esc(item.id)}">Review</button>` : `<button class="btn btn-soft btn-sm" data-action="view-journey" data-batch-type="produce" data-id="${esc(item.batch)}">${state.role === 'farmer' ? t('farmer.table.viewBatch') : 'View batch'}</button>`}</td></tr>`,
      ),
    );
  if (type === 'users')
    return rowTable(
      ['Applicant', 'Email', 'Role', 'Region', 'Documents', 'Action'],
      rows.map(
        (item) =>
          `<tr><td>${esc(item.name)}</td><td>${esc(item.email)}</td><td>${esc(item.role)}</td><td>${esc(item.region)}</td><td>${esc((item.documents || []).join(', ') || '—')}</td><td><div class="row-act"><button class="btn btn-soft btn-sm" data-action="view-approval" data-id="${esc(item.id)}">Details</button><button class="btn btn-primary btn-sm" data-action="approve-user" data-id="${esc(item.id)}">Approve</button><button class="btn btn-soft btn-sm" data-action="start-reject-user" data-id="${esc(item.id)}">Reject</button></div></td></tr>`,
      ),
    );
  return empty('No records', 'No matching records are available.');
}

function pageHeading(title, subtitle) {
  return `<div class="page-head"><div><div class="eyebrow">${esc(t(`role.${state.role}`))} workspace</div><h1>${esc(title)}</h1><div class="sub">${esc(subtitle)}</div></div></div>`;
}

const INPUT_STEPS = [
  ['created', 'status.created'],
  ['dispatched', 'status.assigned'],
  ['in_transit', 'status.in_transit'],
  ['delivered', 'status.delivered'],
  ['confirmed', 'status.confirmed'],
];
const PRODUCE_STEPS = [
  ['created', 'status.created'],
  ['picked_up', 'status.picked_up'],
  ['in_transit', 'status.in_transit'],
  ['delivered', 'status.delivered'],
  ['received', 'status.received'],
];

function progressIndex(batchType, batch) {
  const steps = batchType === 'input' ? INPUT_STEPS : PRODUCE_STEPS;
  const status = batchType === 'produce' && batch.status === 'disputed' ? 'received' : batch.status;
  return Math.max(
    0,
    steps.findIndex(([key]) => key === status),
  );
}

function checkpointName(type) {
  const key = `checkpoint.${type}`;
  return t(key) === key ? type : t(key);
}

export function renderBatchProgress(batchType, batch, checkpoints = []) {
  const steps = batchType === 'input' ? INPUT_STEPS : PRODUCE_STEPS;
  const activeIndex = progressIndex(batchType, batch);
  const stepper = `<div class="batch-steps" aria-label="${batchType === 'input' ? t('verify.batchInput') : t('verify.batchProduce')}">${steps
    .map(
      ([, labelKey], index) =>
        `<div class="batch-step ${index < activeIndex ? 'complete' : index === activeIndex ? 'active' : ''}">
      <span class="batch-step-dot">${index < activeIndex ? icon('check') : index + 1}</span><span>${t(labelKey)}</span>
    </div>`,
    )
    .join('')}</div>`;
  const assignment =
    batchType === 'input' && batch.assignedAt
      ? `<li><span class="trail-dot assigned"></span><div><b>${t('progress.assignedToFarmer')}</b><small>${esc(fmtTime(batch.assignedAt))} · ${Number(batch.assignedQty ?? batch.qty).toLocaleString(getLocale())} ${esc(batch.unit)}</small><small>${renderSigner({ signerName: batch.assignedByName, signerRole: batch.assignedByRole, signerWallet: batch.assignedByWallet })}</small></div></li>`
      : '';
  const checkpointTrail = checkpoints
    .map(
      (item) =>
        `<li><span class="trail-dot"></span><div><b>${t('progress.checkpoint', { name: esc(checkpointName(item.type)) })}</b><small>${esc(fmtTime(item.at))}${item.gps ? ` · ${Number(item.gps.lat).toFixed(4)}, ${Number(item.gps.lng).toFixed(4)}` : ''}</small>
      <small>${renderSigner(item)}${item.signerWallet ? ` · <a href="${esc(addrUrl(item.signerWallet))}" target="_blank" rel="noopener noreferrer">${t('verify.walletLink')}</a>` : ''}${item.tx ? ` · <a href="${esc(txUrl(typeof item.tx === 'string' ? item.tx : item.tx.hash))}" target="_blank" rel="noopener noreferrer">${t('verify.transaction')}</a>` : ''}</small>
      <span class="evidence-chips">${item.gps ? '<span class="evidence-chip">GPS</span>' : ''}${item.photo?.hash ? '<span class="evidence-chip">Photo</span>' : ''}</span></div></li>`,
    )
    .join('');
  const confirmation =
    batchType === 'input' && batch.confirmedAt
      ? `<li><span class="trail-dot confirmed"></span><div><b>${t('progress.confirmed')}${batch.mismatch ? ` · ${t('progress.mismatchFlagged')}` : ''}</b><small>${esc(fmtTime(batch.confirmedAt))} · ${Number(batch.farmerQty).toLocaleString(getLocale())} ${esc(batch.unit)} ${t('progress.received')}</small><small>${renderSigner({ signerName: batch.confirmedByName, signerRole: batch.confirmedByRole, signerWallet: batch.confirmedByWallet })}</small></div></li>`
      : '';
  return `<div class="shipment-progress">${stepper}
    ${batch.mismatch ? `<div class="mismatch-note">${icon('triangle-alert')}${batch.gradeDowngrade ? t('progress.gradeMismatch') : t('progress.quantityMismatch', { pct: Math.abs(Number(batch.diffPct || 0)).toFixed(2) })} ${t('progress.disputeOpened')}</div>` : ''}
    <ol class="checkpoint-trail">${assignment}${checkpointTrail}${confirmation}${!assignment && !checkpointTrail && !confirmation ? `<li><small>${t('progress.emptyTrail')}</small></li>` : ''}</ol>
    ${evidenceGallery(checkpoints)}
  </div>`;
}

function renderInputShipmentCards(batches) {
  if (!batches.length) return empty(t('farmer.inputs.emptyTitle'), t('farmer.inputs.emptyBody'));
  return `<div class="shipment-list">${batches
    .map(
      (batch) => `<article class="card shipment-card">
    <div class="card-head"><div><span class="tag batch-type-input">${t('batch.typeInput')}</span> <b class="mono">${esc(batch.id)}</b><div class="shipment-title">${esc(batch.product)} · ${t('farmer.inputs.assigned', { qty: Number(batch.assignedQty ?? batch.qty).toLocaleString(getLocale()), unit: esc(batch.unit) })}</div></div>
      <div class="row-act">${badge(batch.status)}${batch.mismatch ? badge('disputed') : ''}</div></div>
    <div class="card-pad">${renderBatchProgress('input', batch, batch.checkpoints || [])}
      <div class="shipment-actions"><button class="btn btn-soft btn-sm" data-action="view-journey" data-batch-type="input" data-id="${esc(batch.id)}">${t('farmer.inputs.fullJourney')}</button>
      ${batch.status === 'delivered' ? `<button class="btn btn-primary btn-sm" data-action="confirm-input" data-id="${esc(batch.id)}">${t('farmer.inputs.confirm')}</button>` : ''}</div>
    </div></article>`,
    )
    .join('')}</div>`;
}

function renderInputReceiptModal(batch) {
  if (!batch) return '';
  return `<div class="batch-modal-backdrop" data-action="close-input-receipt"><section class="batch-modal" role="dialog" aria-modal="true" aria-labelledby="input-receipt-title">
    <button class="icon-btn batch-modal-close" data-action="close-input-receipt" aria-label="Close confirmation">${icon('x')}</button>
    <h2 id="input-receipt-title">${t('farmer.inputs.receiptTitle')}</h2><p>${esc(batch.id)} · ${esc(batch.product)} · ${t('farmer.inputs.assigned', { qty: Number(batch.assignedQty ?? batch.qty).toLocaleString(getLocale()), unit: esc(batch.unit) })}</p>
    ${qrScanner('input-receipt-qr-reader', 'input-receipt', t('qr.inputReceiptTitle'))}
    <div class="scan-confirmation" data-scan-confirmation="input-receipt" aria-live="polite">${t('farmer.inputs.scanConfirm')}</div>
    <form data-form="confirm-input" class="batch-modal-form"><input type="hidden" name="id" value="${esc(batch.id)}">
      <div class="field"><label for="input-qty-received">${t('farmer.inputs.receivedQuantity')} (${esc(batch.unit)})</label><input class="input" id="input-qty-received" name="qtyReceived" type="number" min="0.01" step="any" value="${Number(batch.assignedQty ?? batch.qty)}" required></div>
      <div class="field"><label for="input-receipt-note">${t('farmer.inputs.note')}</label><textarea class="input" id="input-receipt-note" name="note" rows="3" placeholder="${t('farmer.inputs.note')}"></textarea></div>
      <div class="row-act"><button class="btn btn-ghost" type="button" data-action="close-input-receipt">${t('farmer.inputs.cancel')}</button><button class="btn btn-primary" type="submit" disabled>${t('farmer.inputs.confirm')}</button></div>
    </form></section></div>`;
}

function renderBatchJourney(batchType, batch, checkpoints, events = []) {
  const label = batchType === 'input' ? batch.product : batch.crop;
  return `<div class="batch-modal-backdrop" data-action="close-batch-modal"><section class="batch-modal journey-modal" role="dialog" aria-modal="true" aria-labelledby="journey-title">
    <button class="icon-btn batch-modal-close" data-action="close-batch-modal" aria-label="Close journey">${icon('x')}</button>
    <span class="tag ${batchType === 'input' ? 'batch-type-input' : 'batch-type-produce'}">${batchType === 'input' ? 'Input' : 'Produce'}</span>
    <h2 id="journey-title">${esc(batch.id)} · ${esc(label)}</h2>
    ${batchType === 'produce' ? liveLocationPanel(batch.id) : ''}
    ${renderBatchProgress(batchType, batch, checkpoints)}
    <section class="verify-section"><h3>Signed journey events</h3><ol class="verify-event-list">${events.map(renderVerifyEvent).join('')}</ol></section>
    ${blockchainPanel(batch)}
    <div class="row-act"><button class="btn btn-ghost" data-action="close-batch-modal">Close</button></div>
  </section></div>`;
}

export async function openBatchJourney(batchType, id) {
  const root = $('#modal-root');
  if (!root) return;
  destroyLive();
  const journey = await api.verify.lookup(id);
  if (journey.batchType !== batchType)
    throw new ApiError(404, 'Batch type does not match the selected record.');
  root.innerHTML = renderBatchJourney(batchType, journey.batch, journey.checkpoints, journey.events);
  afterRender(root);
}

export function expectedCheckpoint(batchType, batch, checkpoints) {
  const lastType = checkpoints.at(-1)?.type;
  let next = '';
  if (lastType === 'pickup') next = 'transit';
  else if (lastType === 'transit') next = 'delivery';
  else if (lastType !== 'delivery') {
    next =
      batchType === 'input'
        ? batch.status === 'dispatched'
          ? 'pickup'
          : ''
        : batch.status === 'created'
          ? 'pickup'
          : '';
  }
  const compatible = {
    pickup: batchType === 'input' ? batch.status === 'dispatched' : batch.status === 'created',
    transit: batchType === 'input' ? batch.status === 'in_transit' : batch.status === 'picked_up',
    delivery: batch.status === 'in_transit',
  };
  return compatible[next] ? next : '';
}

async function pageFarmerDash() {
  const [produce, inputs, payments, disputes] = await Promise.all([
    api.produceBatches.list(),
    api.inputBatches.list(),
    api.payments.list(),
    api.disputes.list(),
  ]);
  return `${pageHeading(t('farmer.dashboard.greeting', { name: esc(state.user.name.split(' ')[0]) }), t('farmer.dashboard.subtitle'))}
    <div class="grid g-4">${stat(t('farmer.dashboard.produce'), produce.length)}${stat(t('farmer.dashboard.inputs'), inputs.length, 'amber')}${stat(t('farmer.dashboard.pendingPayments'), payments.filter((p) => p.status === 'pending').length, 'blue')}${stat(t('farmer.dashboard.openDisputes'), disputes.filter((d) => d.status === 'open').length, 'red')}</div>
    <div class="grid g-2"><section class="card"><div class="card-head"><b>${t('farmer.dashboard.produce')}</b></div>${renderRows(produce, 'produce')}</section><section class="card"><div class="card-head"><b>${t('farmer.dashboard.inputs')}</b></div>${renderRows(inputs, 'input')}</section></div>`;
}

async function pageInputShipments() {
  const batches = await api.inputBatches.list();
  const shipments = await Promise.all(
    batches.map(async (batch) => ({
      ...batch,
      checkpoints: await api.checkpoints.listFor(batch.id),
    })),
  );
  const receiptBatch = shipments.find((batch) => batch.id === state.selectedInputReceipt);
  return `${pageHeading(t('farmer.inputs.title'), t('farmer.inputs.subtitle'))}${renderInputShipmentCards(shipments)}${renderInputReceiptModal(receiptBatch)}`;
}
async function pageProduceBatches() {
  return `${pageHeading(t('farmer.produce.title'), t('farmer.produce.subtitle'))}${renderRows(await api.produceBatches.list(), 'produce')}`;
}
async function pageFarmerPayments() {
  const [payments, batches] = await Promise.all([api.payments.list(), api.produceBatches.list()]);
  state.notifications = await api.notifications.list();
  const previous = state.paymentStatusSnapshot || {};
  const snapshot = Object.fromEntries(payments.map((payment) => [payment.id, payment.status]));
  const newlyPaid = payments.filter(
    (payment) => payment.status === 'paid' && previous[payment.id] === 'pending',
  );
  for (const payment of newlyPaid) showToast(t('toast.paymentPaid', { batch: payment.batch }), 'green');
  state.paymentStatusSnapshot = snapshot;
  state.paymentPollTimer = window.setInterval(async () => {
    try {
      const current = await api.payments.list();
      const latest = Object.fromEntries(current.map((payment) => [payment.id, payment.status]));
      const paid = current.filter(
        (payment) => payment.status === 'paid' && state.paymentStatusSnapshot[payment.id] === 'pending',
      );
      if (!paid.length) return;
      state.paymentStatusSnapshot = latest;
      state.notifications = await api.notifications.list();
      paid.forEach((payment) => showToast(t('toast.paymentPaid', { batch: payment.batch }), 'green'));
      await renderApp();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not refresh payment status.');
    }
  }, 20_000);
  const byBatch = new Map(payments.map((payment) => [payment.batch, payment]));
  const timelines = batches
    .map((batch) => {
      const payment = byBatch.get(batch.id);
      const steps = [
        [
          t('farmer.payments.receiptVerified'),
          ['received', 'disputed'].includes(batch.status),
          batch.receivedAt || payment?.receipt?.at,
        ],
        [t('farmer.payments.pending'), Boolean(payment && payment.status === 'pending'), payment?.createdAt],
        [t('farmer.payments.paid'), payment?.status === 'paid', payment?.at],
      ];
      return `<article class="card payment-timeline"><div class="card-head"><b>${esc(batch.id)} · ${esc(batch.crop)}</b>${payment ? badge(payment.status) : badge(batch.status)}</div>
      <ol>${steps.map(([label, complete, at]) => `<li class="${complete ? 'complete' : ''}"><span></span><div><b>${label}</b><small>${at ? esc(fmtTime(at)) : t('farmer.payments.waiting')}</small></div></li>`).join('')}</ol>
      ${payment ? `<p>${inr(payment.amount)} ${payment.status === 'paid' ? `· Reference ${esc(payment.reference || '—')}` : ''}</p>` : ''}</article>`;
    })
    .join('');
  return `${pageHeading(t('farmer.payments.title'), t('farmer.payments.subtitle'))}${timelines || empty(t('farmer.payments.emptyTitle'), t('farmer.payments.emptyBody'))}`;
}
async function pageFarmerDisputes() {
  return `${pageHeading(t('farmer.disputes.title'), t('farmer.disputes.subtitle'))}${renderRows(await api.disputes.list(), 'disputes')}${renderRaiseDisputeForm()}`;
}
async function pageCreateProduce() {
  return `${pageHeading(t('farmer.create.title'), t('farmer.create.subtitle'))}<form data-form="create-produce" class="card"><div class="card-pad"><div class="form-grid">
    <div class="field"><label>${t('farmer.create.crop')}</label><input class="input" name="crop" required /></div><div class="field"><label>${t('farmer.create.quantity')}</label><input class="input" name="qty" type="number" min="1" required /></div>
    <div class="field"><label>${t('farmer.create.grade')}</label><select class="select" name="grade"><option>A</option><option>B</option><option>C</option></select></div><div class="field"><label>${t('farmer.create.factoryId')}</label><input class="input" name="dest" value="u_fact" required /></div>
    </div><button class="btn btn-primary" type="submit">${t('farmer.create.submit')}</button></div></form>`;
}
async function pageMarket() {
  const prices = await api.market.prices();
  const rows = Object.entries(prices)
    .filter(([, values]) => Array.isArray(values))
    .map(([crop, values]) => `<tr><td>${esc(crop)}</td><td>${inr(values.at(-1))}</td></tr>`);
  return `${pageHeading(t('farmer.market.title'), t('farmer.market.subtitle'))}${rowTable(['Crop', 'Recent price (INR)'], rows)}`;
}

async function pageDistDash() {
  const batches = await api.inputBatches.list();
  return `${pageHeading('Distributor Dashboard', 'Manage input supply batches and dispatch progress.')}
    <div class="grid g-4">${stat('Input batches', batches.length)}${stat('Delivered', batches.filter((batch) => batch.status === 'delivered').length, 'blue')}
      ${stat('Confirmed', batches.filter((batch) => batch.status === 'confirmed').length)}
      ${stat('Mismatch', batches.filter((batch) => batch.mismatch).length, 'red')}</div>${renderRows(batches, 'input')}`;
}
async function pageCreateInput() {
  const farmers = await api.users.list();
  return `${pageHeading('Create Input Batch', 'Register an input batch, then assign it for dispatch.')}<form data-form="create-input" class="card"><div class="card-pad"><div class="form-grid">
    <div class="field"><label>Product</label><input class="input" name="product" required /></div><div class="field"><label>Type</label><input class="input" name="type" value="Fertilizer" required /></div>
    <div class="field"><label>Quantity</label><input class="input" name="qty" type="number" min="1" required /></div><div class="field"><label>Unit</label><input class="input" name="unit" value="kg" required /></div>
    <div class="field"><label>Assign farmer (optional)</label><select class="select" name="farmer"><option value="">Assign later</option>${farmers
      .filter((user) => user.role === 'farmer')
      .map((user) => `<option value="${esc(user.id)}">${esc(user.name)}</option>`)
      .join('')}</select></div>
    <div class="field"><label>Certificate</label><input class="input" name="cert" /></div><div class="field"><label>Manufacture date</label><input class="input" name="mfg" type="date" /></div><div class="field"><label>Expiry date</label><input class="input" name="exp" type="date" /></div>
    </div><button class="btn btn-primary" type="submit">Create batch</button></div></form>`;
}
function renderAssignmentModal(batch, users) {
  if (!batch) return '';
  const farmers = users.filter((user) => user.role === 'farmer');
  const transporters = users.filter((user) => user.role === 'transporter' && user.verified);
  return `<div class="batch-modal-backdrop" data-action="close-assign-input"><section class="batch-modal" role="dialog" aria-modal="true" aria-labelledby="assign-input-title">
    <button class="icon-btn batch-modal-close" data-action="close-assign-input" aria-label="Close assignment">${icon('x')}</button>
    <h2 id="assign-input-title">Assign &amp; dispatch input</h2><p>${esc(batch.id)} · ${esc(batch.product)} · ${Number(batch.qty).toLocaleString(getLocale())} ${esc(batch.unit)} available</p>
    <form data-form="assign-input" class="batch-modal-form"><input type="hidden" name="id" value="${esc(batch.id)}">
      <div class="field"><label for="assign-farmer">Farmer</label><select class="select" id="assign-farmer" name="farmerId" required><option value="">Choose farmer</option>${farmers.map((user) => `<option value="${esc(user.id)}">${esc(user.name)} · ${esc(user.region)}</option>`).join('')}</select></div>
      <div class="field"><label for="assign-qty">Quantity assigned (${esc(batch.unit)})</label><input class="input" id="assign-qty" name="qtyAssigned" type="number" min="0.01" max="${Number(batch.qty)}" step="any" value="${Number(batch.qty)}" data-total="${Number(batch.qty)}" data-unit="${esc(batch.unit)}" required><small class="muted">Remaining: <span data-assignment-remaining>0 ${esc(batch.unit)}</span></small></div>
      <div class="field"><label for="assign-transporter">Verified transporter</label><select class="select" id="assign-transporter" name="transporterId" required><option value="">Choose transporter</option>${transporters.map((user) => `<option value="${esc(user.id)}">${esc(user.name)}${user.meta?.vehicle ? ` · ${esc(user.meta.vehicle)}` : ''}</option>`).join('')}</select></div>
      <div class="row-act"><button class="btn btn-ghost" type="button" data-action="close-assign-input">Cancel</button><button class="btn btn-primary" type="submit">Assign &amp; dispatch</button></div>
    </form></section></div>`;
}

async function pageAssignments() {
  const [batches, users] = await Promise.all([api.inputBatches.list(), api.users.list()]);
  const selected = batches.find(
    (batch) => batch.id === state.assignmentBatchId && batch.status === 'created',
  );
  return `${pageHeading('Assignments', 'Choose a farmer, assigned quantity and verified transporter for each dispatch.')}${renderRows(batches, 'input')}${renderAssignmentModal(selected, users)}`;
}

async function pageDispatchHistory() {
  const batches = (await api.inputBatches.list()).filter((batch) => batch.status !== 'created');
  const records = await Promise.all(
    batches.map(async (batch) => ({
      batch,
      checkpoints: await api.checkpoints.listFor(batch.id),
    })),
  );
  const history = records.length
    ? `<div class="shipment-list">${records
        .map(
          ({ batch, checkpoints }) =>
            `<article class="card shipment-card"><div class="card-head"><div><span class="tag batch-type-input">Input</span> <b class="mono">${esc(batch.id)}</b><div class="shipment-title">${esc(batch.product)} · ${Number(batch.assignedQty ?? batch.qty).toLocaleString(getLocale())} ${esc(batch.unit)}</div></div>
      <div class="row-act">${badge(batch.status)}${batch.mismatch ? badge('disputed') : ''}</div></div>
      <div class="card-pad"><p class="muted">Farmer: ${esc(batch.farmer || '—')} · Transporter: ${esc(batch.transporter || '—')}</p>
        ${renderBatchProgress('input', batch, checkpoints)}
        <div class="row-act"><button class="btn btn-soft btn-sm" data-action="view-journey" data-batch-type="input" data-id="${esc(batch.id)}">Full journey</button>
        ${batch.tx?.hash ? `<a class="mono" href="${txUrl(batch.tx.hash)}" target="_blank" rel="noopener noreferrer">${esc(shortHash(batch.tx.hash))}</a>` : ''}</div>
      </div></article>`,
        )
        .join('')}</div>`
    : empty('No dispatch history', 'Input assignments and their checkpoint trail will appear here.');
  return `${pageHeading('Dispatch History', 'Review each assigned input batch and its pickup, transit and delivery scans.')}${history}`;
}

async function pageTransDash() {
  const [produce, inputs] = await Promise.all([api.produceBatches.list(), api.inputBatches.list()]);
  const jobs = [
    ...inputs.map((batch) => ({
      ...batch,
      batchType: 'input',
      item: batch.product,
      quantity: batch.assignedQty ?? batch.qty,
    })),
    ...produce.map((batch) => ({
      ...batch,
      batchType: 'produce',
      item: batch.crop,
      quantity: batch.declared,
    })),
  ].filter((batch) => ['dispatched', 'created', 'picked_up', 'in_transit'].includes(batch.status));
  const rows = jobs.map(
    (
      batch,
    ) => `<tr><td><span class="tag ${batch.batchType === 'input' ? 'batch-type-input' : 'batch-type-produce'}">${t(batch.batchType === 'input' ? 'batch.typeInput' : 'batch.typeProduce')}</span></td>
    <td class="mono">${esc(batch.id)}</td><td>${esc(batch.item)}</td><td>${Number(batch.quantity).toLocaleString(getLocale())} ${esc(batch.unit)}</td><td>${badge(batch.status)}</td>
    <td><div class="row-act"><button class="btn btn-primary btn-sm" data-action="scan-job" data-batch-type="${batch.batchType}" data-id="${esc(batch.id)}">${t('transporter.openScan')}</button>
      ${['picked_up', 'in_transit'].includes(batch.status) ? `<button class="btn btn-soft btn-sm" data-action="toggle-live-location" data-batch-type="${batch.batchType}" data-id="${esc(batch.id)}">${state.liveBatchId === batch.id ? t('transporter.stopLocation') : t('transporter.shareLocation')}</button>` : ''}</div></td></tr>`,
  );
  return `${pageHeading(t('transporter.dashboard.title'), t('transporter.dashboard.subtitle'))}${rowTable(
    [
      'transporter.table.type',
      'transporter.table.batch',
      'transporter.table.item',
      'transporter.table.quantity',
      'transporter.table.status',
      'transporter.table.action',
    ].map((key) => t(key)),
    rows,
  )}`;
}

async function pageScanCheckpoint() {
  const [produce, inputs, queued] = await Promise.all([
    api.produceBatches.list(),
    api.inputBatches.list(),
    listQueuedCheckpoints(),
  ]);
  const jobs = [
    ...inputs.map((batch) => ({ batch, batchType: 'input', label: batch.product })),
    ...produce.map((batch) => ({ batch, batchType: 'produce', label: batch.crop })),
  ];
  const options = (
    await Promise.all(
      jobs.map(async (job) => {
        const checkpoints = await api.checkpoints.listFor(job.batch.id);
        const progress = withQueuedProgress(job.batch, job.batchType, queued);
        const trail = [...checkpoints, ...progress.checkpoints].sort((a, b) => a.at.localeCompare(b.at));
        return {
          ...job,
          batch: progress.batch,
          checkpoints: trail,
          next: expectedCheckpoint(job.batchType, progress.batch, trail),
        };
      }),
    )
  ).filter((job) => job.next);
  const activeOptions = options.filter((job) => job.next);
  const selectedKey =
    state.scanBatchKey &&
    activeOptions.some((job) => `${job.batchType}:${job.batch.id}` === state.scanBatchKey)
      ? state.scanBatchKey
      : activeOptions[0]
        ? `${activeOptions[0].batchType}:${activeOptions[0].batch.id}`
        : '';
  state.scanBatchKey = selectedKey;
  const selected = activeOptions.find((job) => `${job.batchType}:${job.batch.id}` === selectedKey);
  if (!selected)
    return `${pageHeading(t('transporter.scan.title'), t('transporter.scan.subtitle'))}${empty(t('transporter.scan.emptyTitle'), t('transporter.scan.emptyBody'))}`;
  const availableOptions = activeOptions
    .map(
      (job) =>
        `<option value="${job.batchType}:${esc(job.batch.id)}" data-batch-type="${job.batchType}" data-batch-id="${esc(job.batch.id)}" data-next="${esc(job.next)}" ${`${job.batchType}:${job.batch.id}` === selectedKey ? 'selected' : ''}>${t(job.batchType === 'input' ? 'batch.typeInput' : 'batch.typeProduce')} · ${esc(job.batch.id)} · ${esc(job.label)} · ${t('transporter.scan.next')}: ${esc(t(`checkpoint.${job.next}`))}</option>`,
    )
    .join('');
  return `${pageHeading(t('transporter.scan.title'), t('transporter.scan.subtitle'))}
    <form data-form="scan-checkpoint" class="card"><div class="card-pad"><div class="form-grid">
      <div class="field span2"><label>${t('transporter.scan.shipmentQr')}</label>${qrScanner('checkpoint-qr-reader', 'checkpoint', t('qr.checkpointTitle'))}</div>
      <div class="field span2"><label for="scan-batch-choice">${t('transporter.scan.assignedShipment')}</label><select class="select" name="batchChoice" id="scan-batch-choice" data-batch-choice required>${availableOptions}</select></div>
      <input type="hidden" name="batchType"><input type="hidden" name="batchId"><input type="hidden" name="type">
    </div>    <div class="scan-confirmation" id="checkpoint-confirmation" aria-live="polite">${t('transporter.scan.confirmBeforeLog')}</div>
    <section class="checkpoint-location" aria-label="${t('transporter.scan.locationIntro')}">
      <div class="row-act"><button class="btn btn-soft btn-sm" type="button" data-action="capture-checkpoint-location">${t('transporter.scan.location')}</button><span class="tag location-warning" data-location-warning hidden>${t('transporter.scan.unverified')}</span></div>
      <p class="muted" data-location-status>${t('transporter.scan.captureLocation')}</p>
      <div class="form-grid" data-manual-location hidden><div class="field"><label for="checkpoint-lat">${t('transporter.scan.latitude')}</label><input class="input" id="checkpoint-lat" name="gpsLat" type="number" step="any"></div>
      <div class="field"><label for="checkpoint-lng">${t('transporter.scan.longitude')}</label><input class="input" id="checkpoint-lng" name="gpsLng" type="number" step="any"></div></div>
      <input type="hidden" name="gpsSource" value=""><input type="hidden" name="gpsAccuracy" value="">
    </section>
    <div class="field checkpoint-photo-field"><label for="checkpoint-photo">${t('transporter.scan.photo')} <span data-photo-required-label></span></label>
      <input class="input" id="checkpoint-photo" name="photoFile" type="file" accept="image/*" capture="environment">
      <small class="muted">${t('transporter.scan.deliveryPhotoHint')}</small>
      <div data-photo-preview class="photo-preview" hidden></div></div>
    <button class="btn btn-primary" type="submit" disabled>${t('transporter.scan.log')}</button></div></form>`;
}
async function pageRoutes() {
  const [produce, inputs] = await Promise.all([api.produceBatches.list(), api.inputBatches.list()]);
  const jobs = [
    ...inputs.map((batch) => ({ batch, batchType: 'input', label: batch.product })),
    ...produce.map((batch) => ({ batch, batchType: 'produce', label: batch.crop })),
  ];
  const rows = await Promise.all(
    jobs.map(async ({ batch, batchType, label }) => {
      const checkpoints = await api.checkpoints.listFor(batch.id);
      return checkpoints.length
        ? `<tr><td><span class="tag ${batchType === 'input' ? 'batch-type-input' : 'batch-type-produce'}">${batchType === 'input' ? 'Input' : 'Produce'}</span></td><td class="mono">${esc(batch.id)}</td><td>${esc(label)}</td><td>${checkpoints.length}</td><td>${badge(batch.status)}</td><td><button class="btn btn-soft btn-sm" data-action="view-journey" data-batch-type="${batchType}" data-id="${esc(batch.id)}">View journey</button></td></tr>`
        : '';
    }),
  );
  return `${pageHeading('Routes', 'Shipment checkpoints logged by transporters.')}${rowTable(['Type', 'Batch', 'Item', 'Checkpoints', 'Status', 'Action'], rows.filter(Boolean))}`;
}

async function pageFactoryDash() {
  const [batches, payments] = await Promise.all([api.produceBatches.list(), api.payments.list()]);
  return `${pageHeading('Factory Dashboard', 'Incoming produce, receipts and payments.')}${stat('Incoming batches', batches.filter((batch) => batch.status === 'delivered').length)}${renderRows(payments, 'payments')}`;
}
async function pageReceiveGrade() {
  const batches = (await api.produceBatches.list()).filter((batch) => batch.status === 'delivered');
  return `${pageHeading('Receive & Grade', 'Scan a delivered batch QR, review actual quantity and grade, then record the receipt.')}${renderRows(batches, 'produce')}
    <form data-form="receive-produce" class="card"><div class="card-pad">
      ${qrScanner('factory-qr-reader', 'factory', 'Scan produce batch QR')}
      <div class="scan-confirmation" id="factory-confirmation" aria-live="polite">Scan or enter a batch ID to review the shipment before receiving it.</div>
      <div id="factory-live-location"></div>
      <input type="hidden" name="declared"><input type="hidden" name="declaredGrade">
      <div class="receipt-comparison" data-receipt-preview hidden aria-live="polite"></div>
      <div class="form-grid"><div class="field"><label>Batch ID</label><input class="input" name="id" readonly required /></div><div class="field"><label>Received quantity</label><input class="input" name="qtyReceived" type="number" min="1" required /></div><div class="field"><label>Grade received</label><select class="select" name="gradeReceived"><option>A</option><option>B</option><option>C</option></select></div>
        <div class="field"><label>Agreed rate (₹ / kg)</label><input class="input" name="agreedRate" type="number" min="0.01" step="any" value="40" required><small>Rate source: Agmarknet reference</small></div>
        <div class="field span2"><label>Receipt photo <span data-receipt-photo-label>(required if mismatch)</span></label><input class="input" name="receiptPhoto" type="file" accept="image/*" capture="environment"><div class="photo-preview" data-receipt-photo-preview hidden></div></div>
      </div>
      <div class="receipt-dispute-notice" data-receipt-dispute-notice hidden>A dispute will be opened automatically. A receipt photo is required.</div>
      <button class="btn btn-primary" type="submit" disabled>Record receipt</button></div></form>${renderRaiseDisputeForm()}`;
}
async function pageFactoryPayments() {
  const [payments, batches, disputes] = await Promise.all([
    api.payments.list(),
    api.produceBatches.list(),
    api.disputes.list(),
  ]);
  const enriched = payments.map((payment) => ({
    ...payment,
    qty: payment.receipt?.qtyReceived || batches.find((batch) => batch.id === payment.batch)?.qty,
    openDispute: disputes.some((dispute) => dispute.batch === payment.batch && dispute.status === 'open'),
    superseded: disputes.some(
      (dispute) =>
        dispute.batch === payment.batch &&
        dispute.status === 'resolved' &&
        dispute.outcome === 'adjusted_payment' &&
        dispute.priorPaymentIds?.includes(payment.id),
    ),
  }));
  const newPaymentForm = batches
    .filter(
      (batch) =>
        ['received', 'disputed'].includes(batch.status) &&
        disputes.some(
          (dispute) =>
            dispute.batch === batch.id &&
            dispute.status === 'resolved' &&
            dispute.outcome === 'adjusted_payment',
        ) &&
        payments
          .filter((payment) => payment.batch === batch.id)
          .every((payment) =>
            disputes.some(
              (dispute) =>
                dispute.batch === batch.id &&
                dispute.outcome === 'adjusted_payment' &&
                dispute.priorPaymentIds?.includes(payment.id),
            ),
          ),
    )
    .map(
      (
        batch,
      ) => `<form data-form="create-payment" class="card card-pad payment-new-form"><b>New adjusted payment · ${esc(batch.id)}</b>
      <input type="hidden" name="batchId" value="${esc(batch.id)}"><input type="hidden" name="qty" value="${Number(batch.qty)}">
      <div class="form-grid"><div class="field"><label>Agreed rate (₹ / kg)</label><input class="input" name="rate" type="number" min="0.01" step="any" value="40" required></div>
      <div class="field"><label>Amount (₹)</label><input class="input" name="amount" type="number" min="0.01" step="any" value="${Number(batch.qty) * 40}" required></div></div>
      <small>Rate source: Agmarknet reference. This creates a new entry; prior payments remain unchanged.</small><button class="btn btn-primary" type="submit">Create payment entry</button></form>`,
    )
    .join('');
  const markPaidModal = renderPaymentReferenceModal(
    enriched.find((item) => item.id === state.selectedPaymentId),
  );
  return `${pageHeading('Payments', 'Set an agreed rate and release pending payments with a UTR or cheque reference.')}${renderRows(enriched, 'payments')}${newPaymentForm}${markPaidModal}`;
}
async function pageSupplierHistory() {
  const batches = await api.produceBatches.list();
  return `${pageHeading('Supplier History', 'Produce received from suppliers.')}${renderRows(batches, 'produce')}`;
}

async function pageAdminDash() {
  const [users, disputes, inputs, produce, health] = await Promise.all([
    api.users.list(),
    api.disputes.list(),
    api.inputBatches.list(),
    api.produceBatches.list(),
    api.chain.status(),
  ]);
  const failedWrites = health.failedWrites || [];
  return `${pageHeading('Admin Dashboard', 'Read-only ledger oversight and governance.')}
    <div class="grid g-4">${stat('Users', users.length)}${stat('Input batches', inputs.length)}${stat('Produce batches', produce.length)}${stat('Open disputes', disputes.filter((item) => item.status === 'open').length, 'red')}</div>
    <section class="card card-pad system-health"><div><div class="eyebrow">System health</div><h2>${esc(health.network)} · ${health.simulated ? 'Simulated' : 'Live'}</h2></div>
      <div class="health-grid"><div><small>Chain status</small><b>${health.blockNumber ? `Block #${Number(health.blockNumber).toLocaleString(getLocale())}` : 'Unavailable'}</b></div>
        <div><small>Last event synced</small><b>${esc(fmtTime(health.lastEventSyncedAt))}</b></div>
        <div><small>Pending chain writes</small><b>${Number(health.pendingWrites || 0)}</b></div>
        <div><small>Failed writes</small><b>${failedWrites.length}</b></div></div>
      ${failedWrites.length ? `<ul class="failed-write-list">${failedWrites.map((write) => `<li><span><b>${esc(write.label || write.id)}</b><small>${esc(write.error || 'Write failed')}</small></span><button class="btn btn-soft btn-sm" data-action="retry-chain-writes">Retry</button></li>`).join('')}</ul>` : '<p class="muted">No failed chain writes.</p>'}
    </section>${renderRows(disputes, 'disputes')}`;
}
async function pageApprovals() {
  const pending = await api.users.pending();
  const selected = pending.find((user) => user.id === state.selectedApproval);
  const rejecting = state.selectedRejectUser === selected?.id;
  const details = selected
    ? `<div class="drawer-scrim" data-action="close-approval"></div><aside class="detail-drawer" role="dialog" aria-modal="true" aria-label="Registration details">
    <button class="icon-btn drawer-close" data-action="close-approval" aria-label="Close details">${icon('x')}</button>
    <div class="eyebrow">Registration details</div><h2>${esc(selected.name)}</h2><p>${esc(selected.email)} · ${esc(selected.role)}</p>
    <dl>${Object.entries(selected)
      .filter(
        ([key]) =>
          ![
            'id',
            'name',
            'email',
            'role',
            'documents',
            'status',
            'registeredAt',
            'color',
            'verified',
            'wallet',
            'meta',
          ].includes(key),
      )
      .map(
        ([key, value]) =>
          `<div><dt>${esc(key.replaceAll('_', ' '))}</dt><dd>${esc(Array.isArray(value) ? value.join(', ') : value)}</dd></div>`,
      )
      .join('')}
      ${Object.entries(selected.meta || {})
        .map(
          ([key, value]) =>
            `<div><dt>${esc(key.replaceAll('_', ' '))}</dt><dd>${esc(Array.isArray(value) ? value.join(', ') : value)}</dd></div>`,
        )
        .join('')}
      <div><dt>Uploaded documents</dt><dd>${(selected.documents || []).length ? selected.documents.map((doc) => `<span class="document-name">${esc(doc)}</span>`).join(' ') : 'None uploaded'}</dd></div>
    </dl>${
      rejecting
        ? `<form data-form="reject-user" class="resolution-form"><input type="hidden" name="id" value="${esc(selected.id)}"><div class="field"><label>Reason for rejection</label><textarea class="input" name="reason" minlength="5" required rows="3"></textarea></div><div class="row-act"><button class="btn btn-soft" type="button" data-action="cancel-reject-user">Cancel</button><button class="btn btn-primary" type="submit">Reject registration</button></div></form>`
        : `<div class="drawer-actions"><button class="btn btn-primary" data-action="approve-user" data-id="${esc(selected.id)}">Approve</button><button class="btn btn-soft" data-action="start-reject-user" data-id="${esc(selected.id)}">Reject</button></div>`
    }
  </aside>`
    : '';
  return `${pageHeading('Approvals', 'Review registration details and uploaded documents.')}${renderRows(pending, 'users')}${details}`;
}
async function pageAdminUsers() {
  const [accounts, pending] = await Promise.all([api.users.list(), api.users.pending()]);
  const allUsers = [...accounts, ...pending];
  const { role, search } = state.adminUserFilters;
  const query = search.trim().toLowerCase();
  const users = allUsers.filter(
    (user) =>
      (!role || user.role === role) &&
      (!query || `${user.name} ${user.email} ${user.region} ${user.wallet}`.toLowerCase().includes(query)),
  );
  const rows = users.map((user) => {
    const pendingApproval = user.status === 'pending';
    const wallet = user.wallet
      ? `<span class="mono">${esc(shortHash(user.wallet))}</span><div class="row-act"><button class="copy" data-action="copy" data-val="${esc(user.wallet)}" aria-label="Copy wallet">${icon('copy')}</button><a href="${esc(addrUrl(user.wallet))}" target="_blank" rel="noopener noreferrer">Polygonscan</a></div>`
      : '<span class="muted">Assigned on approval</span>';
    const action = pendingApproval
      ? `<button class="btn btn-soft btn-sm" data-action="review-approval-user" data-id="${esc(user.id)}">Details</button><button class="btn btn-primary btn-sm" data-action="approve-user" data-id="${esc(user.id)}">Approve</button><button class="btn btn-soft btn-sm" data-action="reject-pending-user" data-id="${esc(user.id)}">Reject</button>`
      : user.role === 'admin'
        ? '—'
        : user.status === 'suspended'
          ? `<button class="btn btn-soft btn-sm" data-action="activate-user" data-id="${esc(user.id)}">Activate</button>`
          : `<button class="btn btn-soft btn-sm" data-action="suspend-user" data-id="${esc(user.id)}">Suspend</button>`;
    return `<tr><td><b>${esc(user.name)}</b><small class="table-sub">${esc(user.email)}</small></td>
    <td>${esc(user.role)}</td><td>${user.verified ? '<span class="verified-state verified">Verified</span>' : '<span class="verified-state">Unverified</span>'}</td>
    <td>${wallet}</td>
    <td>${esc(fmtDate(user.joinedAt || user.registeredAt))}</td><td>${badge(user.status || 'active')}</td>
    <td><div class="row-act">${action}</div></td></tr>`;
  });
  return `${pageHeading('Users', 'Identity directory. Wallet addresses are immutable.')}
    <form data-form="admin-user-filter" class="filter-bar card card-pad"><div class="field"><label>Search users</label><input class="input" name="search" value="${esc(search)}" placeholder="Name, email, region or wallet"></div>
      <div class="field"><label>Role</label><select class="select" name="role"><option value="">All roles</option>${['farmer', 'distributor', 'transporter', 'factory', 'admin'].map((value) => `<option value="${value}" ${role === value ? 'selected' : ''}>${value}</option>`).join('')}</select></div>
      <button class="btn btn-primary" type="submit">Apply filters</button></form>
    ${rows.length ? rowTable(['User', 'Role', 'Verification', 'Wallet address', 'Joined', 'Status', 'Account action'], rows) : empty('No users found', 'Change the role filter or search terms.')}`;
}
async function pageAllBatches() {
  const [inputs, produce, users] = await Promise.all([
    api.inputBatches.list(),
    api.produceBatches.list(),
    api.users.list(),
  ]);
  const filters = state.ledgerFilters;
  const userNames = new Map(users.map((user) => [user.id, user.name]));
  const records = [
    ...inputs.map((batch) => ({
      ...batch,
      batchType: 'input',
      item: batch.product,
      quantity: batch.assignedQty ?? batch.qty,
    })),
    ...produce.map((batch) => ({
      ...batch,
      batchType: 'produce',
      item: batch.crop,
      quantity: batch.declared ?? batch.qty,
    })),
  ];
  const visible = records.filter((batch) => {
    const date = String(batch.createdAt || batch.tx?.at || '').slice(0, 10);
    return (
      (!filters.type || filters.type === batch.batchType) &&
      (!filters.status || filters.status === batch.status) &&
      (!filters.from || date >= filters.from) &&
      (!filters.to || date <= filters.to) &&
      (!filters.farmer || batch.farmer === filters.farmer) &&
      (!filters.mismatchOnly || batch.mismatch || batch.status === 'disputed')
    );
  });
  const rows = visible.map(
    (
      batch,
    ) => `<tr data-ledger-row><td class="mono">${esc(batch.id)} <span class="tag ${batch.batchType === 'input' ? 'batch-type-input' : 'batch-type-produce'}">${batch.batchType}</span></td>
    <td>${esc(batch.item)}</td><td>${esc(userNames.get(batch.farmer) || batch.farmer || '—')}</td><td>${Number(batch.quantity || 0).toLocaleString(getLocale())} ${esc(batch.unit || 'kg')}</td>
    <td>${badge(batch.status)}${batch.mismatch ? ` ${badge('mismatch')}` : ''}</td><td>${esc(fmtDate(batch.createdAt || batch.tx?.at))}</td>
    <td><button class="btn btn-soft btn-sm" data-action="view-journey" data-batch-type="${batch.batchType}" data-id="${esc(batch.id)}">View journey</button>
      <span class="ledger-lock" title="Immutable — enforced by smart contract" aria-label="Immutable — enforced by smart contract">${icon('lock-keyhole')}</span></td></tr>`,
  );
  const farmerOptions = users
    .filter((user) => user.role === 'farmer')
    .map(
      (user) =>
        `<option value="${esc(user.id)}" ${filters.farmer === user.id ? 'selected' : ''}>${esc(user.name)}</option>`,
    )
    .join('');
  const statuses = [...new Set(records.map((batch) => batch.status))].sort();
  return `${pageHeading('All Batches', 'Read-only view of ledger records. All records are immutable.')}
    <form data-form="ledger-filter" class="filter-bar card card-pad">
      <div class="field"><label>Type</label><select class="select" name="type"><option value="">All</option><option value="input" ${filters.type === 'input' ? 'selected' : ''}>Input</option><option value="produce" ${filters.type === 'produce' ? 'selected' : ''}>Produce</option></select></div>
      <div class="field"><label>Status</label><select class="select" name="status"><option value="">All statuses</option>${statuses.map((value) => `<option value="${esc(value)}" ${filters.status === value ? 'selected' : ''}>${esc(value.replaceAll('_', ' '))}</option>`).join('')}</select></div>
      <div class="field"><label>From</label><input class="input" type="date" name="from" value="${esc(filters.from)}"></div>
      <div class="field"><label>To</label><input class="input" type="date" name="to" value="${esc(filters.to)}"></div>
      <div class="field"><label>Farmer</label><select class="select" name="farmer"><option value="">All farmers</option>${farmerOptions}</select></div>
      <label class="filter-check"><input type="checkbox" name="mismatchOnly" ${filters.mismatchOnly ? 'checked' : ''}> Mismatch only</label>
      <div class="row-act"><button class="btn btn-primary" type="submit">Apply filters</button><button class="btn btn-soft" type="button" data-action="export-ledger">Export visible CSV</button></div>
    </form>${visible.length ? rowTable(['Batch', 'Crop / product', 'Farmer', 'Declared / assigned', 'Status', 'Created', 'Ledger'], rows) : empty('No batches match', 'Try changing or clearing the filters.')}`;
}
async function pageAdminDisputes() {
  return `${pageHeading('Disputes', 'Review and resolve disputes without changing ledger records.')}${renderRows(await api.disputes.list(), 'disputes')}`;
}
function adminChartCard(title, labels, values, hasData = labels.length > 0) {
  if (!labels.length || !hasData)
    return `<section class="card card-pad admin-chart"><h2>${esc(title)}</h2>${empty('No chart data', 'Chart data will appear when records are available.')}</section>`;
  const config = JSON.stringify({ labels, values });
  return `<section class="card card-pad admin-chart"><h2>${esc(title)}</h2><canvas data-admin-chart data-config="${esc(config)}" aria-label="${esc(title)}"></canvas></section>`;
}
async function pageAnalytics() {
  const data = await api.analytics.summary();
  const pct = (value) => `${Number(value).toFixed(1)}%`;
  const hours = (value) => `${Number(value).toFixed(1)} h`;
  return `${pageHeading('Analytics', 'Operational and governance indicators from recorded events.')}
    <div class="grid g-4">${stat('Mismatch records', data.mismatchCount)}${stat('Avg. delivery', data.averageDeliveryHours == null ? '—' : hours(data.averageDeliveryHours))}${stat('Avg. dispute resolution', data.averageDisputeResolutionHours == null ? '—' : hours(data.averageDisputeResolutionHours), 'amber')}${stat('Input receipt confirmation', data.inputReceiptRate == null ? '—' : pct(data.inputReceiptRate))}</div>
    <div class="grid g-2 analytics-grid">
      ${adminChartCard(
        'Mismatch rate per farmer',
        data.farmerMismatch.map((item) => item.label),
        data.farmerMismatch.map((item) => item.rate),
      )}
      ${adminChartCard(
        'Mismatch rate per factory',
        data.factoryMismatch.map((item) => item.label),
        data.factoryMismatch.map((item) => item.rate),
      )}
      ${adminChartCard(
        'Payments pending vs paid (INR)',
        data.payments.map((item) => item.status),
        data.payments.map((item) => item.amount),
        data.payments.some((item) => item.count > 0),
      )}
      <section class="card card-pad admin-chart"><h2>Average delivery time · pickup to delivery</h2><p class="chart-summary">${data.averageDeliveryHours == null ? 'No complete delivery journeys yet.' : `${hours(data.averageDeliveryHours)} across ${data.deliverySampleSize} completed journeys.`}</p></section>
      <section class="card card-pad admin-chart"><h2>Average dispute resolution time</h2><p class="chart-summary">${data.averageDisputeResolutionHours == null ? 'No resolved disputes yet.' : `${hours(data.averageDisputeResolutionHours)} across ${data.resolvedDisputeCount} resolved disputes.`}</p></section>
      <section class="card card-pad admin-chart"><h2>Input receipt confirmation rate</h2><p class="chart-summary">${data.inputReceiptRate == null ? 'No assigned input batches yet.' : `${pct(data.inputReceiptRate)} · confirmed ${data.inputReceiptCount ? Math.round((data.inputReceiptCount * data.inputReceiptRate) / 100) : 0} of ${data.inputReceiptCount} assigned shipments.`}</p></section>
    </div>`;
}
async function pageActivity() {
  const events = await api.activity.list();
  const rows = events.map((event) => {
    const tx = typeof event.tx === 'string' ? event.tx : event.tx?.hash;
    return `<tr><td>${esc(fmtTime(event.at))}</td><td>${esc(event.label)}</td><td class="mono">${esc(event.batch)}</td><td>${renderSigner(event)}${event.signerWallet ? ` · <a href="${esc(addrUrl(event.signerWallet))}" target="_blank" rel="noopener noreferrer">wallet</a>` : ''}</td>
      <td>${tx ? `<a class="mono" href="${esc(txUrl(tx))}" target="_blank" rel="noopener noreferrer">${esc(shortHash(tx))}</a>` : '—'}</td></tr>`;
  });
  return `${pageHeading('Activity', 'Chronological audit feed with signer and transaction attribution.')}${rowTable(['Timestamp', 'Event', 'Batch', 'Signer', 'Transaction'], rows)}`;
}

const pageFunctions = {
  common: {},
  farmer: {
    'farmer-dash': pageFarmerDash,
    'input-shipments': pageInputShipments,
    'produce-batches': pageProduceBatches,
    'create-produce': pageCreateProduce,
    'farmer-payments': pageFarmerPayments,
    'farmer-disputes': pageFarmerDisputes,
    market: pageMarket,
  },
  distributor: {
    'dist-dash': pageDistDash,
    'create-input': pageCreateInput,
    assignments: pageAssignments,
    'dispatch-history': pageDispatchHistory,
  },
  transporter: { 'trans-dash': pageTransDash, 'scan-checkpoint': pageScanCheckpoint, routes: pageRoutes },
  factory: {
    'factory-dash': pageFactoryDash,
    'receive-grade': pageReceiveGrade,
    'factory-payments': pageFactoryPayments,
    'supplier-history': pageSupplierHistory,
  },
  admin: {
    'admin-dash': pageAdminDash,
    'admin-users': pageAdminUsers,
    approvals: pageApprovals,
    'all-batches': pageAllBatches,
    'admin-disputes': pageAdminDisputes,
    analytics: pageAnalytics,
    activity: pageActivity,
  },
};

export { PAGE_TITLE, renderVerify, shortHash };
