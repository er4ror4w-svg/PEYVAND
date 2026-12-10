/**
 * Controller for PG-02: Authentication Page (Login & Register)
 */

import { StorageService } from '../core/storage.js';
import { SessionService } from '../core/session.js';
import { AuthService } from '../services/authService.js';
import { ROLES, resolvePath } from '../config/constants.js';
import { getQueryParam, escapeHtml } from '../utils/helpers.js';
import { clearFormErrors, showFieldError } from '../utils/validation.js';
import { Toast } from '../components/ui.js';

function redirectAfterAuth(user) {
  const next = getQueryParam('next');
  if (next && next.startsWith('/')) {
    window.location.href = next;
    return;
  }
  window.location.href =
    user.role === ROLES.ADMIN
      ? resolvePath('pages/admin/dashboard.html')
      : resolvePath('pages/researcher/dashboard.html');
}

(async function init() {
  await StorageService.init();

  const currentUser = SessionService.getCurrentUser();
  if (currentUser) {
    redirectAfterAuth(currentUser);
    return;
  }

  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  const alertBox = document.getElementById('auth-alert');

  function setAlert(msg, type = 'danger') {
    if (!msg) {
      alertBox.className = 'hidden';
      alertBox.innerHTML = '';
      return;
    }
    alertBox.className = `pv-alert pv-alert-${type}`;
    alertBox.innerHTML = `<span>${escapeHtml(msg)}</span>`;
  }

  function switchTab(mode) {
    setAlert('');
    clearFormErrors(loginForm);
    clearFormErrors(registerForm);
    if (mode === 'register') {
      tabRegister.classList.add('active');
      tabLogin.classList.remove('active');
      registerForm.classList.remove('hidden');
      loginForm.classList.add('hidden');
    } else {
      tabLogin.classList.add('active');
      tabRegister.classList.remove('active');
      loginForm.classList.remove('hidden');
      registerForm.classList.add('hidden');
    }
  }

  tabLogin.addEventListener('click', () => switchTab('login'));
  tabRegister.addEventListener('click', () => switchTab('register'));

  if (getQueryParam('mode') === 'register') {
    switchTab('register');
  }

  // Demo quick-fill buttons
  document.querySelectorAll('[data-demo-email]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab('login');
      document.getElementById('login-email').value = btn.dataset.demoEmail;
      document.getElementById('login-password').value = btn.dataset.demoPw;
      Toast.info('اطلاعات حساب آزمایشی وارد شد. روی دکمه «ورود به سامانه» کلیک کنید.');
    });
  });

  // Login submit
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    clearFormErrors(loginForm);
    setAlert('');

    const emailEl = document.getElementById('login-email');
    const pwEl = document.getElementById('login-password');
    const res = AuthService.login(emailEl.value, pwEl.value);

    if (!res.ok) {
      setAlert(res.error, 'danger');
      Toast.error(res.error);
      return;
    }

    Toast.success(`خوش آمدید، ${res.user.full_name}!`);
    setTimeout(() => redirectAfterAuth(res.user), 350);
  });

  // Register submit
  registerForm.addEventListener('submit', (e) => {
    e.preventDefault();
    clearFormErrors(registerForm);
    setAlert('');

    const nameEl = document.getElementById('reg-name');
    const emailEl = document.getElementById('reg-email');
    const pwEl = document.getElementById('reg-password');
    const confirmEl = document.getElementById('reg-confirm');

    const res = AuthService.register({
      fullName: nameEl.value,
      email: emailEl.value,
      password: pwEl.value,
      confirmPassword: confirmEl.value
    });

    if (!res.ok) {
      const fieldMap = { fullName: nameEl, email: emailEl, password: pwEl, confirmPassword: confirmEl };
      if (res.field && fieldMap[res.field]) {
        showFieldError(fieldMap[res.field], res.error);
      }
      setAlert(res.error, 'danger');
      Toast.error(res.error);
      return;
    }

    Toast.success('ثبت‌نام با موفقیت انجام شد. در حال انتقال به داشبورد...');
    setTimeout(() => redirectAfterAuth(res.user), 400);
  });
})();
