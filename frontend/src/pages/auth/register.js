import { CROPS } from '../../config/crops.js';
import { ROLE_META } from '../../router.js';
import { state } from '../../state.js';
import { icon } from '../../utils/dom.js';
import { esc } from '../../utils/format.js';
import { brandMark } from '../../components/brandMark.js';
import { languageSwitcher } from '../../components/languageSwitcher.js';
import { t } from '../../i18n/index.js';

const REGISTER_ROLES = ['farmer', 'distributor', 'transporter', 'factory'];
const DISTRICTS = [
  'Ahmednagar',
  'Akola',
  'Amravati',
  'Aurangabad',
  'Beed',
  'Bhandara',
  'Buldhana',
  'Chandrapur',
  'Dhule',
  'Gadchiroli',
  'Gondia',
  'Hingoli',
  'Jalgaon',
  'Jalna',
  'Kolhapur',
  'Latur',
  'Mumbai City',
  'Mumbai Suburban',
  'Nagpur',
  'Nanded',
  'Nandurbar',
  'Nashik',
  'Osmanabad',
  'Palghar',
  'Parbhani',
  'Pune',
  'Raigad',
  'Ratnagiri',
  'Sangli',
  'Satara',
  'Sindhudurg',
  'Solapur',
  'Thane',
  'Wardha',
  'Washim',
  'Yavatmal',
];
const DOCUMENT_LABEL = {
  farmer: 'document.farmer',
  distributor: 'document.distributor',
  transporter: 'document.transporter',
  factory: 'document.factory',
};
const draft = () => state.registerDraft || {};
const value = (key, fallback = '') => esc(draft()[key] ?? fallback);
const field = (label, name, type = 'text', required = true, attrs = '') =>
  `<div class="field"><label for="register-${name}">${esc(label)}</label><input class="input" id="register-${name}" name="${name}" type="${type}" value="${value(name)}" ${required ? 'required' : ''} ${attrs} /></div>`;

function roleStep() {
  return `<div class="register-step-content"><h2>${t('auth.register.roleTitle')}</h2><p>${t('auth.register.roleHelp')}</p>
    <div class="register-role-grid">${REGISTER_ROLES.map((role) => {
      const meta = ROLE_META[role];
      return `<button type="button" class="register-role ${draft().role === role ? 'selected' : ''}" data-action="register-role" data-role="${role}" aria-pressed="${draft().role === role}">
        ${icon(meta.ic)}<b>${esc(t(`role.${role}`))}</b><small>${esc(t(`role.${role}.desc`))}</small></button>`;
    }).join('')}</div>
    <button class="btn btn-primary" type="button" data-action="register-next" ${draft().role ? '' : 'disabled'}>${t('auth.register.continue')} ${icon('arrow-right')}</button>
  </div>`;
}

function commonStep() {
  return `<div class="register-step-content"><h2>${t('auth.register.detailsTitle')}</h2><div class="form-grid">
    ${field(t('auth.register.fullName'), 'name')}
    ${field(t('auth.register.phone'), 'phone', 'tel', true, 'autocomplete="tel"')}
    ${field(t('auth.register.email'), 'email', 'email', true, 'autocomplete="email"')}
    ${field(t('auth.register.password'), 'password', 'password', true, 'minlength="8" autocomplete="new-password"')}
    <div class="password-strength"><div class="strength-track"><span data-password-strength-bar></span></div><small data-password-strength>${t('auth.register.passwordHelp')}</small></div>
    <div class="field"><label for="register-region">${t('auth.register.region')}</label><select class="select" id="register-region" name="region" required>
      <option value="">${t('auth.register.chooseDistrict')}</option>${DISTRICTS.map((district) => `<option value="${esc(district)}" ${draft().region === district ? 'selected' : ''}>${esc(district)}</option>`).join('')}
    </select></div>
    </div><div class="register-actions"><button class="btn btn-ghost" type="button" data-action="register-back">${t('auth.register.back')}</button><button class="btn btn-primary" type="button" data-action="register-next">${t('auth.register.continue')} ${icon('arrow-right')}</button></div>
  </div>`;
}

function roleFields() {
  switch (draft().role) {
    case 'farmer':
      return `<div class="form-grid">${field(t('auth.register.landSize'), 'land_size', 'number', true, 'min="0.1" step="0.1"')}
        <fieldset class="field span2 crop-options"><legend>${t('auth.register.cropTypes')}</legend><div class="crop-checks">${CROPS.map(
          (crop) =>
            `<label><input type="checkbox" name="crop_types" value="${esc(crop)}" ${(draft().crop_types || []).includes(crop) ? 'checked' : ''}/> ${esc(crop)}</label>`,
        ).join('')}</div></fieldset>
        ${field(t('auth.register.landRecordId'), 'land_record_id', 'text', false)}
        <div class="register-subhead span2">${t('auth.register.bankDetails')}</div>
        ${field(t('auth.register.accountHolder'), 'bank_account_holder')}${field(t('auth.register.accountNumber'), 'bank_account_no')}
        ${field(t('auth.register.ifsc'), 'bank_ifsc', 'text', true, 'maxlength="11" autocapitalize="characters"')}</div>`;
    case 'distributor':
      return `<div class="form-grid">${field(t('auth.register.companyName'), 'company_name')}${field(t('auth.register.licenseNumber'), 'license_number')}
        <div class="field span2"><label for="register-certified_products">${t('auth.register.certifiedProducts')}</label><input class="input" id="register-certified_products" name="certified_products_text" value="${value('certified_products_text')}" placeholder="Fertilizer, Seed, Nutrient" />
        <div class="certified-tags" data-certified-tags>${String(draft().certified_products_text || '')
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean)
          .map((tag) => `<span class="tag created">${esc(tag)}</span>`)
          .join('')}</div>
        <small>${t('auth.register.productsHint')}</small></div></div>`;
    case 'transporter':
      return `<div class="form-grid">${field(t('auth.register.vehicleNumber'), 'vehicle_number', 'text', true, 'placeholder="MH-12-AB-1234" autocapitalize="characters"')}
        ${field(t('auth.register.vehicleType'), 'vehicle_type', 'text', true, 'placeholder="Truck · 10T"')}
        ${field(t('auth.register.driverName'), 'driver_name')}</div>`;
    case 'factory':
      return `<div class="form-grid">${field(t('auth.register.factoryName'), 'factory_name')}${field(t('auth.register.licenseNumber'), 'license_number')}
        ${field(t('auth.register.capacity'), 'capacity', 'number', true, 'min="0.1" step="0.1"')}</div>`;
    default:
      return '';
  }
}

function detailsStep() {
  return `<div class="register-step-content"><h2>${t('auth.register.roleDetails', { role: esc(t(`role.${draft().role}`) || t('auth.register.account')) })}</h2>
    ${roleFields()}
    <div class="field document-field"><label for="register-documents">${t('auth.register.uploadDocument')} · ${t(DOCUMENT_LABEL[draft().role])}</label>
      <input class="input" id="register-documents" name="documents" type="file" accept="image/*,.pdf" multiple />
      <small data-document-names>${(draft().documents || []).map((file) => esc(typeof file === 'string' ? file : file.name)).join(', ') || t('auth.register.documentOptional')}</small>
    </div>
    <div class="register-actions"><button class="btn btn-ghost" type="button" data-action="register-back">${t('auth.register.back')}</button><button class="btn btn-primary" type="submit">${icon('send')}${t('auth.register.submit')}</button></div>
  </div>`;
}

export function renderRegister() {
  const step = state.registerStep || 1;
  const steps = [
    t('auth.register.roleTitle'),
    t('auth.register.detailsTitle'),
    t('auth.register.organization'),
  ];
  return `<div class="auth-wrap register-wrap"><div class="auth-card register-card">${languageSwitcher()}
    <div class="side-brand">${brandMark()}<div><div class="brand-name">Srot Chain</div><div class="brand-sub">Supply-chain trust</div></div></div>
    <h1>${t('auth.register.title')}</h1>
    <div class="register-progress" aria-label="Registration step ${step} of 3">${steps
      .map(
        (label, index) =>
          `<span class="${index + 1 === step ? 'current' : index + 1 < step ? 'complete' : ''}"><b>${index + 1}</b>${esc(label)}</span>`,
      )
      .join('')}</div>
    <form data-form="register" novalidate>
      ${step === 1 ? roleStep() : step === 2 ? commonStep() : detailsStep()}
    </form>
    <a class="auth-verify-link" href="#" data-action="open-verify">${t('auth.login.verify')}</a>
    <p class="auth-links">${t('auth.register.already')} <button type="button" class="text-button" data-action="auth-login">${t('auth.register.signIn')}</button></p>
  </div></div>`;
}

export function renderRegistrationReceived() {
  return `<div class="auth-wrap"><div class="auth-card registration-received">${languageSwitcher()}
    ${icon('circle-check')}<h1>${t('auth.register.received')}</h1>
    <p>${t('auth.register.waiting')}</p>
    ${state.registrationMessage ? `<small>${esc(state.registrationMessage)}</small>` : ''}
    <button class="btn btn-primary" type="button" data-action="auth-login">${t('auth.register.signIn')}</button>
  </div></div>`;
}
