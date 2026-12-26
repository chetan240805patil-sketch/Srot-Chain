import { api, ApiError } from './services/api.js';
import { setDemoSession, setTheme, state } from './state.js';
import {
  afterRender,
  navigate,
  openBatchJourney,
  renderBatchProgress,
  renderApp,
  renderPage,
  renderPublicVerifyResult,
  renderVerifyLookupState,
  resetVerifySeo,
  verifyBack,
  showToast,
} from './router.js';
import { esc, fmtTime, shortHash } from './utils/format.js';
import { validateForm, showFieldErrors } from './utils/validate.js';
import { decodeBatch, startQrScanner } from './components/qrScanner.js';
import { evidenceViewer } from './components/evidence.js';
import { destroyLive, startLiveSharing, stopLiveSharing } from './components/liveLocation.js';
import { getDevicePosition } from './utils/location.js';
import { txUrl } from './config/chain.js';
import { setLang, t } from './i18n/index.js';
import { queueCheckpoint } from './utils/checkpointQueue.js';

const notifyError = (error) =>
  showToast(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
const formValues = (form) => Object.fromEntries(new FormData(form).entries());
async function copyText(value) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('Could not copy the verification link.');
}

export const ACTIONS = {
  'set-language': (_event, { lang }) => {
    if (!lang) return;
    setLang(lang);
    void renderApp();
  },
  nav: (_event, { page }) => {
    if (page) navigate(page);
  },
  'toggle-sidebar': () => {
    state.sideOpen = !state.sideOpen;
    void renderApp();
  },
  'close-sidebar': () => {
    state.sideOpen = false;
    void renderApp();
  },
  'theme-toggle': () => {
    setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
    void renderApp();
  },
  copy: async (_event, { val }) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      showToast(t('toast.copied'), 'green');
    } catch (error) {
      notifyError(error);
    }
  },
  'copy-verify-link': async () => {
    const url = `${location.origin}/#/verify/${encodeURIComponent(state.verifyBatchId)}`;
    await copyText(url);
    showToast(t('toast.verifyCopied'), 'green');
  },
  'share-verify': async () => {
    const url = `${location.origin}/#/verify/${encodeURIComponent(state.verifyBatchId)}`;
    const item = state.verifyResult?.batch?.product || state.verifyResult?.batch?.crop || 'batch';
    try {
      if (!navigator.share) throw new Error('Share is unavailable in this browser.');
      await navigator.share({
        title: `Srot Chain · ${item}`,
        text: `Verify this Srot Chain shipment: ${state.verifyBatchId}`,
        url,
      });
    } catch (error) {
      if (error?.name === 'AbortError') return;
      await copyText(url);
      showToast('Sharing is unavailable. Public verification link copied instead.', 'green');
    }
  },
  'print-verify': () => window.print(),
  'sample-verify': (_event, { id }) => {
    const form = document.querySelector('form[data-form="verify"]');
    if (!form) return;
    form.elements.batchId.value = id;
    form.requestSubmit();
  },
  'open-verify': () => {
    navigate('verify');
  },
  'verify-back': () => {
    verifyBack();
  },
  'auth-register': () => {
    state.page = 'register';
    state.authNotice = null;
    state.registerStep = 1;
    state.registerDraft = {};
    void renderApp();
  },
  'auth-login': () => {
    state.page = 'login';
    state.authNotice = null;
    state.registerStep = 1;
    state.registerDraft = {};
    state.registrationMessage = null;
    void renderApp();
  },
  'profile-toggle': () => {
    state.profileOpen = !state.profileOpen;
    void renderApp();
  },
  'toggle-notifications': async () => {
    state.notificationsOpen = !state.notificationsOpen;
    if (state.notificationsOpen) {
      try {
        state.notifications = await api.notifications.list();
      } catch (error) {
        notifyError(error);
      }
    }
    await renderApp();
  },
  'mark-all-notifications': async () => {
    try {
      await api.notifications.markAllRead();
      state.notifications = await api.notifications.list();
      await renderApp();
    } catch (error) {
      notifyError(error);
    }
  },
  'open-notification': async (_event, { id, target }) => {
    try {
      await api.notifications.markRead(id);
      state.notificationsOpen = false;
      state.notifications = await api.notifications.list();
      await renderApp();
      if (target.dataset.batch)
        await openBatchJourney(
          target.dataset.batch.startsWith('IB-') ? 'input' : 'produce',
          target.dataset.batch,
        );
    } catch (error) {
      notifyError(error);
    }
  },
  'register-role': (_event, { target }) => {
    const draft = { ...state.registerDraft };
    if (draft.role !== target.dataset.role) {
      for (const key of [
        'land_size',
        'crop_types',
        'land_record_id',
        'bank_account_holder',
        'bank_account_no',
        'bank_ifsc',
        'company_name',
        'license_number',
        'certified_products',
        'certified_products_text',
        'vehicle_number',
        'vehicle_type',
        'driver_name',
        'factory_name',
        'capacity',
        'documents',
      ])
        delete draft[key];
    }
    state.registerDraft = { ...draft, role: target.dataset.role };
    void renderApp();
  },
  'register-next': (_event, { target }) => {
    const form = target.closest('form[data-form="register"]');
    if (form && !captureRegisterStep(form)) return;
    state.registerStep = Math.min(3, (state.registerStep || 1) + 1);
    void renderApp();
  },
  'register-back': (_event, { target }) => {
    const form = target.closest('form[data-form="register"]');
    if (form) captureRegisterStep(form, false);
    state.registerStep = Math.max(1, (state.registerStep || 1) - 1);
    void renderApp();
  },
  'view-approval': (_event, { id }) => {
    state.selectedApproval = id;
    void renderPage();
  },
  'start-reject-user': (_event, { id }) => {
    state.selectedApproval = id;
    state.selectedRejectUser = id;
    void renderPage();
  },
  'review-approval-user': (_event, { id }) => {
    state.selectedApproval = id;
    state.selectedRejectUser = null;
    navigate('approvals');
  },
  'reject-pending-user': (_event, { id }) => {
    state.selectedApproval = id;
    state.selectedRejectUser = id;
    navigate('approvals');
  },
  'cancel-reject-user': () => {
    state.selectedRejectUser = null;
    void renderPage();
  },
  'close-approval': () => {
    state.selectedApproval = null;
    state.selectedRejectUser = null;
    void renderPage();
  },
  'suspend-user': async (_event, { id }) => {
    try {
      await api.users.suspend(id);
      showToast('Account suspended.', 'green');
      await renderPage();
    } catch (error) {
      notifyError(error);
    }
  },
  'activate-user': async (_event, { id }) => {
    try {
      await api.users.activate(id);
      showToast('Account activated.', 'green');
      await renderPage();
    } catch (error) {
      notifyError(error);
    }
  },
  'retry-chain-writes': async () => {
    try {
      const result = await api.chain.retryFailedWrites();
      showToast(
        `${result.retried} failed write${result.retried === 1 ? '' : 's'} queued for retry.`,
        'green',
      );
      await renderPage();
    } catch (error) {
      notifyError(error);
    }
  },
  'export-ledger': () => {
    const table = document.querySelector('#content table');
    if (!table) return showToast('There are no visible ledger rows to export.', 'amber');
    const lines = [...table.rows].map((row) =>
      [...row.cells]
        .slice(0, -1)
        .map((cell) => {
          let value = cell.innerText.replace(/\s+/g, ' ').trim();
          if (/^[=+\-@]/.test(value)) value = `'${value}`;
          return `"${value.replaceAll('"', '""')}"`;
        })
        .join(','),
    );
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'srot-chain-visible-batches.csv';
    link.click();
    URL.revokeObjectURL(url);
    showToast('Visible ledger rows exported as CSV.', 'green');
  },
  'back-to-app': () => {
    state.page = state.role
      ? { distributor: 'dist-dash', transporter: 'trans-dash' }[state.role] || `${state.role}-dash`
      : 'login';
    void renderApp();
  },
  'switch-role': async () => {
    try {
      stopLiveSharing();
      await api.auth.logout();
      await renderApp();
    } catch (error) {
      notifyError(error);
    }
  },
  logout: async () => {
    try {
      stopLiveSharing();
      state.notificationsOpen = false;
      await api.auth.logout();
      state.profileOpen = false;
      state.page = 'login';
      await renderApp();
      showToast('You have signed out.', 'green');
    } catch (error) {
      notifyError(error);
    }
  },
  'retry-page': () => {
    void renderPage();
  },
  'open-assign-input': (_event, { id }) => {
    state.assignmentBatchId = id;
    void renderPage();
  },
  'close-assign-input': () => {
    state.assignmentBatchId = null;
    void renderPage();
  },
  'confirm-input': (_event, { id }) => {
    state.selectedInputReceipt = id;
    void renderPage();
  },
  'close-input-receipt': () => {
    state.selectedInputReceipt = null;
    void renderPage();
  },
  'qr-manual': (_event, { target }) => {
    const scanner = target.closest('[data-qr-scanner]');
    if (scanner) decodeBatch(scanner, scanner.querySelector('[name="qrBatchId"]')?.value);
  },
  'start-qr': (_event, { target }) => {
    const scanner = target.closest('[data-qr-scanner]');
    if (scanner) startQrScanner(scanner);
  },
  'close-created-batch': () => {
    state.createdBatch = null;
    const root = document.querySelector('#modal-root');
    if (root) root.innerHTML = '';
  },
  'download-batch-qr': async (_event, { id }) => {
    const canvas = document.querySelector('#modal-root [data-qr-canvas]');
    if (!canvas) return showToast('The batch QR code is not ready yet.');
    canvas.toBlob((blob) => {
      if (!blob) return showToast('Could not prepare the QR PNG download.');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${id}-srot-chain-qr.png`;
      link.click();
      URL.revokeObjectURL(url);
    }, 'image/png');
  },
  'print-batch-label': () => window.print(),
  'view-journey': async (_event, { id, target }) => {
    await openBatchJourney(target.dataset.batchType, id);
  },
  'close-batch-modal': () => {
    destroyLive();
    const root = document.querySelector('#modal-root');
    if (root) root.innerHTML = '';
  },
  'capture-checkpoint-location': async (_event, { target }) => {
    const form = target.closest('form[data-form="scan-checkpoint"]');
    if (!form) return;
    const status = form.querySelector('[data-location-status]');
    const warning = form.querySelector('[data-location-warning]');
    try {
      const fix = await getDevicePosition();
      form.elements.gpsLat.value = fix.lat;
      form.elements.gpsLng.value = fix.lng;
      form.elements.gpsAccuracy.value = fix.accuracy;
      form.elements.gpsSource.value = 'device';
      form.querySelector('[data-manual-location]').hidden = true;
      warning.hidden = true;
      status.textContent = `Device location captured · accuracy ±${Math.round(fix.accuracy)} metres.`;
      state.checkpointGpsFix = fix;
    } catch (error) {
      state.checkpointGpsFix = null;
      form.elements.gpsSource.value = 'manual';
      form.querySelector('[data-manual-location]').hidden = false;
      warning.hidden = false;
      status.textContent =
        error instanceof Error ? error.message : 'Device location unavailable. Enter coordinates manually.';
      showToast(status.textContent, 'amber');
    }
  },
  'toggle-live-location': async (_event, { id, target }) => {
    const batchType = target.dataset.batchType;
    if (state.liveBatchId === id) {
      stopLiveSharing();
      showToast('Live location sharing stopped.', 'green');
    } else {
      try {
        await startLiveSharing(id, batchType, (error) => {
          showToast(error instanceof Error ? error.message : 'Live location sharing stopped.');
          document.querySelectorAll('[data-action="toggle-live-location"]').forEach((button) => {
            if (button.dataset.id === id) button.textContent = 'Share live location';
          });
        });
        if (state.liveBatchId === id)
          showToast('Live location sharing started. Pings are sent every 30 seconds.', 'green');
      } catch (error) {
        stopLiveSharing();
        showToast(error instanceof Error ? error.message : 'Could not start live location sharing.');
      }
    }
    document.querySelectorAll('[data-action="toggle-live-location"]').forEach((button) => {
      button.textContent =
        button.dataset.id === state.liveBatchId ? 'Stop live location' : 'Share live location';
    });
  },
  'view-evidence': (_event, { target }) => {
    destroyLive();
    const root = document.querySelector('#modal-root');
    if (root) root.innerHTML = evidenceViewer(target.dataset.url, target.dataset.hash, target.dataset.at);
  },
  'close-evidence': () => {
    destroyLive();
    const root = document.querySelector('#modal-root');
    if (root) root.innerHTML = '';
  },
  'scan-job': (_event, { id, target }) => {
    state.scanBatchKey = `${target.dataset.batchType}:${id}`;
    navigate('scan-checkpoint');
  },
  'focus-checkpoint-scanner': () => {
    if (state.page !== 'scan-checkpoint') {
      navigate('scan-checkpoint');
      return;
    }
    const scanButton = document.querySelector(
      '[data-qr-scanner][data-qr-purpose="checkpoint"] [data-action="start-qr"]',
    );
    scanButton?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    scanButton?.click();
  },
  'submit-checkpoint': () => document.querySelector('form[data-form="scan-checkpoint"]')?.requestSubmit(),
  'approve-user': async (_event, { id }) => {
    try {
      await api.users.approve(id);
      state.selectedApproval = null;
      showToast('Registration approved.', 'green');
      await renderApp();
    } catch (error) {
      notifyError(error);
    }
  },
  'mark-paid': async (_event, { id }) => {
    state.selectedPaymentId = id;
    await renderPage();
  },
  'close-payment-reference': () => {
    state.selectedPaymentId = null;
    void renderPage();
  },
  'review-dispute': async (_event, { id }) => {
    try {
      const review = await api.disputes.review(id);
      showDisputeReviewModal(review);
    } catch (error) {
      notifyError(error);
    }
  },
};

function showDisputeReviewModal({ dispute, batch, batchType, receipt, farmer, factory, checkpoints }) {
  const root = document.querySelector('#modal-root');
  if (!root) return;
  destroyLive();
  const txLink = (hash, label) =>
    hash
      ? `<a href="${esc(txUrl(hash))}" target="_blank" rel="noopener noreferrer" class="mono">${esc(label || shortHash(hash))}</a>`
      : '<span class="muted">No on-chain receipt record</span>';
  const wallet = (user) =>
    user?.wallet
      ? `<span class="mono">${esc(user.wallet)}</span>`
      : '<span class="muted">Wallet unavailable</span>';
  const farmerTx = batch.declaredTx?.hash || batch.assignedTx?.hash || batch.tx?.hash;
  const factoryTx = receipt?.tx?.hash || (typeof receipt?.tx === 'string' ? receipt.tx : '');
  const receiverLabel = batchType === 'input' ? 'Farmer received' : 'Factory received';
  const sides = `<div class="dispute-review-columns">
    <article><h3>Farmer declared (on-chain hash ${farmerTx ? esc(shortHash(farmerTx)) : '—'})</h3>
      <dl><div><dt>Declared</dt><dd>${esc(`${batch.declared ?? batch.assignedQty ?? batch.qty} ${batch.unit || 'kg'} · Grade ${batch.declaredGrade || batch.grade || '—'}`)}</dd></div>
      <div><dt>Transaction</dt><dd>${txLink(farmerTx)}</dd></div><div><dt>Timestamp</dt><dd>${esc(fmtTime(batch.declaredTx?.at || batch.assignedTx?.at || batch.tx?.at))}</dd></div>
      <div><dt>Signer wallet</dt><dd>${wallet(farmer)}</dd></div></dl></article>
    <article><h3>${receiverLabel} (on-chain hash ${factoryTx ? esc(shortHash(factoryTx)) : '—'})</h3>
      <dl><div><dt>Received</dt><dd>${receipt ? esc(`${receipt.qtyReceived} ${batch.unit || 'kg'} · Grade ${receipt.gradeReceived || '—'}`) : 'No receipt recorded'}</dd></div>
      <div><dt>Transaction</dt><dd>${txLink(factoryTx)}</dd></div><div><dt>Timestamp</dt><dd>${esc(receipt ? fmtTime(receipt.at) : '—')}</dd></div>
      <div><dt>Signer wallet</dt><dd>${receipt ? wallet(batchType === 'input' ? farmer : factory) : '<span class="muted">No receipt signer recorded</span>'}</dd></div></dl></article>
  </div>`;
  const recordPhotos = [
    receipt?.photo && { ...receipt.photo, label: 'Factory receipt' },
    dispute.photo && { ...dispute.photo, label: 'Dispute evidence' },
  ]
    .filter((photo) => photo?.url)
    .map(
      (
        photo,
      ) => `<button class="evidence-item" type="button" data-action="view-evidence" data-url="${esc(photo.url)}" data-hash="${esc(photo.hash || '')}" data-at="${esc(photo.at || '')}">
      <img src="${esc(photo.url)}" alt="${esc(photo.label)} photo"><span><b>${esc(photo.label)}</b><small>${esc(fmtTime(photo.at))}</small><small class="mono">Evidence hash: ${esc(photo.hash || 'Unavailable')}</small></span></button>`,
    )
    .join('');
  const recordGallery = recordPhotos
    ? `<section class="evidence-gallery"><h3>Receipt &amp; dispute photos</h3><div class="evidence-grid">${recordPhotos}</div></section>`
    : '';
  const lockBanner =
    '<div class="immutability-banner">Original records are immutable. Resolution is off-chain metadata.</div>';
  const outcomeLabel =
    {
      farmer: 'Upheld for farmer',
      factory: 'Upheld for factory',
      adjusted_payment: 'Adjusted payment',
      no_action: 'No action',
    }[dispute.outcome] ||
    dispute.outcome ||
    'No action';
  const resolution =
    dispute.status === 'resolved'
      ? `<section class="resolution-readonly"><b>Resolved · ${esc(outcomeLabel)}</b><p>${esc(dispute.resolution)}</p>${dispute.adjustedAmount ? `<p>Adjusted payment amount: ${esc(dispute.adjustedAmount)}</p><p>Factory must create a new payment entry; existing entries remain unchanged.</p>` : ''}<small>${esc(fmtTime(dispute.resolvedAt))}</small></section>`
      : `<form data-form="resolve-dispute" class="resolution-form"><input type="hidden" name="id" value="${esc(dispute.id)}">
      <div class="field"><label for="dispute-outcome">Outcome</label><select class="select" id="dispute-outcome" name="outcome" required>
        <option value="">Choose outcome</option><option value="farmer">Upheld for farmer</option><option value="factory">Upheld for factory</option><option value="adjusted_payment">Adjusted payment</option><option value="no_action">No action</option></select></div>
      <div class="field"><label for="dispute-resolution-notes">Resolution notes</label><textarea class="input" id="dispute-resolution-notes" name="notes" minlength="20" required rows="4"></textarea><small>At least 20 characters. Notes are off-chain metadata only.</small></div>
      <div class="field"><label for="dispute-adjusted-amount">Adjusted amount (optional)</label><input class="input" id="dispute-adjusted-amount" name="adjustedAmount" type="number" min="0.01" step="any"></div>
      <button class="btn btn-primary" type="submit">Save resolution</button></form>`;
  root.innerHTML = `<div class="batch-modal-backdrop" data-action="close-batch-modal"><section class="batch-modal dispute-review-modal" role="dialog" aria-modal="true" aria-labelledby="dispute-review-title">
    <button class="icon-btn batch-modal-close" data-action="close-batch-modal" aria-label="Close dispute review">×</button>
    <div class="eyebrow">${esc(dispute.category || 'other')} dispute · ${esc(dispute.status)}</div><h2 id="dispute-review-title">${esc(dispute.id)} · ${esc(batch.id)}</h2>
    <p>${esc(dispute.reason)}</p>${lockBanner}${sides}${recordGallery}${renderBatchProgress(batchType || 'produce', batch, checkpoints)}${resolution}
    <button class="btn btn-ghost" type="button" data-action="close-batch-modal">Close</button></section></div>`;
  afterRender(root);
}

export const FORMS = {
  async login(_event, form) {
    const values = formValues(form);
    state.authNotice = null;
    state.loginError = null;
    const result = await api.auth.login(values.email, values.password);
    const status = result?.status || result?.state;
    if (status === 'pending' || status === 'pending_approval') {
      state.authNotice = {
        type: 'pending',
        message: result.message || 'Pending approval. Your registration is awaiting admin review.',
      };
      await renderApp();
      return;
    }
    if (status === 'rejected') {
      state.authNotice = {
        type: 'rejected',
        message: result.message || 'Account rejected. Contact the administrator for more information.',
      };
      await renderApp();
      return;
    }
    setDemoSession(Boolean(state.demoLoginRole));
    window.dispatchEvent(new Event('srot:authenticated'));
    showToast(`Signed in as ${state.user.name}.`, 'green');
    await renderApp();
  },
  async 'admin-user-filter'(_event, form) {
    const values = formValues(form);
    state.adminUserFilters = { role: values.role || '', search: String(values.search || '') };
    await renderPage();
  },
  async 'ledger-filter'(_event, form) {
    const values = formValues(form);
    state.ledgerFilters = {
      type: values.type || '',
      status: values.status || '',
      from: values.from || '',
      to: values.to || '',
      farmer: values.farmer || '',
      mismatchOnly: form.elements.mismatchOnly.checked,
    };
    await renderPage();
  },
  async 'reject-user'(_event, form) {
    const values = formValues(form);
    await api.users.reject(values.id, String(values.reason || '').trim());
    state.selectedRejectUser = null;
    state.selectedApproval = null;
    showToast('Registration rejected with reason recorded.', 'green');
    await renderApp();
  },
  async register(_event, form) {
    if (!captureRegisterStep(form)) return;
    const payload = { ...state.registerDraft };
    delete payload.certified_products_text;
    if (payload.role === 'distributor') {
      payload.certified_products = String(state.registerDraft.certified_products_text || '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean);
    }
    const result = await api.auth.register(payload);
    state.registerDraft = {};
    state.registerStep = 1;
    state.authNotice = null;
    state.page = 'registration-received';
    state.registrationMessage = result?.message || 'Registration received — waiting for admin approval.';
    await renderApp();
  },
  async verify(_event, form) {
    const values = formValues(form);
    const batchId = String(values.batchId || '')
      .trim()
      .toUpperCase();
    state.verifyBatchId = batchId;
    state.verifyRouteError = false;
    const output = document.querySelector('#verify-result');
    if (!output) return;
    if (!/^(PB|IB)-[A-Z0-9]+(?:-[A-Z0-9]+)*$/i.test(batchId)) {
      output.innerHTML = renderVerifyLookupState('format', batchId);
      state.verifyResult = null;
      resetVerifySeo();
      return;
    }
    state.verifyResult = null;
    resetVerifySeo();
    output.innerHTML = renderVerifyLookupState('loading');
    afterRender(output);
    try {
      const result = await api.verify.lookup(batchId);
      state.verifyResult = result;
      state.verifyBatchId = result.batch.id;
      history.replaceState(
        null,
        '',
        `${location.pathname}${location.search}#/verify/${encodeURIComponent(result.batch.id)}`,
      );
      output.innerHTML = renderPublicVerifyResult(result);
      afterRender(output);
    } catch (error) {
      output.innerHTML = renderVerifyLookupState(
        error instanceof ApiError && error.status === 404 ? 'not-found' : 'error',
        batchId,
        error instanceof Error ? error.message : 'Could not load this public record.',
      );
      afterRender(output);
    }
  },
  async 'create-input'(_event, form) {
    const values = formValues(form);
    const farmers = values.farmer ? await api.users.list() : [];
    const batch = await api.inputBatches.create(formValues(form));
    state.createdBatch = {
      batch,
      batchType: 'input',
      farmName: farmers.find((user) => user.id === batch.farmer)?.name || 'Farm assignment pending',
    };
    showToast('Input batch created.', 'green');
    await renderApp();
  },
  async 'assign-input'(event, form) {
    event.preventDefault();
    const values = formValues(form);
    const batch = await api.inputBatches.assign(values.id, {
      farmerId: values.farmerId,
      transporterId: values.transporterId,
      qtyAssigned: Number(values.qtyAssigned),
    });
    state.assignmentBatchId = null;
    showToast(`Dispatched ${batch.id} · ${esc(batch.tx.hash.slice(0, 10))}…`, 'green');
    await renderApp();
  },
  async 'confirm-input'(_event, form) {
    const values = formValues(form);
    const result = await api.inputBatches.confirmReceipt(values.id, {
      qtyReceived: Number(values.qtyReceived),
      note: String(values.note || '').trim(),
    });
    state.selectedInputReceipt = null;
    showToast(
      result.mismatch ? t('toast.disputeOpened') : t('toast.inputReceiptConfirmed'),
      result.mismatch ? 'red' : 'green',
    );
    await renderApp();
  },
  async 'create-produce'(_event, form) {
    const batch = await api.produceBatches.create(formValues(form));
    state.createdBatch = { batch, batchType: 'produce', farmName: state.user.name };
    showToast(t('toast.produceCreated'), 'green');
    await renderApp();
  },
  async 'scan-checkpoint'(_event, form) {
    const values = formValues(form);
    const lat = Number(values.gpsLat);
    const lng = Number(values.gpsLng);
    if (
      values.gpsLat === '' ||
      values.gpsLng === '' ||
      !['device', 'manual'].includes(values.gpsSource) ||
      !Number.isFinite(lat) ||
      lat < -90 ||
      lat > 90 ||
      !Number.isFinite(lng) ||
      lng < -180 ||
      lng > 180
    ) {
      throw new Error('Capture device location or enter valid latitude and longitude.');
    }
    const photo = state.checkpointEvidence;
    if (values.type === 'delivery' && !photo)
      throw new Error('Add a photo before logging a delivery checkpoint.');
    const payload = {
      batchId: values.batchId,
      batchType: values.batchType,
      type: values.type,
      gps: {
        lat,
        lng,
        accuracy: values.gpsSource === 'device' ? Number(values.gpsAccuracy) : null,
        source: values.gpsSource || 'manual',
      },
      photo: photo ? { ...photo, at: new Date().toISOString() } : null,
    };
    if (!navigator.onLine) {
      await queueCheckpoint(payload, state.user.id);
      window.dispatchEvent(new Event('srot:offline-queue-change'));
      showToast(t('offline.queuedOne'), 'amber');
    } else {
      try {
        await api.checkpoints.scan(payload);
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 0) throw error;
        await queueCheckpoint(payload, state.user.id);
        window.dispatchEvent(new Event('srot:offline-queue-change'));
        showToast(t('offline.queuedOne'), 'amber');
      }
    }
    if (values.type === 'delivery' && state.liveBatchId === values.batchId) stopLiveSharing();
    if (photo?.url) URL.revokeObjectURL(photo.url);
    state.checkpointEvidence = null;
    state.checkpointGpsFix = null;
    state.scanBatchKey = `${values.batchType}:${values.batchId}`;
    showToast(t('toast.checkpointRecorded'), 'green');
    await renderApp();
  },
  async 'receive-produce'(_event, form) {
    const values = formValues(form);
    values.photo = form.elements.receiptPhoto.files?.length ? state.receiptEvidence : null;
    delete values.receiptPhoto;
    const result = await api.produceBatches.receive(values.id, values);
    state.receiptEvidence = null;
    showToast(
      result.mismatch ? t('toast.disputeOpened') : t('toast.paymentPending'),
      result.mismatch ? 'red' : 'green',
    );
    await renderApp();
  },
  async 'raise-dispute'(_event, form) {
    const values = formValues(form);
    values.photo = form.elements.disputePhoto.files?.length ? state.disputeEvidence : null;
    delete values.disputePhoto;
    await api.disputes.raise(values);
    state.disputeEvidence = null;
    showToast(t('toast.disputeSubmitted'), 'green');
    await renderApp();
  },
  async 'update-payment'(_event, form) {
    const values = formValues(form);
    await api.payments.updatePending(values.id, values);
    showToast('Pending payment updated.', 'green');
    await renderPage();
  },
  async 'create-payment'(_event, form) {
    const payment = await api.payments.create(formValues(form));
    showToast(`New pending payment ${payment.id} created.`, 'green');
    await renderPage();
  },
  async 'mark-paid'(_event, form) {
    const values = formValues(form);
    const payment = await api.payments.markPaid(values.id, values);
    state.selectedPaymentId = null;
    state.notifications = await api.notifications.list();
    showToast(`Payment marked paid. Reference: ${payment.reference}`, 'green');
    await renderApp();
  },
  async 'resolve-dispute'(_event, form) {
    const values = formValues(form);
    const dispute = await api.disputes.resolve(values.id, {
      outcome: values.outcome,
      notes: values.notes,
      adjustedAmount: values.adjustedAmount,
    });
    const review = await api.disputes.review(values.id);
    showDisputeReviewModal(review);
    state.notifications = await api.notifications.list();
    showToast(
      dispute.outcome === 'adjusted_payment'
        ? 'Resolution saved off-chain. Create a new payment entry; the original remains unchanged.'
        : 'Dispute resolution saved off-chain.',
      'green',
    );
  },
};

export function showApiError(error) {
  notifyError(error);
}

function captureRegisterStep(form, validate = true) {
  const step = state.registerStep || 1;
  if (validate) {
    const errors = validateForm(form);
    const data = new FormData(form);
    if (step === 2) {
      const password = String(data.get('password') || '');
      if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
        errors.password = 'Use at least 8 characters with a letter and a number.';
      }
    }
    if (step === 3) {
      if (state.registerDraft.role === 'farmer' && !data.getAll('crop_types').length) {
        errors.crop_types = t('validation.cropTypes');
      }
      if (
        state.registerDraft.role === 'transporter' &&
        !/^MH-\d{2}-[A-Z]{2}-\d{4}$/i.test(String(data.get('vehicle_number') || ''))
      ) {
        errors.vehicle_number = t('validation.vehicleNumber');
      }
      if (
        state.registerDraft.role === 'farmer' &&
        !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(String(data.get('bank_ifsc') || ''))
      ) {
        errors.bank_ifsc = t('validation.ifsc');
      }
    }
    showFieldErrors(form, errors);
    if (errors.crop_types) {
      form.querySelector('.crop-options .field-error')?.remove();
      const error = document.createElement('small');
      error.className = 'field-error';
      error.textContent = errors.crop_types;
      form.querySelector('.crop-options')?.append(error);
    }
    if (Object.keys(errors).length) return false;
  }

  const data = new FormData(form);
  const nextDraft = { ...state.registerDraft };
  if (step === 3 && state.registerDraft.role === 'farmer') nextDraft.crop_types = data.getAll('crop_types');
  for (const [key, value] of data.entries()) {
    if (typeof File !== 'undefined' && value instanceof File) continue;
    if (key === 'crop_types') nextDraft.crop_types = data.getAll('crop_types');
    else nextDraft[key] = value;
  }
  const files = data
    .getAll('documents')
    .filter((file) => typeof File !== 'undefined' && file instanceof File && file.name);
  if (files.length) nextDraft.documents = files;
  state.registerDraft = nextDraft;
  return true;
}
