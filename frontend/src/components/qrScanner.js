import { esc } from '../utils/format.js';
import { t } from '../i18n/index.js';

const scanners = new Map();

export function extractBatchId(value) {
  const text = String(value || '').trim();
  if (!text) return '';

  try {
    const url = new URL(text, window.location.origin);
    const hashMatch = url.hash.match(/^#\/verify\/([^/?#]+)/i);
    const pathMatch = url.pathname.match(/\/verify\/([^/?#]+)/i);
    const match = hashMatch || pathMatch;
    if (match) return decodeURIComponent(match[1]);
  } catch {
    return '';
  }

  return /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(text) ? text : '';
}

export function qrScanner(id, purpose, title = 'Scan batch QR code') {
  return `<section class="qr-scanner" data-qr-scanner data-qr-purpose="${esc(purpose)}" data-qr-id="${esc(id)}">
    <h3>${esc(title)}</h3>
    <button class="btn btn-soft qr-start" type="button" data-action="start-qr">${purpose === 'verify' ? t('qr.scan') : t('qr.openCamera')}</button>
    <div class="qr-reader" id="${esc(id)}" data-qr-reader></div>
    <p class="qr-scanner-status" data-qr-status role="status">${t('qr.cameraFallback')}</p>
    <div class="qr-manual-form">
      <div class="field"><label for="${esc(id)}-manual">${t('qr.manualLabel')}</label>
        <input class="input" id="${esc(id)}-manual" name="qrBatchId" autocomplete="off" placeholder="e.g. PB-2026-0149">
      </div>
      <button class="btn btn-soft" type="button" data-action="qr-manual">${t('qr.useId')}</button>
    </div>
  </section>`;
}

function reportStatus(root, message, isError = false) {
  const status = root.querySelector('[data-qr-status]');
  if (status) {
    status.textContent = message;
    status.classList.toggle('error-text', isError);
  }
}

export function decodeBatch(root, value) {
  if (root.dataset.processing === 'true') return;
  root.dataset.processing = 'true';
  const batchId = extractBatchId(value);
  if (!batchId) {
    const message = t('qr.invalid');
    reportStatus(root, message, true);
    root.dispatchEvent(
      new CustomEvent('srot:qr-decoded', {
        bubbles: true,
        detail: { batchId: '', purpose: root.dataset.qrPurpose, error: message },
      }),
    );
    return;
  }
  reportStatus(root, t('qr.scanned', { id: batchId }));
  root.dispatchEvent(
    new CustomEvent('srot:qr-decoded', {
      bubbles: true,
      detail: { batchId, purpose: root.dataset.qrPurpose },
    }),
  );
}

async function stopScanner(id, entry) {
  try {
    if (entry.scanner.isScanning) await entry.scanner.stop();
  } finally {
    await entry.scanner.clear();
    if (scanners.get(id) === entry) scanners.delete(id);
  }
}

async function startScanner(element) {
  const id = element.dataset.qrId;
  if (!id || scanners.has(id)) return;
  if (!window.isSecureContext && !['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)) {
    reportStatus(element, t('qr.httpsRequired'), true);
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    reportStatus(element, t('qr.unavailable'), true);
    return;
  }

  let Html5Qrcode;
  try {
    ({ Html5Qrcode } = await import('html5-qrcode'));
  } catch (error) {
    reportStatus(element, t('qr.failed'), true);
    console.error('Could not load QR scanning support.', error);
    return;
  }
  if (!element.isConnected || scanners.has(id)) return;
  const scanner = new Html5Qrcode(id);
  const entry = { scanner, element, stopping: false };
  scanners.set(id, entry);
  scanner
    .start(
      { facingMode: 'environment' },
      { fps: 10, qrbox: { width: 240, height: 240 }, aspectRatio: 1 },
      (decodedText) => decodeBatch(element, decodedText),
      () => {},
    )
    .then(() => {
      reportStatus(element, t('qr.pointCamera'));
    })
    .catch((error) => {
      const message = String(error?.message || error || '');
      const status = /notallowed|permission|denied/i.test(message)
        ? t('qr.permissionDenied')
        : /notfound|no camera|device/i.test(message)
          ? t('qr.noCamera')
          : t('qr.failed');
      reportStatus(element, status, true);
      if (scanners.get(id) === entry) scanners.delete(id);
      try {
        scanner.clear();
      } catch (clearError) {
        console.warn('Could not clear failed QR scanner.', clearError);
      }
    });
}

export function startQrScanner(element) {
  element.dataset.cameraRequested = 'true';
  startScanner(element);
}

export function mountQrScanners(root = document) {
  const elements = [];
  if (root.matches?.('[data-qr-scanner]')) elements.push(root);
  elements.push(...root.querySelectorAll('[data-qr-scanner]'));
  const byId = new Map(elements.map((element) => [element.dataset.qrId, element]));

  for (const [id, entry] of scanners) {
    if (byId.get(id) !== entry.element && !entry.stopping) {
      entry.stopping = true;
      void stopScanner(id, entry)
        .then(() => {
          const replacement = document.getElementById(id);
          if (replacement?.matches('[data-qr-scanner]')) startScanner(replacement);
        })
        .catch((error) => console.warn('Could not stop QR scanner cleanly.', error));
    }
  }
}

export function stopQrScanners() {
  for (const [id, entry] of scanners) {
    void stopScanner(id, entry).catch((error) => console.warn('Could not stop QR scanner cleanly.', error));
  }
}
