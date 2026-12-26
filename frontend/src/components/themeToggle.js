import { effectiveTheme } from '../state.js';
import { icon } from '../utils/dom.js';

export function themeToggle({ className = 'icon-btn' } = {}) {
  const dark = effectiveTheme() === 'dark';
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
  return `<button type="button" class="${className}" data-action="theme-toggle" data-theme-toggle aria-label="${label}" title="${label}">${icon(dark ? 'sun' : 'moon')}</button>`;
}
