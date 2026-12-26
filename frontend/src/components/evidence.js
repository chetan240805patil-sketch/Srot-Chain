import { esc, fmtTime } from '../utils/format.js';
import { icon } from '../utils/dom.js';

export function evidenceGallery(checkpoints = []) {
  const photos = checkpoints.filter((item) => item.photo?.url);
  if (!photos.length) return '';
  return `<section class="evidence-gallery" aria-label="Checkpoint photo evidence">
    <h3>Photo evidence</h3><div class="evidence-grid">${photos
      .map(
        (
          item,
        ) => `<button class="evidence-item" type="button" data-action="view-evidence" data-url="${esc(item.photo.url)}" data-hash="${esc(item.photo.hash || '')}" data-at="${esc(item.photo.at || item.at)}">
      <img src="${esc(item.photo.url)}" alt="${esc(checkpointLabel(item.type))} evidence photo" loading="lazy">
      <span><b>${esc(checkpointLabel(item.type))}</b><small>${esc(fmtTime(item.photo.at || item.at))}</small><small class="mono">Evidence hash: ${esc(item.photo.hash || 'Unavailable')}</small></span>
    </button>`,
      )
      .join('')}</div></section>`;
}

function checkpointLabel(type) {
  return { pickup: 'Pickup', transit: 'Transit', delivery: 'Delivery' }[type] || String(type || 'Checkpoint');
}

export function evidenceViewer(url, hash, at) {
  return `<div class="batch-modal-backdrop" data-action="close-evidence"><section class="batch-modal evidence-viewer" role="dialog" aria-modal="true" aria-label="Photo evidence">
    <button class="icon-btn batch-modal-close" data-action="close-evidence" aria-label="Close photo">${icon('x')}</button>
    <img src="${esc(url)}" alt="Enlarged checkpoint evidence">
    <p><b>Evidence hash</b><br><span class="mono">${esc(hash || 'Unavailable')}</span></p><small>${esc(fmtTime(at))}</small>
  </section></div>`;
}
