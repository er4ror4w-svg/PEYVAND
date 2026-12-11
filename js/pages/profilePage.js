/**
 * Controller for PG-09: User Profile & Account Settings (Accessible by USER and ADMIN)
 * Upgraded with Language & Theme preferences sync, password visibility toggles, and bilingual UI.
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { UserService } from '../services/authService.js';
import { PrivateNoteService } from '../services/studyService.js';
import { ThemeService } from '../core/theme.js';
import { I18n } from '../core/i18n.js';
import { renderAppShell, Toast } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { AvatarService } from '../components/avatars.js';
import { escapeHtml, formatPersianDate } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth([ROLES.USER, ROLES.ADMIN]);
  if (!user) return;

  const isAdmin = user.role === ROLES.ADMIN;

  function mountShell() {
    renderAppShell({
      user,
      activeNav: 'profile',
      breadcrumbs: [
        { label: isAdmin ? I18n.t('nav_admin_section') : I18n.t('nav_dashboard'), href: isAdmin ? '../admin/dashboard.html' : './dashboard.html' },
        { label: I18n.t('nav_profile') }
      ],
      onLangChange: () => {
        mountShell();
        renderProfileUI();
      }
    });
  }

  // Password toggles
  document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.togglePw);
      if (!target) return;
      const isPw = target.type === 'password';
      target.type = isPw ? 'text' : 'password';
      btn.innerHTML = pvIcon(isPw ? 'eye-slash' : 'eye', 17);
    });
  });

  const langSelect = document.getElementById('pref-lang-select');
  const themeSelect = document.getElementById('pref-theme-select');

  function renderProfileUI() {
    I18n.translateDOM(document);
    document.getElementById('prof-name').value = user.full_name;
    document.getElementById('prof-email').value = user.email;
    document.getElementById('prof-meta').innerHTML = `
      <span class="pv-badge pv-badge-primary">${escapeHtml(I18n.t(`role_${user.role}`))}</span>
      <span class="text-xs text-muted">${escapeHtml(I18n.pick('عضویت از:', 'Joined:'))} ${escapeHtml(formatPersianDate(user.created_at))}</span>
    `;

    if (langSelect) langSelect.value = I18n.getLang();
    if (themeSelect) themeSelect.value = ThemeService.get();

    const setTxt = (id, fa, en) => {
      const el = document.getElementById(id);
      if (el) el.textContent = I18n.pick(fa, en);
    };
    setTxt('pref-lang-label', 'زبان رابط کاربری', 'Interface Language');
    setTxt('pref-theme-label', 'تم بصری سامانه', 'Visual Theme');
    setTxt('prof-info-heading', 'اطلاعات حساب کاربری', 'Account Information');
    setTxt('prof-name-label', 'نام و نام خانوادگی', 'Full Name');
    setTxt('prof-email-label', 'ایمیل (غیرقابل ویرایش)', 'Email (Read-Only)');
    setTxt('prof-role-note', 'نقش کاربری از طریق پروفایل قابل تغییر نیست (کنترل دسترسی مبتنی بر نقش).', 'User role cannot be modified via profile settings (RBAC protection).');
    setTxt('prof-pw-heading', 'تغییر رمز عبور (شبیه‌سازی سمت کاربر)', 'Change Password (Client-Side Simulation)');
    setTxt('pw-cur-label', 'رمز عبور فعلی', 'Current Password');
    setTxt('pw-new-label', 'رمز عبور جدید', 'New Password');
    setTxt('pw-conf-label', 'تکرار رمز عبور جدید', 'Confirm New Password');
    setTxt('pw-submit-btn', 'به‌روزرسانی رمز عبور', 'Update Password');

    const myPapers = DataRepository.getAll('papers').filter((p) => p.owner_id === user.id).length;
    const mySummaries = DataRepository.getAll('summaries').filter((s) => s.author_id === user.id).length;
    const myNotes = PrivateNoteService.getMyAllNotesCount(user.id);
    const myComments = DataRepository.getAll('comments').filter((c) => c.user_id === user.id).length;

    document.getElementById('profile-stats').innerHTML = isAdmin
      ? `
        <div class="pv-stat-card"><div class="pv-stat-icon primary">${pvIcon('users', 22)}</div><div><div class="pv-stat-value">${DataRepository.getAll('users').length}</div><div class="pv-stat-label">${escapeHtml(I18n.pick('کل کاربران سامانه', 'Total Users'))}</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon gold">${pvIcon('books', 22)}</div><div><div class="pv-stat-value">${DataRepository.getAll('papers').length}</div><div class="pv-stat-label">${escapeHtml(I18n.pick('کل مقالات ثبت‌شده', 'Total Papers'))}</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon completed">${pvIcon('tag', 22)}</div><div><div class="pv-stat-value">${DataRepository.getAll('categories').length}</div><div class="pv-stat-label">${escapeHtml(I18n.pick('دسته‌بندی‌های علمی', 'Categories'))}</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon queued">${pvIcon('chat-circle-dots', 22)}</div><div><div class="pv-stat-value">${DataRepository.getAll('comments').length}</div><div class="pv-stat-label">${escapeHtml(I18n.pick('کل نظرات ثبت‌شده', 'Total Comments'))}</div></div></div>
      `
      : `
        <div class="pv-stat-card"><div class="pv-stat-icon primary">${pvIcon('books', 22)}</div><div><div class="pv-stat-value">${myPapers}</div><div class="pv-stat-label">${escapeHtml(I18n.pick('مقالات ثبت‌شده من', 'My Papers'))}</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon gold">${pvIcon('file-text', 22)}</div><div><div class="pv-stat-value">${mySummaries}</div><div class="pv-stat-label">${escapeHtml(I18n.pick('خلاصه‌های رسمی من', 'My Summaries'))}</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon reading">${pvIcon('lock', 22)}</div><div><div class="pv-stat-value">${myNotes}</div><div class="pv-stat-label">${escapeHtml(I18n.pick('یادداشت‌های خصوصی من', 'My Private Notes'))}</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon completed">${pvIcon('chat-circle-dots', 22)}</div><div><div class="pv-stat-value">${myComments}</div><div class="pv-stat-label">${escapeHtml(I18n.pick('نظرات علمی ثبت‌شده', 'My Comments'))}</div></div></div>
      `;
  }

  if (langSelect) {
    langSelect.addEventListener('change', () => {
      I18n.apply(langSelect.value);
      mountShell();
      renderProfileUI();
      Toast.info(I18n.t('toast_lang_changed'));
    });
  }

  if (themeSelect) {
    themeSelect.addEventListener('change', () => {
      const next = ThemeService.apply(themeSelect.value);
      mountShell();
      Toast.info(I18n.t(next === 'dark' ? 'toast_theme_dark' : 'toast_theme_light'));
    });
  }

  document.getElementById('profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const res = UserService.updateProfile(user.id, {
      fullName: document.getElementById('prof-name').value
    });
    if (!res.ok) {
      Toast.error(res.error);
      return;
    }
    Toast.success(I18n.pick('نام نمایشی شما با موفقیت به‌روزرسانی شد.', 'Display name updated successfully.'));
    setTimeout(() => window.location.reload(), 450);
  });

  document.getElementById('password-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const res = UserService.changePassword(user.id, {
      currentPassword: document.getElementById('pw-current').value,
      newPassword: document.getElementById('pw-new').value,
      confirmPassword: document.getElementById('pw-confirm').value
    });
    if (!res.ok) {
      Toast.error(res.error);
      return;
    }
    document.getElementById('password-form').reset();
    Toast.success(I18n.pick('رمز عبور شما با موفقیت تغییر یافت.', 'Password updated successfully.'));
  });


  // 16-Avatar Minimal SVG Picker
  let pendingAvatarId = AvatarService.getAvatarId(user.id);
  let activeAvStyle = 'all';

  function renderAvatarPicker() {
    const grid = document.getElementById('avatar-gallery-grid');
    const prevEl = document.getElementById('avatar-live-preview');
    const prevNameEl = document.getElementById('avatar-preview-name');
    if (!grid) return;

    const catalog = AvatarService.getCatalog();
    const selectedItem = catalog.find((a) => a.id === pendingAvatarId) || catalog[0];
    if (prevEl) {
      prevEl.innerHTML = `<span class="pv-avatar-svg" style="width:64px;height:64px;">${selectedItem.svg}</span>`;
    }
    if (prevNameEl) {
      prevNameEl.textContent = `${user.full_name} — ${I18n.isEn() ? selectedItem.name_en : selectedItem.name_fa}`;
    }

    const filtered = activeAvStyle === 'all' ? catalog : catalog.filter((a) => a.style === activeAvStyle);
    grid.innerHTML = filtered
      .map(
        (av) => `
      <button type="button" class="pv-avatar-option ${av.id === pendingAvatarId ? 'selected' : ''}" data-avatar-id="${av.id}">
        <span class="pv-avatar-svg" style="width:46px;height:46px;">${av.svg}</span>
        <span class="text-xs" style="text-align:center;line-height:1.3;">${escapeHtml(I18n.isEn() ? av.name_en : av.name_fa)}</span>
      </button>
    `
      )
      .join('');

    grid.querySelectorAll('[data-avatar-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pendingAvatarId = btn.dataset.avatarId;
        renderAvatarPicker();
      });
    });
  }

  document.querySelectorAll('[data-av-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeAvStyle = btn.dataset.avStyle;
      document.querySelectorAll('[data-av-style]').forEach((b) => {
        b.className = `pv-btn pv-btn-sm ${b.dataset.avStyle === activeAvStyle ? 'pv-btn-primary' : 'pv-btn-secondary'}`;
      });
      renderAvatarPicker();
    });
  });

  const saveAvBtn = document.getElementById('btn-save-avatar');
  if (saveAvBtn) {
    saveAvBtn.addEventListener('click', () => {
      AvatarService.setAvatarId(user.id, pendingAvatarId);
      mountShell();
      Toast.success(I18n.pick('آواتار جدید شما ذخیره و در کل سامانه اعمال شد.', 'Your avatar has been saved and updated everywhere.'));
    });
  }

  mountShell();
  renderProfileUI();
  renderAvatarPicker();
})();
