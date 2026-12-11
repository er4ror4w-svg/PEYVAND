/**
 * PG-02: Authentication Page Controller (Login & Public Researcher Registration)
 * Enforces email validation, password rules, confirm password match, duplicate prevention,
 * Duotone password visibility toggles, Simulated Forgot Password modal, Terms modal,
 * theme & language switching, and role-based redirects.
 */

import { StorageService } from '../core/storage.js';
import { SessionService } from '../core/session.js';
import { AuthService } from '../services/authService.js';
import { ThemeService } from '../core/theme.js';
import { I18n } from '../core/i18n.js';
import { Toast, Modal } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { ROLES, resolvePath } from '../config/constants.js';
import { getQueryParam, escapeHtml } from '../utils/helpers.js';
import { clearFormErrors, showFieldError, isValidEmail, isValidPassword } from '../utils/validation.js';

(async function init() {
ThemeService.init();
I18n.init();

const themeBtn = document.getElementById('auth-theme-toggle');
const langBtn = document.getElementById('auth-lang-toggle');
const infoIconSlot = document.getElementById('auth-info-icon');
if (infoIconSlot) infoIconSlot.innerHTML = pvIcon('info', 18);

const syncTopControls = () => {
  if (themeBtn) themeBtn.innerHTML = pvIcon(ThemeService.isDark() ? 'sun' : 'moon', 18);
  if (langBtn) langBtn.textContent = I18n.t('lang_toggle_label');
  const demoLbl = document.getElementById('demo-quick-label');
  if (demoLbl) {
    demoLbl.textContent = I18n.pick('ورود سریع با حساب‌های آزمایشی:', 'Quick fill demo accounts:');
  }
};
syncTopControls();

if (themeBtn) {
  themeBtn.addEventListener('click', () => {
    const next = ThemeService.toggle();
    syncTopControls();
    Toast.info(I18n.t(next === 'dark' ? 'toast_theme_dark' : 'toast_theme_light'));
  });
}

if (langBtn) {
  langBtn.addEventListener('click', () => {
    I18n.toggle();
    syncTopControls();
    Toast.info(I18n.t('toast_lang_changed'));
  });
}

// Show / Hide Password toggles with Duotone SVG
document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
  btn.innerHTML = pvIcon('eye', 18);
  btn.addEventListener('click', () => {
    const target = document.getElementById(btn.dataset.togglePw);
    if (!target) return;
    const isPassword = target.type === 'password';
    target.type = isPassword ? 'text' : 'password';
    btn.style.color = isPassword ? 'var(--pv-primary)' : '';
  });
});

// Simulated Forgot Password Modal
const forgotBtn = document.getElementById('forgot-password-btn');
if (forgotBtn) {
  forgotBtn.addEventListener('click', () => {
    Modal.open({
      title: I18n.pick('بازیابی رمز عبور (شبیه‌سازی Frontend)', 'Reset Password (Frontend Simulation)'),
      bodyHtml: `
        <p class="text-sm text-muted mb-3">${escapeHtml(
          I18n.pick(
            'ایمیل دانشگاهی ثبت‌شده خود را وارد کنید. در نسخه فاز دوم، ارسال لینک بازیابی به‌صورت سمت کاربر شبیه‌سازی می‌شود.',
            'Enter your registered academic email. In Phase 2, password recovery is simulated client-side.'
          )
        )}</p>
        <div class="pv-form-group mb-0">
          <label class="pv-label" for="forgot-email">${escapeHtml(I18n.pick('ایمیل حساب کاربری', 'Account Email'))}</label>
          <input type="email" id="forgot-email" class="pv-input" placeholder="sara.ahmadi@peyvand.edu.ir">
        </div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="forgot-cancel">${escapeHtml(I18n.t('btn_cancel'))}</button>
        <button type="button" class="pv-btn pv-btn-primary" id="forgot-send">${escapeHtml(I18n.pick('ارسال لینک بازیابی', 'Send Reset Link'))}</button>
      `,
      onMount(overlay) {
        overlay.querySelector('#forgot-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#forgot-send').addEventListener('click', () => {
          const email = overlay.querySelector('#forgot-email').value.trim();
          if (!isValidEmail(email)) {
            Toast.warning(I18n.pick('لطفاً یک ایمیل معتبر وارد کنید.', 'Please enter a valid email address.'));
            return;
          }
          Modal.close();
          Toast.success(
            I18n.pick(
              `لینک بازیابی رمز عبور (شبیه‌سازی‌شده) برای ${email} ثبت شد.`,
              `Simulated password reset link queued for ${email}.`
            )
          );
        });
      }
    });
  });
}

// Terms & Academic Rules Modal
const termsBtn = document.getElementById('terms-modal-btn');
if (termsBtn) {
  termsBtn.addEventListener('click', () => {
    Modal.open({
      title: I18n.pick('قوانین و حریم پژوهشی سامانه پیوند', 'PEYVAND Academic Terms & Privacy'),
      bodyHtml: `
        <div class="d-flex flex-column gap-2 text-sm">
          <p class="mb-1"><strong>۱. مالکیت علمی و اشتراک‌گذاری:</strong> ${escapeHtml(
            I18n.pick(
              'مالکیت هر مقاله ثبت‌شده متعلق به پژوهشگر ثبت‌کننده است و دسترسی سایرین صرفاً با اشتراک‌گذاری صریح و قابل لغو برقرار می‌شود.',
              'Each paper belongs to its creator; access is granted strictly via explicit, revocable shares.'
            )
          )}</p>
          <p class="mb-1"><strong>۲. محرمانگی یادداشت‌های خصوصی (BR-07):</strong> ${escapeHtml(
            I18n.pick(
              'یادداشت‌های خصوصی هر کاربر حتی پس از اشتراک‌گذاری مقاله فقط برای خود او قابل مشاهده و ویرایش است.',
              'Private notes remain strictly visible only to their author even when a paper is shared.'
            )
          )}</p>
          <p class="mb-0"><strong>۳. دامنه فاز دوم:</strong> ${escapeHtml(
            I18n.pick(
              'تمامی داده‌ها در فاز دوم به‌صورت محلی (JSON + LocalStorage) ذخیره می‌شوند و از این نسخه برای ارزیابی رابط و تجربه کاربری استفاده می‌گردد.',
              'All Phase 2 data is stored locally (JSON + LocalStorage) for frontend evaluation.'
            )
          )}</p>
        </div>
      `,
      footerHtml: `<button type="button" class="pv-btn pv-btn-primary" id="terms-ok">${escapeHtml(I18n.pick('متوجه شدم', 'Understood'))}</button>`,
      onMount(overlay) {
        overlay.querySelector('#terms-ok').addEventListener('click', () => Modal.close());
      }
    });
  });
}

await StorageService.init();

// Redirect if already signed in
const existingUser = SessionService.getCurrentUser();
if (existingUser) {
  window.location.href = resolvePath(
    existingUser.role === ROLES.ADMIN ? 'pages/admin/dashboard.html' : 'pages/researcher/dashboard.html'
  );
}

const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const alertBox = document.getElementById('auth-alert');

function showAlert(msg) {
  alertBox.textContent = msg;
  alertBox.classList.remove('hidden');
}

function hideAlert() {
  alertBox.classList.add('hidden');
  alertBox.textContent = '';
}

function switchTab(mode) {
  hideAlert();
  clearFormErrors(loginForm);
  clearFormErrors(registerForm);
  const isRegister = mode === 'register';
  tabLogin.classList.toggle('active', !isRegister);
  tabRegister.classList.toggle('active', isRegister);
  tabLogin.setAttribute('aria-selected', String(!isRegister));
  tabRegister.setAttribute('aria-selected', String(isRegister));
  loginForm.classList.toggle('hidden', isRegister);
  registerForm.classList.toggle('hidden', !isRegister);
}

tabLogin.addEventListener('click', () => switchTab('login'));
tabRegister.addEventListener('click', () => switchTab('register'));

if (getQueryParam('mode') === 'register') {
  switchTab('register');
}

// Demo quick-fill buttons
document.querySelectorAll('[data-fill-email]').forEach((btn) => {
  btn.addEventListener('click', () => {
    switchTab('login');
    document.getElementById('login-email').value = btn.dataset.fillEmail;
    document.getElementById('login-password').value = btn.dataset.fillPw;
    hideAlert();
  });
});

// Login submit
loginForm.addEventListener('submit', (e) => {
  e.preventDefault();
  hideAlert();
  clearFormErrors(loginForm);

  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;

  let valid = true;
  if (!email) {
    showFieldError('login-email', I18n.pick('وارد کردن ایمیل الزامی است.', 'Email is required.'));
    valid = false;
  } else if (!isValidEmail(email)) {
    showFieldError('login-email', I18n.pick('فرمت ایمیل معتبر نیست.', 'Invalid email format.'));
    valid = false;
  }
  if (!password) {
    showFieldError('login-password', I18n.pick('وارد کردن رمز عبور الزامی است.', 'Password is required.'));
    valid = false;
  }
  if (!valid) return;

  const res = AuthService.login(email, password);
  if (!res.ok) {
    showAlert(res.error);
    Toast.error(res.error);
    return;
  }

  Toast.success(I18n.pick(`خوش آمدید، ${res.user.full_name}`, `Welcome, ${res.user.full_name}`));
  setTimeout(() => {
    window.location.href = resolvePath(
      res.user.role === ROLES.ADMIN ? 'pages/admin/dashboard.html' : 'pages/researcher/dashboard.html'
    );
  }, 250);
});

// Register submit (strictly assigns USER role)
registerForm.addEventListener('submit', (e) => {
  e.preventDefault();
  hideAlert();
  clearFormErrors(registerForm);

  const fullName = document.getElementById('reg-fullname').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const confirmPw = document.getElementById('reg-confirm').value;
  const termsEl = document.getElementById('reg-terms');

  let valid = true;
  if (!fullName || fullName.length < 3) {
    showFieldError('reg-fullname', I18n.pick('نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد.', 'Full name must be at least 3 characters.'));
    valid = false;
  }
  if (!email || !isValidEmail(email)) {
    showFieldError('reg-email', I18n.pick('لطفاً یک ایمیل معتبر وارد کنید.', 'Please enter a valid email address.'));
    valid = false;
  }
  if (!isValidPassword(password)) {
    showFieldError('reg-password', I18n.pick('رمز عبور باید حداقل ۸ کاراکتر و شامل حرف و عدد باشد.', 'Password must be at least 8 characters with letters and numbers.'));
    valid = false;
  }
  if (password !== confirmPw) {
    showFieldError('reg-confirm', I18n.pick('رمز عبور و تکرار آن مطابقت ندارند.', 'Passwords do not match.'));
    valid = false;
  }
  if (termsEl && !termsEl.checked) {
    showAlert(I18n.pick('پذیرش قوانین و مقررات سامانه الزامی است.', 'You must accept the academic terms.'));
    valid = false;
  }
  if (!valid) return;

  const res = AuthService.register({ fullName, email, password, confirmPassword: confirmPw });
  if (!res.ok) {
    showAlert(res.error);
    Toast.error(res.error);
    return;
  }

  Toast.success(I18n.pick('ثبت‌نام با موفقیت انجام شد! در حال ورود به داشبورد...', 'Account created! Redirecting to dashboard...'));
  setTimeout(() => {
    window.location.href = resolvePath('pages/researcher/dashboard.html');
  }, 300);
});

})();
