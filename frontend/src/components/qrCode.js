import QRCode from 'qrcode';
import { esc } from '../utils/format.js';
import { getLocale, t } from '../i18n/index.js';
import { brandMark } from './brandMark.js';

export function verifyUrl(batchId) {
  return `${window.location.origin}/#/verify/${encodeURIComponent(batchId)}`;
}

export function qrCanvas(batchId, className = 'batch-qr') {
  return `<canvas class="${esc(className)}" data-qr-canvas data-qr-value="${esc(verifyUrl(batchId))}" aria-label="${t('qr.ariaLabel', { id: esc(batchId) })}"></canvas>`;
}

export async function renderQrCodes(root = document) {
  const canvases = [];
  if (root.matches?.('[data-qr-canvas]')) canvases.push(root);
  canvases.push(...root.querySelectorAll('[data-qr-canvas]'));
  await Promise.all(
    canvases.map(async (canvas) => {
      if (canvas.dataset.rendered === 'true' || canvas.dataset.rendering === 'true') return;
      canvas.dataset.rendering = 'true';
      try {
        await new Promise((resolve, reject) => {
          QRCode.toCanvas(
            canvas,
            canvas.dataset.qrValue,
            {
              scale: 12,
              margin: 2,
              errorCorrectionLevel: 'M',
            },
            (error) => (error ? reject(error) : resolve()),
          );
        });
        canvas.dataset.rendered = 'true';
      } finally {
        delete canvas.dataset.rendering;
      }
    }),
  );
}

export function createdBatchModal({ batch, batchType, farmName }) {
  const item = batchType === 'input' ? batch.product : batch.crop;
  const qty = batchType === 'input' ? batch.qty : batch.declared;
  const unit = batch.unit || 'kg';
  return `<div class="batch-modal-backdrop" data-action="close-created-batch">
    <section class="batch-modal created-batch-modal" role="dialog" aria-modal="true" aria-labelledby="created-batch-title">
      <button class="icon-btn batch-modal-close" data-action="close-created-batch" aria-label="${t('qr.closeLabel')}">×</button>
      <h2 id="created-batch-title">${t('qr.createdTitle')}</h2>
      <p>${t('qr.createdDescription')}</p>
      <article class="print-label" data-print-label>
        ${brandMark()}
        <div class="print-label-brand">Srot Chain</div>
        <div class="print-label-id mono">${esc(batch.id)}</div>
        <div class="print-label-item">${esc(item)}</div>
        <div>${Number(qty).toLocaleString(getLocale())} ${esc(unit)}</div>
        <div class="print-label-farm">${t('qr.farmPrefix')} ${esc(farmName || t('qr.farmPending'))}</div>
        ${qrCanvas(batch.id)}
      </article>
      <div class="row-act created-batch-actions">
        <button class="btn btn-soft" type="button" data-action="download-batch-qr" data-id="${esc(batch.id)}">${t('qr.downloadPng')}</button>
        <button class="btn btn-primary" type="button" data-action="print-batch-label">${t('qr.printLabel')}</button>
        <button class="btn btn-ghost" type="button" data-action="close-created-batch">${t('qr.done')}</button>
      </div>
    </section>
  </div>`;
}
