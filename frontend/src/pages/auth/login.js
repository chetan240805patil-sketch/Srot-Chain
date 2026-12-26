import { CHAIN } from '../../config/chain.js';
import { state } from '../../state.js';
import { icon, refreshIcons } from '../../utils/dom.js';
import { esc } from '../../utils/format.js';
import { USE_MOCK } from '../../services/api.js';
import { brandMark } from '../../components/brandMark.js';
import { languageSwitcher } from '../../components/languageSwitcher.js';
import { t } from '../../i18n/index.js';
import { verifyButton } from '../../components/verifyButton.js';
import { themeToggle } from '../../components/themeToggle.js';
import { DEMO_ACCOUNTS, DEMO_ENABLED } from '../../config/demo.js';

const DEMO_ROLES = [
  ['farmer', 'sprout'],
  ['distributor', 'warehouse'],
  ['transporter', 'truck'],
  ['factory', 'factory'],
  ['admin', 'shield-check'],
];

function demoLoginButtons() {
  if (!DEMO_ENABLED) return '';
  return `<div class="demo-login-shortcuts" role="group" aria-label="Quick demo login">
    <span class="demo-login-label">Quick demo login</span>
    <div class="demo-login-buttons">${DEMO_ROLES.map(([role, iconName]) => {
      const loading = state.demoLoginRole === role;
      const account = DEMO_ACCOUNTS[role];
      const label = account?.label || role[0].toUpperCase() + role.slice(1);
      return `<button type="button" class="demo-login-button role-${esc(role)}" data-demo-login="${esc(role)}" aria-label="Log in as demo ${esc(label)}" title="${esc(account?.email || '')}" ${state.requestInFlight || (state.demoLoginRole && !loading) ? 'disabled' : ''} ${loading ? 'aria-busy="true"' : ''}>
        <span class="demo-login-icon">${loading ? '<span class="spinner" aria-hidden="true"></span>' : icon(iconName)}</span>
        <span>${esc(label)}</span>
      </button>`;
    }).join('')}</div>
  </div>`;
}

const MOBILE_SLIDES = [
  { type: 'welcome', icon: 'sprout', title: 'Every handoff, traceable & tamper-resistant.', text: 'FARM-TO-FACTORY', eyebrow: true },
  { type: 'feature', icon: 'qr-code', title: 'QR checkpoint scanning', text: 'Pickup, transit & delivery, scanned and GPS-stamped.' },
  { type: 'feature', icon: 'triangle-alert', title: 'Auto mismatch flagging', text: 'Received vs declared quantity beyond 5% opens a dispute.' },
  { type: 'feature', icon: 'shield-check', title: 'On-chain immutability', text: CHAIN.simulated ? 'Records are simulated on Polygon Amoy.' : 'Immutable records secured on Polygon Amoy.' },
];

function rolePicker() {
  return `<div class="mobile-role-picker" role="radiogroup" aria-label="Choose a role">${DEMO_ROLES.map(([role, iconName]) => {
    const selected = state.roleSel === role;
    return `<button type="button" class="mobile-role-card role-${esc(role)}${selected ? ' selected' : ''}" role="radio" aria-checked="${selected}" data-mobile-role="${esc(role)}"><span class="mobile-role-icon">${icon(iconName)}</span><span class="mobile-role-copy"><b>${esc(t(`role.${role}`))}</b><small>${esc({ farmer: 'Grow & ship produce', distributor: 'Supply seeds & inputs', transporter: 'Move & scan checkpoints', factory: 'Receive & grade produce', admin: 'Approve & resolve' }[role])}</small></span>${selected ? `<span class="role-check">${icon('check')}</span>` : ''}</button>`;
  }).join('')}</div>`;
}

export function renderLogin() {
  const notice = state.authNotice
    ? `<div class="auth-notice ${state.authNotice.type === 'rejected' ? 'rejected' : ''}" role="alert">${icon(state.authNotice.type === 'rejected' ? 'circle-x' : 'clock-3')}<span><b>${t(state.authNotice.type === 'rejected' ? 'auth.login.rejectedNotice' : 'auth.login.pendingNotice')}</b> · ${esc(state.authNotice.message)}</span></div>`
    : '';
  const loginError = state.loginError ? `<div class="auth-inline-error" role="alert">${icon('circle-x')}<span>${esc(state.loginError)}</span></div>` : '';
  const slides = MOBILE_SLIDES.map((slide, index) => slide.eyebrow
    ? `<article class="mobile-login-slide mobile-welcome-slide" role="group" aria-roledescription="slide" aria-label="${index + 1} of 4: Welcome"><div class="mobile-slide-brand">${brandMark()}<div><b>Srot Chain</b><small>SUPPLY-CHAIN TRUST</small></div></div><div class="mobile-slide-copy"><p>FARM-TO-FACTORY</p><h1>${esc(slide.title)}</h1></div></article>`
    : `<article class="mobile-login-slide mobile-feature-slide" role="group" aria-roledescription="slide" aria-label="${index + 1} of 4: ${esc(slide.title)}"><div class="mobile-feature-icon">${icon(slide.icon)}</div><div class="mobile-slide-copy"><p>${index === 1 ? 'TRACEABILITY' : index === 2 ? 'QUALITY' : CHAIN.simulated ? 'POLYGON AMOY · SIMULATED' : 'POLYGON AMOY · LIVE'}</p><h1>${esc(slide.title)}</h1><span>${esc(slide.text)}</span></div></article>`).join('');

  return `<main class="auth-page">
    <section class="auth-mobile-login" aria-label="Srot Chain mobile welcome">
      <div class="mobile-login-glow" aria-hidden="true"></div>
      <div class="mobile-login-chrome">${themeToggle({ className: 'mobile-theme-toggle' })}<button type="button" class="mobile-skip" data-mobile-action="open-sheet">Skip</button></div>
      <div class="mobile-login-track" role="region" aria-roledescription="carousel" aria-label="Srot Chain introduction" tabindex="0">${slides}</div>
      <div class="mobile-login-footer"><div class="mobile-login-dots" role="group" aria-label="Choose introduction slide">${MOBILE_SLIDES.map((slide, index) => `<button type="button" class="mobile-login-dot${index === 0 ? ' active' : ''}" data-mobile-slide="${index}" aria-label="Go to slide ${index + 1}: ${esc(slide.type === 'welcome' ? 'Welcome' : slide.title)}" aria-current="${index === 0 ? 'true' : 'false'}"></button>`).join('')}</div><button type="button" class="mobile-next" data-mobile-action="next">${icon('arrow-right')}<span>Next</span></button></div>
      <div class="mobile-sheet-backdrop" data-mobile-action="close-sheet" aria-hidden="true"></div>
      <section class="mobile-auth-sheet auth-card" role="dialog" aria-modal="true" aria-labelledby="mobile-signin-title" aria-hidden="true">
        <div class="mobile-sheet-drag" data-mobile-drag><span></span></div>
        <h2 id="mobile-signin-title">Sign in</h2>
        <p>${USE_MOCK ? 'Choose a demo role to explore its workspace. No backend required.' : 'Sign in to your workspace.'}</p>${notice}${loginError}
        <form data-form="login">
          ${DEMO_ENABLED ? rolePicker() : ''}
          <div class="field"><label for="mobile-login-email">Email</label><input class="input" id="mobile-login-email" type="email" name="email" autocomplete="username" required value="${esc(state.loginEmail)}" /></div>
          <div class="field"><label for="mobile-login-password">Password</label><div class="mobile-password-control"><input class="input" id="mobile-login-password" type="password" name="password" autocomplete="current-password" required value="${esc(state.loginPassword)}" /><button type="button" class="mobile-password-toggle" data-mobile-password-toggle aria-label="Show password">${icon('eye')}</button></div></div>
          <button type="submit" class="btn btn-primary login-submit">${icon('log-in')}<span>${t('auth.login.submit')}</span></button>${DEMO_ENABLED ? demoLoginButtons() : ''}
        </form>
        <div class="mobile-auth-verify">${verifyButton({ className: 'btn btn-soft auth-verify-button' })}</div>
        <div class="brand-foot">Polygon Amoy${CHAIN.simulated ? ' · Simulated' : ' · Live'}</div>
      </section>
    </section>

    <section class="auth-hero" aria-label="Srot Chain overview">
      <div class="hero-brand">${brandMark()}<div><div class="brand-name">Srot Chain</div><div class="brand-sub">SUPPLY-CHAIN TRUST</div></div></div>
      <div class="hero-content"><p class="hero-eyebrow">FARM-TO-FACTORY</p><h1>Every handoff, traceable &amp; tamper-resistant.</h1><p class="hero-copy">From seeds in the field to grain at the gate — Srot Chain logs every quantity, quality and payment as an immutable, timestamped, on-chain record. No middleman can rewrite the story.</p><div class="hero-features"><div class="hero-feature"><span>${icon('qr-code')}</span><div><b>QR checkpoint scanning</b><small>Pickup, transit &amp; delivery, scanned and GPS-stamped.</small></div></div><div class="hero-feature"><span>${icon('triangle-alert')}</span><div><b>Auto mismatch flagging</b><small>Received vs declared quantity beyond 5% opens a dispute.</small></div></div><div class="hero-feature"><span>${icon('shield-check')}</span><div><b>On-chain immutability</b><small>${CHAIN.simulated ? 'In mock mode, records are simulated.' : 'Records are secured as blockchain transactions.'}</small></div></div></div></div>
    </section>
    <section class="auth-panel" aria-label="Sign in">
      <div class="auth-card auth-card-wide">
        <div class="auth-page-controls">${languageSwitcher()}${themeToggle()}</div>
        <div class="side-brand">${brandMark()}<div><div class="brand-name">Srot Chain</div><div class="brand-sub">Supply-chain trust</div></div></div>
        <h1>${t('auth.login.title')}</h1><p>${USE_MOCK ? 'Choose a demo role to explore its workspace. No backend required.' : 'Sign in to your workspace.'}</p>${notice}${loginError}
        <form data-form="login"><div class="field"><label for="login-email">${t('auth.login.email')}</label><input class="input" id="login-email" type="email" name="email" autocomplete="username" required value="${esc(state.loginEmail)}" /></div><div class="field"><label for="login-password">${t('auth.login.password')}</label><input class="input" id="login-password" type="password" name="password" autocomplete="current-password" required value="${esc(state.loginPassword)}" /></div><button type="submit" class="btn btn-primary login-submit">${icon('log-in')}<span>${t('auth.login.submit')}</span></button>${DEMO_ENABLED ? demoLoginButtons() : ''}</form>
        <p class="auth-links">${t('auth.login.new')} <button type="button" class="text-button" data-action="auth-register">${t('auth.login.register')}</button></p><div class="auth-verify-link">${verifyButton({ className: 'btn btn-soft auth-verify-button' })}</div><div class="brand-foot">Polygon Amoy${CHAIN.simulated ? ' · Simulated' : ' · Live'}</div>
      </div>
    </section>
  </main>`;
}

export function initMobileLogin(root = document) {
  const mobile = root.querySelector('.auth-mobile-login');
  if (!mobile || mobile.dataset.mobileLoginReady === 'true') return;
  mobile.dataset.mobileLoginReady = 'true';
  const track = mobile.querySelector('.mobile-login-track');
  const dots = [...mobile.querySelectorAll('.mobile-login-dot')];
  const next = mobile.querySelector('.mobile-next');
  const sheet = mobile.querySelector('.mobile-auth-sheet');
  const backdrop = mobile.querySelector('.mobile-sheet-backdrop');
  let sheetTrigger = null;

  const syncInputs = (source) => {
    const name = source.name;
    if (name === 'email') state.loginEmail = source.value;
    if (name === 'password') state.loginPassword = source.value;
    root.querySelectorAll('form[data-form="login"] input[name="' + name + '"]').forEach((input) => { if (input !== source) input.value = source.value; });
  };
  root.querySelectorAll('form[data-form="login"] input').forEach((input) => {
    input.addEventListener('input', () => syncInputs(input));
    if (input.name === 'email') input.value = state.loginEmail;
    if (input.name === 'password') input.value = state.loginPassword;
  });

  const setSlide = (index, behavior = 'smooth') => {
    const safeIndex = Math.max(0, Math.min(3, index));
    state.loginSlide = safeIndex;
    track.scrollTo({ left: track.clientWidth * safeIndex, behavior });
  };
  const updateSlide = () => {
    const index = Math.max(0, Math.min(3, Math.round(track.scrollLeft / Math.max(track.clientWidth, 1))));
    state.loginSlide = index;
    dots.forEach((dot, dotIndex) => {
      dot.classList.toggle('active', dotIndex === index);
      dot.setAttribute('aria-current', dotIndex === index ? 'true' : 'false');
    });
    if (next) {
      next.querySelector('span').textContent = index === 3 ? 'Get started' : 'Next';
      next.setAttribute('aria-label', index === 3 ? 'Get started and open sign in' : 'Next slide');
    }
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      [...track.querySelectorAll('.mobile-login-slide')].forEach((slide, slideIndex) => {
        const distance = slideIndex - index;
        const copy = slide.querySelector('.mobile-slide-copy');
        const featureIcon = slide.querySelector('.mobile-feature-icon');
        if (copy) copy.style.transform = `translateX(${distance * 10}px)`;
        if (featureIcon) featureIcon.style.transform = `translateX(${-distance * 14}px)`;
        slide.style.opacity = String(Math.max(0.55, 1 - Math.abs(distance) * 0.25));
      });
    }
  };

  dots.forEach((dot) => dot.addEventListener('click', () => setSlide(Number(dot.dataset.mobileSlide))));
  track.addEventListener('scroll', updateSlide, { passive: true });
  track.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); setSlide(state.loginSlide + 1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); setSlide(state.loginSlide - 1); }
  });

  const openSheet = (trigger = document.activeElement) => {
    sheetTrigger = trigger;
    state.loginSheetOpen = true;
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
    backdrop.classList.add('open');
    document.body.classList.add('mobile-sheet-open');
    requestAnimationFrame(() => sheet.querySelector('button:not([disabled]), input:not([disabled])')?.focus({ preventScroll: true }));
  };
  const closeSheet = () => {
    state.loginSheetOpen = false;
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
    backdrop.classList.remove('open');
    document.body.classList.remove('mobile-sheet-open');
    if (sheetTrigger?.isConnected) sheetTrigger.focus({ preventScroll: true });
  };

  mobile.querySelectorAll('[data-mobile-action="open-sheet"]').forEach((button) => button.addEventListener('click', () => openSheet(button)));
  mobile.querySelectorAll('[data-mobile-action="next"]').forEach((button) => button.addEventListener('click', () => state.loginSlide >= 3 ? openSheet(button) : setSlide(state.loginSlide + 1)));
  backdrop.addEventListener('click', closeSheet);

  if (DEMO_ENABLED) {
    sheet.querySelectorAll('[data-mobile-role]').forEach((button) => {
      button.addEventListener('click', () => {
        state.roleSel = button.dataset.mobileRole;
        sheet.querySelectorAll('[data-mobile-role]').forEach((roleButton) => {
          const selected = roleButton === button;
          roleButton.classList.toggle('selected', selected);
          roleButton.setAttribute('aria-checked', String(selected));
          roleButton.querySelector('.role-check')?.remove();
        });
        button.insertAdjacentHTML('beforeend', `<span class="role-check">${icon('check')}</span>`);
        const account = DEMO_ACCOUNTS[button.dataset.mobileRole];
        state.loginEmail = account?.email || '';
        state.loginPassword = account?.password || '';
        const emailInput = sheet.querySelector('input[name="email"]');
        const passwordInput = sheet.querySelector('input[name="password"]');
        emailInput.value = state.loginEmail;
        passwordInput.value = state.loginPassword;
        syncInputs(emailInput);
        syncInputs(passwordInput);
      });
    });
  }

  if (DEMO_ENABLED) {
    root.querySelectorAll('[data-demo-login]').forEach((button) => {
      button.addEventListener('click', () => {
        if (state.requestInFlight || state.demoLoginRole) return;
        const role = button.dataset.demoLogin;
        state.demoLoginRole = role;
        state.loginError = null;
        const buttons = [...root.querySelectorAll('[data-demo-login]')];
        buttons.forEach((item) => {
          item.disabled = true;
          if (item === button) {
            item.setAttribute('aria-busy', 'true');
            item.querySelector('.demo-login-icon').innerHTML = '<span class="spinner" aria-hidden="true"></span>';
          }
        });
        const form =
          button.closest('form[data-form="login"]') || root.querySelector('form[data-form="login"]');
        if (!form) {
          state.demoLoginRole = null;
          buttons.forEach((item) => {
            item.disabled = false;
            item.removeAttribute('aria-busy');
            const iconName = DEMO_ROLES.find(([itemRole]) => itemRole === item.dataset.demoLogin)?.[1];
            const iconContainer = item.querySelector('.demo-login-icon');
            if (iconContainer) iconContainer.innerHTML = icon(iconName);
          });
          refreshIcons(root);
          return;
        }
        const account = DEMO_ACCOUNTS[role];
        form.elements.email.value = account?.email || '';
        form.elements.password.value = account?.password || '';
        state.loginEmail = account?.email || '';
        state.loginPassword = account?.password || '';
        form.requestSubmit();
      });
    });
  }

  const passwordButton = sheet.querySelector('[data-mobile-password-toggle]');
  passwordButton?.addEventListener('click', () => {
    const password = sheet.querySelector('input[name="password"]');
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    passwordButton.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    passwordButton.innerHTML = icon(show ? 'eye-off' : 'eye');
  });

  let dragStart = 0;
  let dragging = false;
  const dragHandle = sheet.querySelector('[data-mobile-drag]');
  dragHandle?.addEventListener('pointerdown', (event) => {
    dragging = true;
    dragStart = event.clientY;
    dragHandle.setPointerCapture(event.pointerId);
  });
  dragHandle?.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    const distance = Math.max(0, event.clientY - dragStart);
    sheet.style.transform = `translateY(${distance}px)`;
  });
  dragHandle?.addEventListener('pointerup', (event) => {
    if (!dragging) return;
    dragging = false;
    const distance = Math.max(0, event.clientY - dragStart);
    sheet.style.transform = '';
    if (distance > 80) closeSheet();
  });

  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && state.loginSheetOpen) closeSheet(); });
  if (state.loginSheetOpen) openSheet(mobile.querySelector('.mobile-next'));
  updateSlide();
  requestAnimationFrame(() => setSlide(state.loginSlide, 'auto'));
}
