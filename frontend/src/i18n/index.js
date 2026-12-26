import en from './en.json';
import hi from './hi.json';
import mr from './mr.json';

const dictionaries = { en, hi, mr };
const supported = Object.keys(dictionaries);
const storedLang = () => {
  try {
    return localStorage.getItem('srot-lang') || sessionStorage.getItem('srot-lang');
  } catch {
    return null;
  }
};

function browserLanguage() {
  const code = String(navigator.language || 'en')
    .toLowerCase()
    .split('-')[0];
  return supported.includes(code) ? code : 'en';
}

let currentLang = (() => {
  const stored = storedLang();
  return supported.includes(stored) ? stored : browserLanguage();
})();
document.documentElement.lang = { en: 'en', hi: 'hi', mr: 'mr' }[currentLang];

export function getLang() {
  return currentLang;
}

export function getLocale() {
  return { en: 'en-IN', hi: 'hi-IN', mr: 'mr-IN' }[currentLang];
}

export function setLang(code) {
  if (!supported.includes(code)) throw new RangeError(`Unsupported language: ${code}`);
  currentLang = code;
  document.documentElement.lang = { en: 'en', hi: 'hi', mr: 'mr' }[code];
  try {
    localStorage.setItem('srot-lang', code);
  } catch (error) {
    try {
      sessionStorage.setItem('srot-lang', code);
    } catch {
      console.warn('Language preference could not be persisted.', error);
    }
  }
}

export function t(key, vars = {}) {
  const template = dictionaries[currentLang][key] ?? en[key] ?? '';
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name) => String(vars[name] ?? ''));
}

export function translateText(value) {
  const text = String(value ?? '');
  for (const [key, template] of Object.entries(en)) {
    if (template === text) return t(key);
    if (!template.includes('{{')) continue;
    const names = [...template.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]);
    const pattern = new RegExp(
      `^${template.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\\\{\w+\\\}\\\}/g, '(.+?)')}$`,
    );
    const match = text.match(pattern);
    if (match) return t(key, Object.fromEntries(names.map((name, index) => [name, match[index + 1]])));
  }
  return text;
}
