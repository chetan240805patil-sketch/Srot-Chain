import { getLocale } from '../i18n/index.js';

export function inr(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat(getLocale(), {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function fmtDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(getLocale(), { day: '2-digit', month: 'short', year: 'numeric' }).format(
    date,
  );
}

export function fmtTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(getLocale(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function timeAgo(value) {
  const diff = Date.now() - new Date(value).getTime();
  if (Number.isNaN(diff)) return '—';
  const mins = Math.max(0, Math.round(diff / 60000));
  const relative = new Intl.RelativeTimeFormat(getLocale(), { numeric: 'auto' });
  if (mins < 60) return relative.format(-mins, 'minute');
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return relative.format(-hrs, 'hour');
  const days = Math.round(hrs / 24);
  return relative.format(-days, 'day');
}

export function initials(name = '') {
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export function pctDiff(a, b) {
  if (!b || b === 0) return 0;
  return ((a - b) / b) * 100;
}

export function shortHash(hash) {
  if (!hash) return '—';
  if (hash.length <= 16) return hash;
  return `${hash.slice(0, 6)}…${hash.slice(-4)}`;
}

export function esc(value) {
  return String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );
}

export function uid(prefix = 'id') {
  return `${prefix}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

export function mockTx(seed = 'srot') {
  const value = String(seed);
  const hash = Array.from({ length: 8 }, (_, round) => {
    let part = (2166136261 ^ round) >>> 0;
    for (let i = 0; i < value.length; i++) {
      part = Math.imul(part ^ value.charCodeAt(i), 16777619) >>> 0;
    }
    return part.toString(16).padStart(8, '0');
  }).join('');
  return `0x${hash}`;
}
