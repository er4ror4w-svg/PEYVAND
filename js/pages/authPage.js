/**
 * PG-02: Authentication Page Controller (Login & Public Researcher Registration)
 * Enforces email validation, password rules, confirm password match, duplicate prevention,
 * password visibility toggles, theme & language switching, and role-based redirects.
 */

import { StorageService } from '../core/storage.js';
import { SessionService } from '../core/session.js';
import { AuthService } from '../services/authService.js';
import { ThemeService } from '../core/theme.js';
import { I18n } from '../core/i18n.js';
import { Toast } from '../components/ui.js';
import { ROLES, resolvePath } from '../config/constants.js';
import { getQueryParam } from '../utils/helpers.js';
import { clearFormErrors, showFieldError, isValidEmail, isValidPassword } from '../utils/validation.js';

(async function init() {
ThemeService.init();
I18n.init();

const themeBtn = document.getElementById('auth-theme-toggle');
const langBtn = document.getElementById('auth-lang-toggle');
const syncTopControls = () => {
  if (themeBtn) themeBtn.textContent = ThemeService.isDark() ? '☀️' : '🌙';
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

// Show / Hide Password toggles
document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = document.getElementById(btn.dataset.togglePw);
    if (!target) return;
    const isPassword = target.type === 'password';
    target.type = isPassword ? 'text' : 'password';
    btn.textContent = isPassword ? '🙈' : '👁️';
  });
});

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
  const fieldOfStudy = document.getElementById('reg-field').value.trim();
  const password = document.getElementById('reg-password').value;
  const confirmPw = document.getElementById('reg-confirm').value;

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
