import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/pages.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/noto-sans-devanagari/500.css';
import '@fontsource/noto-sans-devanagari/600.css';
import '@fontsource/noto-sans-devanagari/700.css';
import { setTheme, state } from './state.js';
import { CHAIN } from './config/chain.js';
import { api, ApiError, setUnauthorizedHandler } from './services/api.js';
import { navigate, renderApp, renderPage, afterRender, expectedCheckpoint, showToast, NAV, isKnownRoute } from './router.js';
import { ACTIONS, FORMS, showApiError } from './actions.js';
import { showFieldErrors, validateForm } from './utils/validate.js';
import { compressAndHashImage } from './utils/location.js';
import { liveLocationPanel, mountLiveLocationMaps } from './components/liveLocation.js';
import { evaluateReceipt, isGradeDowngrade } from './utils/rules.js';
import { getLocale, t } from './i18n/index.js';
import {
  listQueuedCheckpoints,
  removeQueuedCheckpoint,
  updateQueuedCheckpoint,
  withQueuedProgress,
} from './utils/checkpointQueue.js';

let pendingVerifyScanner = null;

function readVerifyRoute() {
  const match = window.location.hash.match(/^#\/verify(?:\/([^/?#]*))?\/?$/i);
  if (!match) return null;
  if (match[1] === undefined) return { id: '', invalid: false };
  try {
    return { id: decodeURIComponent(match[1]), invalid: false };
  } catch {
    return { id: match[1], invalid: true };
  }
}

window.state = state;
window.__router = { navigate };
setUnauthorizedHandler(renderApp);

let searchDebounce;

function refreshConnectionBanner(count = 0, error = '') {
  const banner = document.querySelector('#connection-banner');
  if (!banner) return;
  const offline = !navigator.onLine;
  banner.hidden = !offline && count === 0;
  banner.classList.toggle('has-error', Boolean(error));
  if (error) {
    banner.textContent = t('offline.syncError', { count, error });
  } else if (offline && count) {
    banner.textContent = t('offline.queued', { count });
  } else if (offline) {
    banner.textContent = t('offline.offline');
  } else if (count) {
    banner.textContent = t('offline.waiting', { count });
  }
}

async function syncQueuedCheckpoints() {
  if (!navigator.onLine || !state.user) return;
  const allQueued = await listQueuedCheckpoints();
  let queued = allQueued.filter((item) => item.ownerId === state.user.id);
  refreshConnectionBanner(allQueued.length);
  for (const item of queued) {
    const payload = { ...item.payload };
    if (payload.photo?.blob) payload.photo.url = URL.createObjectURL(payload.photo.blob);
    try {
      await api.checkpoints.scan(payload);
      await removeQueuedCheckpoint(item.id);
      if (payload.photo?.url) URL.revokeObjectURL(payload.photo.url);
      queued = queued.filter((entry) => entry.id !== item.id);
      const remaining = await listQueuedCheckpoints();
      refreshConnectionBanner(remaining.length);
      showToast(t('offline.synced', { batch: payload.batchId }), 'green');
    } catch (error) {
      if (payload.photo?.url) URL.revokeObjectURL(payload.photo.url);
      await updateQueuedCheckpoint(item.id, error);
      const remaining = await listQueuedCheckpoints();
      refreshConnectionBanner(remaining.length, error instanceof Error ? error.message : String(error));
      break;
    }
  }
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/service-worker.js').catch((error) => {
      console.error('Could not register the Srot Chain service worker.', error);
    });
  }
}

window.addEventListener('offline', () => {
  void listQueuedCheckpoints()
    .then((items) => refreshConnectionBanner(items.length))
    .catch(showApiError);
});
window.addEventListener('online', () => {
  void syncQueuedCheckpoints().catch(showApiError);
});
window.addEventListener('srot:offline-queue-change', () => {
  void listQueuedCheckpoints()
    .then((items) => refreshConnectionBanner(items.length))
    .catch(showApiError);
});
window.addEventListener('srot:authenticated', () => {
  void syncQueuedCheckpoints().catch(showApiError);
});

function handleGlobalClick(event) {
  const actionEl = event.target.closest('[data-action]');
  if (!actionEl) return;
  if (actionEl.matches('a')) event.preventDefault();
  const { action, page, id, href, val, lang } = actionEl.dataset;
  if (action && ACTIONS[action]) {
    Promise.resolve()
      .then(() => ACTIONS[action](event, { target: actionEl, page, id, href, val, lang }))
      .catch(showApiError);
  }
  if (event.target.matches('[name="gpsLat"], [name="gpsLng"]')) {
    const form = event.target.closest('form[data-form="scan-checkpoint"]');
    if (form) {
      state.checkpointGpsFix = null;
      form.elements.gpsSource.value = 'manual';
      form.elements.gpsAccuracy.value = '';
      form.querySelector('[data-manual-location]').hidden = false;
      form.querySelector('[data-location-warning]').hidden = false;
      form.querySelector('[data-location-status]').textContent = t('transporter.scan.manualLocation');
    }
  }
}

async function handleGlobalSubmit(event) {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  const formName = form.dataset.form;
  if (!FORMS[formName]) return;
  event.preventDefault();
  if (form.dataset.submitting === 'true' || state.requestInFlight) return;

  const errors = validateForm(form);
  if (
    formName === 'scan-checkpoint' &&
    form.elements.type.value === 'delivery' &&
    !state.checkpointEvidence
  ) {
    errors.photoFile = t('validation.required');
  }
  if (formName === 'receive-produce') {
    updateReceiptPreview(form);
    if (form.dataset.receiptMismatch === 'true' && !state.receiptEvidence) {
      errors.receiptPhoto = t('validation.required');
    }
  }
  showFieldErrors(form, errors);
  if (Object.keys(errors).length) {
    if (formName === 'login' && state.demoLoginRole) {
      state.demoLoginRole = null;
      showToast('Demo account unavailable. Start the backend and run the seed script.');
      await renderApp();
    }
    return;
  }

  const submit = form.querySelector('[type="submit"]');
  const original = submit?.innerHTML;
  form.dataset.submitting = 'true';
  state.requestInFlight = true;
  if (submit) {
    submit.disabled = true;
    submit.innerHTML = formName === 'login'
      ? `<span class="spinner" aria-hidden="true"></span><span>Signing in...</span>`
      : `<span class="spinner" aria-hidden="true"></span>${t('transporter.scan.statusWorking')}`;
  }
  try {
    await FORMS[formName](event, form);
    if (formName === 'verify' && pendingVerifyScanner) {
      const status = pendingVerifyScanner.querySelector('[data-qr-status]');
      if (status) {
        status.textContent = t('qr.verified', { id: state.verifyBatchId });
        status.classList.remove('error-text');
      }
      pendingVerifyScanner.dataset.processing = 'false';
    }
  } catch (error) {
    if (formName === 'verify' && pendingVerifyScanner) {
      const status = pendingVerifyScanner.querySelector('[data-qr-status]');
      if (status) {
        status.textContent = error instanceof ApiError ? error.message : t('qr.verifyFailed');
        status.classList.add('error-text');
      }
      pendingVerifyScanner.dataset.processing = 'false';
    }
    const details = error instanceof ApiError ? error.details : null;
    const fieldErrors = details?.errors || (details && typeof details === 'object' ? details : {});
    if (Object.keys(fieldErrors).length) showFieldErrors(form, fieldErrors);
    const authState = details?.state || details?.status;
    if (formName === 'login' && state.demoLoginRole) {
      const demoUnavailable =
        error instanceof ApiError && [0, 401, 404].includes(error.status);
      showToast(
        demoUnavailable
          ? 'Demo account unavailable. Start the backend and run the seed script.'
          : error instanceof Error
            ? error.message
            : 'Unable to sign in. Please try again.',
      );
    } else if (
      formName === 'login' &&
      error instanceof ApiError &&
      error.status === 403 &&
      ['pending', 'pending_approval', 'rejected'].includes(authState)
    ) {
      state.authNotice = {
        type: authState === 'rejected' ? 'rejected' : 'pending',
        message: error.message,
      };
      await renderApp();
    } else if (formName === 'login') {
      state.loginError = error instanceof ApiError ? error.message : 'Unable to sign in. Please try again.';
      await renderApp();
    } else {
      showApiError(error);
    }
  } finally {
    pendingVerifyScanner = null;
    state.requestInFlight = false;
    const refreshDemoLogin = formName === 'login' && state.demoLoginRole && state.page === 'login';
    if (formName === 'login') state.demoLoginRole = null;
    if (form.isConnected) {
      delete form.dataset.submitting;
      if (submit?.isConnected) {
        submit.disabled = false;
        submit.innerHTML = original;
      }
    }
    if (refreshDemoLogin) await renderApp();
  }
}

function handleGlobalInput(event) {
  if (event.target.matches('[name="password"]') && event.target.closest('[data-form="register"]')) {
    updatePasswordStrength(event.target);
  }
  if (event.target.matches('[name="certified_products_text"]')) {
    const tags = event.target.closest('.field')?.querySelector('[data-certified-tags]');
    if (tags) {
      tags.innerHTML = event.target.value
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean)
        .map(
          (tag) =>
            `<span class="tag created">${tag.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])}</span>`,
        )
        .join('');
    }
  }
  const receiptForm = event.target.closest('form[data-form="receive-produce"]');
  if (receiptForm && ['qtyReceived', 'gradeReceived'].includes(event.target.name))
    updateReceiptPreview(receiptForm);
  if (event.target.matches('[data-payment-rate], [data-payment-amount]')) {
    const form = event.target.closest('form[data-form="update-payment"]');
    if (form) {
      const qty = Number(form.elements.qty.value);
      if (event.target.matches('[data-payment-rate]')) {
        form.elements.amount.value = (qty * Number(form.elements.rate.value || 0)).toFixed(2);
      } else if (qty > 0) {
        form.elements.rate.value = (Number(form.elements.amount.value || 0) / qty).toFixed(2);
      }
    }
    const newPaymentForm = event.target.closest('form[data-form="create-payment"]');
    if (newPaymentForm && event.target.name === 'rate') {
      newPaymentForm.elements.amount.value = (
        Number(newPaymentForm.elements.qty.value) * Number(newPaymentForm.elements.rate.value || 0)
      ).toFixed(2);
    }
  }
}

function updateReceiptPreview(form) {
  const preview = form.querySelector('[data-receipt-preview]');
  const declared = Number(form.elements.declared.value);
  const received = Number(form.elements.qtyReceived.value);
  if (
    !preview ||
    !Number.isFinite(declared) ||
    declared <= 0 ||
    !Number.isFinite(received) ||
    received <= 0
  ) {
    if (preview) preview.hidden = true;
    form.dataset.receiptMismatch = 'false';
    return;
  }
  const evaluation = evaluateReceipt(declared, received);
  const downgrade = isGradeDowngrade(form.elements.declaredGrade.value, form.elements.gradeReceived.value);
  const mismatch = evaluation.mismatch || downgrade;
  const magnitude = Math.abs(evaluation.diffPct);
  const tone = magnitude <= 5 && !downgrade ? 'green' : magnitude <= 10 && !downgrade ? 'amber' : 'red';
  preview.className = `receipt-comparison variance-${tone}`;
  preview.hidden = false;
  preview.innerHTML = `<div class="receipt-sides"><div><small>Declared</small><b>${declared.toLocaleString(getLocale())} · Grade ${form.elements.declaredGrade.value || '—'}</b></div>
    <div><small>Received</small><b>${received.toLocaleString(getLocale())} · Grade ${form.elements.gradeReceived.value || '—'}</b></div></div>
    <div class="variance-track"><span style="width:${Math.min(100, magnitude * 10)}%"></span></div>
    <p>Variance: <b>${evaluation.diffPct > 0 ? '+' : ''}${evaluation.diffPct.toFixed(2)}%</b>${downgrade ? ' · Grade downgrade' : ''}</p>
    <small>${mismatch ? 'Mismatch detected.' : 'Within the 5% quantity tolerance.'}</small>`;
  form.dataset.receiptMismatch = String(mismatch);
  const photo = form.elements.receiptPhoto;
  photo.required = mismatch;
  form.querySelector('[data-receipt-photo-label]').textContent = mismatch ? '(required)' : '(optional)';
  form.querySelector('[data-receipt-dispute-notice]').hidden = !mismatch;
}

function handleGlobalChange(event) {
  if (event.target.matches('[data-batch-choice]')) {
    const form = event.target.closest('form');
    if (form) {
      form.elements.batchType.value = '';
      form.elements.batchId.value = '';
      form.elements.type.value = '';
      form.elements.gpsLat.value = '';
      form.elements.gpsLng.value = '';
      form.elements.gpsAccuracy.value = '';
      form.elements.gpsSource.value = '';
      state.checkpointGpsFix = null;
      if (state.checkpointEvidence?.url) URL.revokeObjectURL(state.checkpointEvidence.url);
      state.checkpointEvidence = null;
      const photo = form.elements.photoFile;
      if (photo) {
        photo.value = '';
        photo.required = false;
      }
      const preview = form.querySelector('[data-photo-preview]');
      if (preview) {
        preview.replaceChildren();
        preview.hidden = true;
      }
      const manual = form.querySelector('[data-manual-location]');
      if (manual) manual.hidden = true;
      const warning = form.querySelector('[data-location-warning]');
      if (warning) warning.hidden = true;
      const locationStatus = form.querySelector('[data-location-status]');
      if (locationStatus) locationStatus.textContent = t('transporter.scan.captureLocation');
      const submit = form.querySelector('[type="submit"]');
      if (submit) submit.disabled = true;
      setScanConfirmation(
        document.querySelector('#checkpoint-confirmation'),
        t('transporter.scan.confirmBeforeLog'),
      );
    }
  }
  if (event.target.matches('[data-theme-toggle]')) {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
  }
  if (event.target.matches('[name="documents"]') && event.target.closest('[data-form="register"]')) {
    const files = Array.from(event.target.files || []);
    if (files.length) state.registerDraft = { ...state.registerDraft, documents: files };
    const label = event.target.closest('.field')?.querySelector('[data-document-names]');
    if (label)
      label.textContent = files.map((file) => file.name).join(', ') || 'Optional for demo registration.';
  }
}

function setScanConfirmation(container, message, details = []) {
  if (!container) return;
  container.replaceChildren();
  const intro = document.createElement('p');
  intro.textContent = message;
  container.append(intro);
  if (details.length) {
    const list = document.createElement('dl');
    list.className = 'scan-confirmation-details';
    for (const [label, value] of details) {
      const row = document.createElement('div');
      const term = document.createElement('dt');
      const description = document.createElement('dd');
      term.textContent = label;
      description.textContent = value;
      row.append(term, description);
      list.append(row);
    }
    container.append(list);
  }
  container.classList.toggle(
    'scan-confirmation-error',
    details.length === 0 && /not |could not|cannot|must /i.test(message),
  );
}

function scanFailed(scanner, message, confirmation) {
  scanner.dataset.processing = 'false';
  const status = scanner.querySelector('[data-qr-status]');
  if (status) {
    status.textContent = message;
    status.classList.add('error-text');
  }
  setScanConfirmation(confirmation, message);
}

async function handleQrDecoded(event) {
  const { batchId, purpose, error: decodeError } = event.detail || {};
  const scanner = event.target.closest('[data-qr-scanner]');
  if (!scanner) return;
  const confirmation =
    purpose === 'checkpoint'
      ? document.querySelector('#checkpoint-confirmation')
      : purpose === 'factory'
        ? document.querySelector('#factory-confirmation')
        : purpose === 'input-receipt'
          ? document.querySelector('[data-scan-confirmation="input-receipt"]')
          : null;
  const formName = {
    checkpoint: 'scan-checkpoint',
    factory: 'receive-produce',
    'input-receipt': 'confirm-input',
  }[purpose];
  const form = formName ? document.querySelector(`form[data-form="${formName}"]`) : null;
  if (form) {
    const submit = form.querySelector('[type="submit"]');
    if (submit) submit.disabled = true;
    if (purpose === 'checkpoint') {
      form.elements.batchType.value = '';
      form.elements.batchId.value = '';
      form.elements.type.value = '';
      form.elements.gpsLat.value = '';
      form.elements.gpsLng.value = '';
      form.elements.gpsAccuracy.value = '';
      form.elements.gpsSource.value = '';
      form.elements.photoFile.required = false;
      form.elements.photoFile.value = '';
      form.querySelector('[data-photo-required-label]').textContent = t('transporter.scan.optional');
      form.querySelector('[data-location-status]').textContent = t('transporter.scan.captureLocation');
      form.querySelector('[data-manual-location]').hidden = true;
      form.querySelector('[data-location-warning]').hidden = true;
      const preview = form.querySelector('[data-photo-preview]');
      preview.replaceChildren();
      preview.hidden = true;
      if (state.checkpointEvidence?.url) URL.revokeObjectURL(state.checkpointEvidence.url);
      state.checkpointEvidence = null;
      state.checkpointGpsFix = null;
    } else if (purpose === 'factory') {
      form.elements.id.value = '';
      form.elements.qtyReceived.value = '';
      form.elements.declared.value = '';
      form.elements.declaredGrade.value = '';
    }
  }
  if (!batchId) {
    const message = decodeError || t('qr.invalid');
    if (confirmation) setScanConfirmation(confirmation, message);
    scanner.dataset.processing = 'false';
    return;
  }
  if (confirmation) setScanConfirmation(confirmation, t('transporter.scan.scanning'));
  try {
    if (purpose === 'verify') {
      const form = document.querySelector('form[data-form="verify"]');
      if (!form) throw new Error('The public verification form is unavailable.');
      form.elements.batchId.value = batchId;
      state.verifyBatchId = batchId;
      pendingVerifyScanner = scanner;
      form.requestSubmit();
      return;
    }

    if (purpose === 'checkpoint') {
      const [inputs, produce] = await Promise.all([api.inputBatches.list(), api.produceBatches.list()]);
      const input = inputs.find((batch) => batch.id === batchId);
      const product = produce.find((batch) => batch.id === batchId);
      const batchType = input ? 'input' : product ? 'produce' : '';
      const sourceBatch = input || product;
      if (!sourceBatch) throw new Error('This batch is not assigned to your transporter account.');
      const [checkpoints, queued] = await Promise.all([
        api.checkpoints.listFor(sourceBatch.id),
        listQueuedCheckpoints(),
      ]);
      const progress = withQueuedProgress(sourceBatch, batchType, queued);
      const batch = progress.batch;
      const trail = [...checkpoints, ...progress.checkpoints].sort((left, right) =>
        left.at.localeCompare(right.at),
      );
      const next = expectedCheckpoint(batchType, batch, trail);
      if (!next)
        throw new Error(
          `Batch ${batch.id} is ${batch.status.replaceAll('_', ' ')} and has no checkpoint available.`,
        );

      const form = document.querySelector('form[data-form="scan-checkpoint"]');
      const select = form?.elements.batchChoice;
      const choice = [...(select?.options || [])].find(
        (option) => option.value === `${batchType}:${batch.id}`,
      );
      if (!form || !choice)
        throw new Error('This batch is not currently available for transporter scanning.');
      select.value = choice.value;
      form.elements.batchType.value = batchType;
      form.elements.batchId.value = batch.id;
      form.elements.type.value = next;
      const photoInput = form.elements.photoFile;
      photoInput.required = next === 'delivery';
      form.querySelector('[data-photo-required-label]').textContent =
        next === 'delivery' ? t('transporter.scan.requiredDelivery') : t('transporter.scan.optional');
      form.querySelector('[type="submit"]').disabled = false;
      const item = batchType === 'input' ? batch.product : batch.crop;
      const quantity = batchType === 'input' ? (batch.assignedQty ?? batch.qty) : batch.declared;
      const fromRole = batchType === 'input' ? 'distributor' : 'farmer';
      const toRole = batchType === 'input' ? 'farmer' : 'factory';
      const from = `${t(`role.${fromRole}`)} ${batch[fromRole] || '—'}`;
      const to = `${t(`role.${toRole}`)} ${batch[toRole === 'factory' ? 'dest' : toRole] || '—'}`;
      setScanConfirmation(confirmation, t('transporter.scan.verified'), [
        [t('transporter.scan.batch'), batch.id],
        [t('transporter.scan.item'), item],
        [
          t('transporter.scan.quantity'),
          `${Number(quantity).toLocaleString(getLocale())} ${batch.unit || 'kg'}`,
        ],
        [t('transporter.scan.fromTo'), `${from} → ${to}`],
        [
          t('transporter.scan.currentStatus'),
          t(`status.${batch.status}`) || batch.status.replaceAll('_', ' '),
        ],
        [t('transporter.scan.nextCheckpoint'), t(`checkpoint.${next}`) || next],
      ]);
    } else if (purpose === 'factory') {
      const batch = await api.produceBatches.get(batchId);
      if (batch.status !== 'delivered') {
        throw new Error(
          `Batch ${batch.id} is ${batch.status.replaceAll('_', ' ')}. Factory receipt is only available after delivery.`,
        );
      }
      const form = document.querySelector('form[data-form="receive-produce"]');
      if (!form) throw new Error('The factory receipt form is unavailable.');
      form.elements.id.value = batch.id;
      form.elements.qtyReceived.value = batch.declared ?? batch.qty;
      form.elements.declared.value = batch.declared ?? batch.qty;
      form.elements.declaredGrade.value = batch.declaredGrade || batch.grade || 'A';
      form.elements.gradeReceived.value = batch.declaredGrade || batch.grade || 'A';
      updateReceiptPreview(form);
      form.querySelector('[type="submit"]').disabled = false;
      const liveMap = document.querySelector('#factory-live-location');
      if (liveMap) {
        liveMap.innerHTML = liveLocationPanel(batch.id);
        void mountLiveLocationMaps(liveMap).catch(showApiError);
      }
      setScanConfirmation(confirmation, 'Batch verified and delivered. Review before recording receipt.', [
        ['Batch', batch.id],
        ['Crop', batch.crop],
        [
          'Declared quantity',
          `${Number(batch.declared ?? batch.qty).toLocaleString(getLocale())} ${batch.unit || 'kg'}`,
        ],
        ['From → To', `${batch.farmer || 'Farmer'} → ${state.user.name}`],
        ['Current status', batch.status.replaceAll('_', ' ')],
      ]);
    } else if (purpose === 'input-receipt') {
      const form = document.querySelector('form[data-form="confirm-input"]');
      if (!form) throw new Error('The input receipt form is unavailable.');
      const batch = await api.inputBatches.get(batchId);
      if (batch.id !== form.elements.id.value)
        throw new Error('Scanned batch does not match the selected input shipment.');
      if (batch.status !== 'delivered')
        throw new Error(
          `Batch ${batch.id} is ${batch.status.replaceAll('_', ' ')}. Confirm receipt after delivery.`,
        );
      form.querySelector('[type="submit"]').disabled = false;
      setScanConfirmation(
        confirmation,
        'Scanned batch matches this delivery. Review the quantity before confirming.',
        [
          ['Batch', batch.id],
          ['Product', batch.product],
          [
            'Assigned quantity',
            `${Number(batch.assignedQty ?? batch.qty).toLocaleString(getLocale())} ${batch.unit || 'kg'}`,
          ],
          ['From → To', `Distributor ${batch.distributor || '—'} → ${state.user.name}`],
          ['Current status', batch.status.replaceAll('_', ' ')],
        ],
      );
    }

    const status = scanner.querySelector('[data-qr-status]');
    if (status) {
      status.textContent = `Batch ${batchId} verified.`;
      status.classList.remove('error-text');
    }
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : error.message || 'Could not validate this batch.';
    scanFailed(scanner, message, confirmation);
    showApiError(error);
  }
  scanner.dataset.processing = 'false';
}

function updatePasswordStrength(input) {
  const form = input.closest('form');
  const bar = form?.querySelector('[data-password-strength-bar]');
  const label = form?.querySelector('[data-password-strength]');
  if (!bar || !label) return;
  const password = input.value;
  const score = [
    password.length >= 8,
    /[A-Za-z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
  bar.style.width = `${score * 25}%`;
  bar.dataset.strength = score >= 3 ? 'strong' : score === 2 ? 'medium' : 'weak';
  label.textContent =
    score >= 3
      ? 'Strong password'
      : score === 2
        ? 'Getting stronger'
        : 'Use 8+ characters with letters and numbers.';
}

function getModalFocusables(dialog) {
  return [
    ...dialog.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((element) => element.getClientRects().length > 0);
}

document.addEventListener('keydown', (event) => {
  const roleCard = event.target.closest?.('[role="radio"][data-role-index]');
  if (roleCard && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
    event.preventDefault();
    const cards = [...document.querySelectorAll('[role="radio"][data-role-index]')];
    const current = cards.indexOf(roleCard);
    const delta = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
    const next = cards[(current + delta + cards.length) % cards.length];
    const nextRole = next?.dataset.role;
    next?.click();
    window.requestAnimationFrame(() => {
      document.querySelector(`[data-role="${nextRole}"][role="radio"]`)?.focus();
    });
    return;
  }
  const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
  if (!dialog) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    const close = dialog.querySelector('[data-action^="close-"]');
    if (close) close.click();
    else document.querySelector('.notification-bell')?.click();
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = getModalFocusables(dialog);
  if (!focusable.length) {
    event.preventDefault();
    dialog.focus();
    return;
  }
  const first = focusable[0];
  const last = focusable.at(-1);
  if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (
    !event.shiftKey &&
    (document.activeElement === last || !dialog.contains(document.activeElement))
  ) {
    event.preventDefault();
    first.focus();
  }
});

document.addEventListener('click', handleGlobalClick);
document.addEventListener('input', (event) => {
  const search = event.target.closest('[data-search]');
  if (!search) return;
  window.clearTimeout(searchDebounce);
  searchDebounce = window.setTimeout(() => {
    state.search = search.value;
  }, 250);
});
document.addEventListener('submit', handleGlobalSubmit);
document.addEventListener('input', handleGlobalInput);
document.addEventListener('input', (event) => {
  if (!event.target.matches('[data-total]')) return;
  const total = Number(event.target.dataset.total);
  const assigned = Number(event.target.value) || 0;
  const remaining = event.target.closest('.field')?.querySelector('[data-assignment-remaining]');
  if (remaining)
    remaining.textContent =
      `${Math.max(0, total - assigned).toLocaleString(getLocale())} ${event.target.dataset.unit || ''}`.trim();
});
document.addEventListener('change', handleGlobalChange);
document.addEventListener('change', async (event) => {
  if (!event.target.matches('input[name="photoFile"]')) return;
  const form = event.target.closest('form[data-form="scan-checkpoint"]');
  const preview = form?.querySelector('[data-photo-preview]');
  if (state.checkpointEvidence?.url) URL.revokeObjectURL(state.checkpointEvidence.url);
  state.checkpointEvidence = null;
  if (preview) {
    preview.replaceChildren();
    preview.hidden = true;
  }
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const evidence = await compressAndHashImage(file);
    state.checkpointEvidence = evidence;
    if (preview) {
      const image = document.createElement('img');
      image.src = evidence.url;
      image.alt = 'Checkpoint evidence preview';
      const details = document.createElement('div');
      details.textContent = `Evidence hash: ${evidence.hash}`;
      details.className = 'mono';
      preview.replaceChildren(image, details);
      preview.hidden = false;
    }
  } catch (error) {
    event.target.value = '';
    showApiError(error);
  }
});
document.addEventListener('change', async (event) => {
  const target = event.target;
  if (!target.matches('input[name="receiptPhoto"], input[name="disputePhoto"]')) return;
  const form = target.closest('form');
  const isReceipt = target.name === 'receiptPhoto';
  const evidenceKey = isReceipt ? 'receiptEvidence' : 'disputeEvidence';
  const preview = form?.querySelector(
    isReceipt ? '[data-receipt-photo-preview]' : '[data-dispute-photo-preview]',
  );
  const previous = state[evidenceKey];
  if (previous?.url) URL.revokeObjectURL(previous.url);
  state[evidenceKey] = null;
  if (preview) {
    preview.replaceChildren();
    preview.hidden = true;
  }
  const file = target.files?.[0];
  if (!file) return;
  try {
    const evidence = await compressAndHashImage(file);
    state[evidenceKey] = evidence;
    if (preview) {
      const image = document.createElement('img');
      image.src = evidence.url;
      image.alt = isReceipt ? 'Receipt evidence preview' : 'Dispute evidence preview';
      const hash = document.createElement('div');
      hash.className = 'mono';
      hash.textContent = `Evidence hash: ${evidence.hash}`;
      preview.replaceChildren(image, hash);
      preview.hidden = false;
    }
  } catch (error) {
    target.value = '';
    showApiError(error);
  }
});
document.addEventListener('srot:qr-decoded', (event) => {
  void handleQrDecoded(event);
});
window.addEventListener('hashchange', () => {
  const route = readVerifyRoute();
  if (!route) {
    const hashRoute = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    if (state.page !== 'verify') {
      if (isKnownRoute(hashRoute) && state.page !== hashRoute) {
        state.page = hashRoute;
        void renderApp();
      }
      return;
    }
    state.verifyBatchId = '';
    state.verifyResult = null;
    state.verifyRouteError = false;
    const originRoute = window.location.hash.replace(/^#\/?/, '').split('?')[0];
    const fallback = state.user
      ? ({ distributor: 'dist-dash', transporter: 'trans-dash' }[state.role] || `${state.role}-dash`)
      : 'login';
    state.page = isKnownRoute(originRoute) ? originRoute : (isKnownRoute(state.verifyReturnTo) ? state.verifyReturnTo : fallback);
    state.search = state.verifyReturnSearch || '';
    void renderApp();
    return;
  }
  if (state.user && state.page !== 'verify') {
    localStorage.setItem('srot-return-route', state.page);
  }
  state.page = 'verify';
  state.verifyBatchId = route.id;
  state.verifyResult = null;
  state.verifyRouteError = route.invalid;
  void renderApp().then(() => {
    if (route.invalid) return;
    if (route.id) document.querySelector('form[data-form="verify"]')?.requestSubmit();
  });
});

document.addEventListener('DOMContentLoaded', async () => {
  registerServiceWorker();
  try {
    const queued = await listQueuedCheckpoints();
    refreshConnectionBanner(queued.length);
  } catch (error) {
    refreshConnectionBanner(0, error instanceof Error ? error.message : String(error));
    showApiError(error);
  }
});

document.addEventListener('DOMContentLoaded', async () => {
  const verifyRoute = readVerifyRoute();
  if (verifyRoute) {
    state.verifyBatchId = verifyRoute.id;
    state.page = 'verify';
    state.verifyRouteError = verifyRoute.invalid;
    state.verifyAutoLookup = Boolean(verifyRoute.id && !verifyRoute.invalid);
  }
  if (!verifyRoute) {
    try {
      await api.auth.me();
      const savedReturnRoute = localStorage.getItem('srot-return-route');
      if (
        state.user &&
        savedReturnRoute &&
        NAV[state.role]?.some((item) => item.id === savedReturnRoute)
      ) {
        state.page = savedReturnRoute;
        localStorage.removeItem('srot-return-route');
      } else if (savedReturnRoute) {
        localStorage.removeItem('srot-return-route');
      }
      if (navigator.onLine && state.user) await syncQueuedCheckpoints();
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) showApiError(error);
    }
  }
  await renderApp();
  afterRender(document);
  if (state.verifyAutoLookup) {
    state.verifyAutoLookup = false;
    document.querySelector('form[data-form="verify"]')?.requestSubmit();
  }
  if (verifyRoute) return;
  if (CHAIN.simulated) {
    window.setInterval(() => {
      state.chainBlockNumber += 1;
      document.querySelectorAll('.chain-status-value').forEach((node) => {
        node.textContent = `Amoy · block #${state.chainBlockNumber.toLocaleString(getLocale())}`;
      });
    }, 4000);
  } else {
    api.chain
      .status()
      .then((status) => {
        state.chainBlockNumber = status.blockNumber;
        document.querySelectorAll('.chain-status-value').forEach((node) => {
          node.textContent = `Amoy · block #${state.chainBlockNumber.toLocaleString(getLocale())}`;
        });
      })
      .catch(showApiError);
  }
});

document.addEventListener('keydown', async (event) => {
  if (!(event.ctrlKey && event.shiftKey && event.key.toLowerCase() === 't') || !CHAIN.simulated) return;
  event.preventDefault();
  try {
    const result = await api.verify.toggleDemoCorruption();
    showApiError(
      new Error(
        result.corrupted
          ? `Demo integrity record altered: ${result.batchId} · ${result.field}.`
          : `Demo integrity record restored: ${result.batchId}.`,
      ),
    );
    if (state.page === 'verify') {
      state.verifyBatchId = result.batchId;
      const form = document.querySelector('form[data-form="verify"]');
      if (form) {
        form.elements.batchId.value = result.batchId;
        form.requestSubmit();
      }
    }
  } catch (error) {
    showApiError(error);
  }
});

export { renderApp, renderPage, afterRender };
