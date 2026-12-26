import { t } from '../i18n/index.js';

export const required = (value) => String(value ?? '').trim().length > 0;
export const positiveNumber = (value) => Number.isFinite(Number(value)) && Number(value) > 0;
export const email = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? '').trim());
export const phone = (value) => /^\+?[0-9\s()-]{7,20}$/.test(String(value ?? '').trim());
export const dateRange = (start, end) => {
  if (!start || !end) return true;
  const from = new Date(start).getTime();
  const to = new Date(end).getTime();
  return Number.isFinite(from) && Number.isFinite(to) && from <= to;
};

export function validateForm(form) {
  const errors = {};
  const data = new FormData(form);
  for (const input of form.querySelectorAll('[required]')) {
    if (!required(data.get(input.name))) errors[input.name] = t('validation.required');
  }
  for (const input of form.querySelectorAll('[type="number"][min]')) {
    if (data.get(input.name) && Number(data.get(input.name)) < Number(input.min)) {
      errors[input.name] = t('validation.minNumber', { min: input.min });
    }
    if (data.get(input.name) && !positiveNumber(data.get(input.name)))
      errors[input.name] = t('validation.positiveNumber');
    if (data.get(input.name) && input.max && Number(data.get(input.name)) > Number(input.max)) {
      errors[input.name] = t('validation.maxNumber', { max: input.max });
    }
  }
  for (const input of form.querySelectorAll('[type="email"], [name="email"]')) {
    if (data.get(input.name) && !email(data.get(input.name))) errors[input.name] = t('validation.email');
  }
  for (const input of form.querySelectorAll('[minlength]')) {
    const value = String(data.get(input.name) || '').trim();
    const minimum = Number(input.minLength || input.getAttribute('minlength'));
    if (value && value.length < minimum) errors[input.name] = t('validation.minLength', { min: minimum });
  }
  for (const input of form.querySelectorAll('[type="tel"], [name="phone"]')) {
    if (data.get(input.name) && !phone(data.get(input.name))) errors[input.name] = t('validation.phone');
  }
  const ifsc = data.get('bank_ifsc');
  if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(String(ifsc))) errors.bank_ifsc = t('validation.ifsc');
  const start = data.get('mfg');
  const end = data.get('exp');
  if (!dateRange(start, end)) {
    errors.mfg = t('validation.manufactureDate');
    errors.exp = t('validation.expiryDate');
  }
  return errors;
}

export function showFieldErrors(form, errors) {
  form.querySelectorAll('.field-error').forEach((node) => node.remove());
  form.querySelectorAll('[aria-invalid="true"]').forEach((node) => {
    node.removeAttribute('aria-invalid');
    node.classList.remove('invalid');
  });
  Object.entries(errors).forEach(([name, message]) => {
    const input = form.elements.namedItem(name);
    if (!input || !('closest' in input)) return;
    input.setAttribute('aria-invalid', 'true');
    input.classList.add('invalid');
    const error = document.createElement('small');
    error.className = 'field-error';
    error.setAttribute('role', 'alert');
    error.setAttribute('aria-live', 'assertive');
    error.textContent = message;
    input.closest('.field')?.append(error);
  });
}
