/**
 * PG-02: Authentication Page Controller (Login & Public Researcher Registration)
 * Supports email or @username login, separate first/last name + unique username registration,
 * controlled Phase 2 demo accounts (Super Admin, Admin, Researcher, User),
 * logout notice banner, and RBAC-aware post-login redirect.
 */

import { StorageService } from '../core/storage.js';
import { SessionService } from '../core/session.js';
import { PermissionService } from '../core/permissions.js';
import { AuthService } from '../services/authService.js';
import { ThemeService } from '../core/theme.js';
import { I18n } from '../core/i18n.js';
import { Toast, Modal } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { resolvePath } from '../config/constants.js';
import { getQueryParam, escapeHtml } from '../utils/helpers.js';
import { clearFormErrors, showFieldError, isValidEmail, isStrongPassword } from '../utils/validation.js';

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

  // Show / Hide Password toggles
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
            Toast.success(I18n.pick(`لینک بازیابی رمز عبور (شبیه‌سازی‌شده) برای ${email} ثبت شد.`, `Simulated reset link queued for ${email}.`));
          });
        }
      });
    });
  }

  // Terms modal
  const termsBtn = document.getElementById('terms-modal-btn');
  if (termsBtn) {
    termsBtn.addEventListener('click', () => {
      Modal.open({
        title: I18n.pick('قوانین و حریم پژوهشی سامانه پیوند', 'PEYVAND Academic Terms & Privacy'),
        bodyHtml: `
          <div class="d-flex flex-column gap-2 text-sm">
            <p class="mb-1"><strong>۱. مالکیت علمی و اشتراک‌گذاری (BR-01, BR-03):</strong> مالکیت هر مقاله ثبت‌شده متعلق به پژوهشگر ثبت‌کننده است و دسترسی سایرین صرفاً با اشتراک‌گذاری صریح و قابل لغو برقرار می‌شود.</p>
            <p class="mb-1"><strong>۲. محرمانگی یادداشت‌های خصوصی (BR-04, BR-12):</strong> یادداشت‌های خصوصی هر کاربر حتی پس از اشتراک‌گذاری مقاله فقط برای خود او قابل مشاهده و ویرایش است و هیچ مدیر یا کاربری به آن دسترسی ندارد.</p>
            <p class="mb-0"><strong>۳. مرزبندی فاز دوم و سوم:</strong> مدیریت نشست و مجوزها در فاز دوم برای آزمایش Frontend در LocalStorage شبیه‌سازی شده است و در فاز Backend به‌صورت سرورمحور و امن پیاده‌سازی خواهد شد.</p>
          </div>
        `,
        footerHtml: `<button type="button" class="pv-btn pv-btn-primary" id="terms-ok">متوجه شدم</button>`,
        onMount(overlay) {
          overlay.querySelector('#terms-ok').addEventListener('click', () => Modal.close());
        }
      });
    });
  }

  await StorageService.init();

  function getLandingDestination(user) {
    return resolvePath(
      PermissionService.canAccessAdminPanel(user) ? 'pages/admin/dashboard.html' : 'pages/researcher/dashboard.html'
    );
  }

  // Redirect if already signed in
  const existingUser = SessionService.getCurrentUser();
  if (existingUser) {
    window.location.replace(getLandingDestination(existingUser));
    return;
  }

  const logoutNotice = document.getElementById('auth-logout-notice');
  if (logoutNotice && getQueryParam('logged_out') === '1') {
    logoutNotice.classList.remove('hidden');
  }

  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const alertBox = document.getElementById('auth-alert');

  function showAlert(msg) {
    if (!alertBox) return;
    alertBox.textContent = msg;
    alertBox.classList.remove('hidden');
  }
  function hideAlert() {
    if (!alertBox) return;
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
      if (logoutNotice) logoutNotice.classList.add('hidden');
    });
  });

  // Login submit (supports email OR @username)
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    hideAlert();
    if (logoutNotice) logoutNotice.classList.add('hidden');
    clearFormErrors(loginForm);

    const identifier = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    let valid = true;
    if (!identifier) {
      showFieldError('login-email', 'وارد کردن ایمیل یا نام کاربری الزامی است.');
      valid = false;
    } else if (identifier.includes('@') && !identifier.startsWith('@') && !isValidEmail(identifier)) {
      showFieldError('login-email', 'فرمت ایمیل معتبر نیست.');
      valid = false;
    }
    if (!password) {
      showFieldError('login-password', 'وارد کردن رمز عبور الزامی است.');
      valid = false;
    }
    if (!valid) return;

    const res = AuthService.login(identifier, password);
    if (!res.ok) {
      showAlert(res.error);
      Toast.error(res.error);
      return;
    }

    Toast.success(I18n.pick(`خوش آمدید، ${res.user.full_name}`, `Welcome, ${res.user.full_name}`));
    setTimeout(() => {
      window.location.replace(getLandingDestination(res.user));
    }, 220);
  });

  // Register submit (strictly assigns USER role + unique username)
  registerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    hideAlert();
    clearFormErrors(registerForm);

    const firstName = (document.getElementById('reg-firstname')?.value || '').trim();
    const lastName = (document.getElementById('reg-lastname')?.value || '').trim();
    const username = (document.getElementById('reg-username')?.value || '').trim();
    const email = (document.getElementById('reg-email')?.value || '').trim();
    const password = document.getElementById('reg-password')?.value || '';
    const confirmPw = document.getElementById('reg-confirm')?.value || '';
    const termsEl = document.getElementById('reg-terms');

    let valid = true;
    if (firstName.length < 2) {
      showFieldError('reg-firstname', 'نام باید حداقل ۲ کاراکتر باشد.');
      valid = false;
    }
    if (lastName.length < 2) {
      showFieldError('reg-lastname', 'نام خانوادگی باید حداقل ۲ کاراکتر باشد.');
      valid = false;
    }
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(username.replace(/^@/, ''))) {
      showFieldError('reg-username', 'نام کاربری باید ۳ تا ۳۰ کاراکتر (حروف انگلیسی، عدد و _) باشد.');
      valid = false;
    }
    if (!isValidEmail(email)) {
      showFieldError('reg-email', 'فرمت ایمیل معتبر نیست.');
      valid = false;
    }
    if (!isStrongPassword(password)) {
      showFieldError('reg-password', 'رمز عبور باید حداقل ۸ کاراکتر و شامل حروف انگلیسی و عدد باشد.');
      valid = false;
    }
    if (password !== confirmPw) {
      showFieldError('reg-confirm', 'رمز عبور و تکرار آن یکسان نیستند.');
      valid = false;
    }
    if (termsEl && !termsEl.checked) {
      showAlert('برای ثبت‌نام لازم است قوانین پژوهشی سامانه را بپذیرید.');
      valid = false;
    }
    if (!valid) return;

    const res = AuthService.register({ firstName, lastName, username, email, password, confirmPassword: confirmPw });
    if (!res.ok) {
      const fieldMap = {
        firstName: 'reg-firstname',
        lastName: 'reg-lastname',
        username: 'reg-username',
        email: 'reg-email',
        password: 'reg-password',
        confirmPassword: 'reg-confirm'
      };
      if (res.field && fieldMap[res.field]) {
        showFieldError(fieldMap[res.field], res.error);
      } else {
        showAlert(res.error);
      }
      Toast.error(res.error);
      return;
    }

    Toast.success(`حساب کاربری «${res.user.full_name}» با نام کاربری @${res.user.username} ایجاد شد.`);
    setTimeout(() => {
      window.location.replace(resolvePath('pages/researcher/dashboard.html'));
    }, 250);
  });
})();
