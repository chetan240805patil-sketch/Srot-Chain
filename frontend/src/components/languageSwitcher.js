import { getLang, t } from '../i18n/index.js';

const LANGUAGES = [
  ['en', 'EN'],
  ['hi', 'हिं'],
  ['mr', 'मरा'],
];

export function languageSwitcher() {
  const active = getLang();
  return `<div class="language-switch" role="group" aria-label="${t('language.label')}">
    ${LANGUAGES.map(([code, label]) => `<button type="button" data-action="set-language" data-lang="${code}" aria-pressed="${active === code}">${label}</button>`).join('')}
  </div>`;
}
