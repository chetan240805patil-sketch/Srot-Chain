import { icon } from '../utils/dom.js';
import { t } from '../i18n/index.js';
import { esc } from '../utils/format.js';

export function verifyButton({ className = '' } = {}) {
  return `<button type="button" class="${esc(className)}" data-action="open-verify" aria-label="${esc(t('nav.verifyBatch'))}">
    ${icon('shield-check')}<span>${esc(t('nav.verifyBatch'))}</span>
  </button>`;
}
