/**
 * Controller for PG-09: User Profile & Account Settings (Accessible by USER and ADMIN)
 * Unified identity editing (first_name, last_name, unique @username, email, bio),
 * dynamic Research Interests linked to CategoryService, privacy toggle, 16-Avatar SVG gallery,
 * and instant live propagation across Header, Sidebar, Dashboard, and all views.
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl, PermissionService } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { UserService } from '../services/authService.js';
import { CategoryService } from '../services/paperService.js';
import { RbacService } from '../services/rbacService.js';
import { PrivateNoteService } from '../services/studyService.js';
import { ThemeService } from '../core/theme.js';
import { I18n } from '../core/i18n.js';
import { renderAppShell, Toast } from '../components/ui.js';
import { TopicPicker } from '../components/topicPicker.js';
import { PasswordStrengthWidget } from '../components/passwordStrength.js';
import { pvIcon } from '../components/icons.js';
import { AvatarService } from '../components/avatars.js';
import { escapeHtml, formatPersianDate } from '../utils/helpers.js';
import { clearFormErrors, showFieldError } from '../utils/validation.js';

(async function init() {
  await StorageService.init();
  let user = AccessControl.requireAuth([ROLES.USER, ROLES.ADMIN]);
  if (!user) return;

  const canAdmin = PermissionService.canAccessAdminPanel(user);

  function mountShell() {
    renderAppShell({
      user,
      activeNav: 'profile',
      breadcrumbs: [
        { label: canAdmin ? I18n.t('nav_admin_section') : I18n.t('nav_dashboard'), href: canAdmin ? '../admin/dashboard.html' : './dashboard.html' },
        { label: I18n.t('nav_profile') }
      ],
      onLangChange: () => {
        mountShell();
        renderProfileUI();
      }
    });
  }

  // Password visibility toggles
  document.querySelectorAll('[data-toggle-pw]').forEach((btn) => {
    btn.innerHTML = pvIcon('eye', 17);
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
  let selectedInterests = new Set((user.research_interests || []).map(Number));

  let interestsPicker = null;
  function renderInterestsPicker() {
    const grid = document.getElementById('prof-interests-grid');
    const privacyEl = document.getElementById('prof-show-interests');
    if (privacyEl) {
      privacyEl.checked = user.privacy_settings?.show_interests_public !== false;
    }
    if (!grid) return;

    if (!interestsPicker) {
      interestsPicker = TopicPicker.mount(grid, {
        mode: 'multi',
        activeOnly: true,
        selected: Array.from(selectedInterests),
        placeholder: 'جست‌وجوی حوزه یا زیرشاخه علوم کامپیوتر و فناوری اطلاعات...',
        emptyLabel: 'هنوز حوزه پژوهشی انتخاب نکرده‌اید',
        maxHeight: '260px',
        onChange(ids) {
          selectedInterests = new Set(ids.map(Number));
        }
      });
    } else {
      interestsPicker.setValue(Array.from(selectedInterests));
    }
  }

  function renderProfileUI() {
    I18n.translateDOM(document);
    const fnEl = document.getElementById('prof-firstname');
    const lnEl = document.getElementById('prof-lastname');
    const unEl = document.getElementById('prof-username');
    const emEl = document.getElementById('prof-email');
    const bioEl = document.getElementById('prof-bio');

    const parts = (user.full_name || '').split(/\s+/);
    if (fnEl) fnEl.value = user.first_name || parts[0] || '';
    if (lnEl) lnEl.value = user.last_name || parts.slice(1).join(' ') || '';
    if (unEl) unEl.value = user.username || '';
    if (emEl) emEl.value = user.email || '';
    if (bioEl) bioEl.value = user.bio || '';

    const roleName = RbacService.getUserRole(user.id)?.name || I18n.t(`role_${user.role}`);
    document.getElementById('prof-meta').innerHTML = `
      <span class="pv-badge pv-badge-primary">${escapeHtml(roleName)}</span>
      ${user.username ? `<span class="pv-badge pv-badge-neutral" dir="ltr">@${escapeHtml(user.username)}</span>` : ''}
      <span class="text-xs text-muted">${escapeHtml(I18n.pick('عضویت از:', 'Joined:'))} ${escapeHtml(formatPersianDate(user.created_at))}</span>
    `;

    if (langSelect) langSelect.value = I18n.getLang();
    if (themeSelect) themeSelect.value = ThemeService.get();

    const myPapers = DataRepository.getAll('papers').filter((p) => Number(p.owner_id) === Number(user.id)).length;
    const mySummaries = DataRepository.getAll('summaries').filter((s) => Number(s.author_id) === Number(user.id)).length;
    const myNotes = PrivateNoteService.getMyAllNotesCount(user.id);
    const myComments = DataRepository.getAll('comments').filter((c) => Number(c.user_id) === Number(user.id)).length;

    document.getElementById('profile-stats').innerHTML = canAdmin
      ? `
        <div class="pv-stat-card"><div class="pv-stat-icon primary">${pvIcon('users', 22)}</div><div><div class="pv-stat-value">${DataRepository.getAll('users').length}</div><div class="pv-stat-label">کل کاربران سامانه</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon gold">${pvIcon('books', 22)}</div><div><div class="pv-stat-value">${DataRepository.getAll('papers').length}</div><div class="pv-stat-label">کل مقالات ثبت‌شده</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon completed">${pvIcon('tag', 22)}</div><div><div class="pv-stat-value">${DataRepository.getAll('categories').length}</div><div class="pv-stat-label">موضوعات علمی سامانه</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon queued">${pvIcon('chat-circle-dots', 22)}</div><div><div class="pv-stat-value">${DataRepository.getAll('comments').length}</div><div class="pv-stat-label">کل نظرات ثبت‌شده</div></div></div>
      `
      : `
        <div class="pv-stat-card"><div class="pv-stat-icon primary">${pvIcon('books', 22)}</div><div><div class="pv-stat-value">${myPapers}</div><div class="pv-stat-label">مقالات ثبت‌شده من</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon gold">${pvIcon('file-text', 22)}</div><div><div class="pv-stat-value">${mySummaries}</div><div class="pv-stat-label">خلاصه‌های رسمی من</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon reading">${pvIcon('lock', 22)}</div><div><div class="pv-stat-value">${myNotes}</div><div class="pv-stat-label">یادداشت‌های خصوصی من</div></div></div>
        <div class="pv-stat-card"><div class="pv-stat-icon completed">${pvIcon('chat-circle-dots', 22)}</div><div><div class="pv-stat-value">${myComments}</div><div class="pv-stat-label">نظرات علمی ثبت‌شده</div></div></div>
      `;

    renderInterestsPicker();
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

  // Save Research Interests & Privacy
  const saveIntBtn = document.getElementById('btn-save-interests');
  if (saveIntBtn) {
    saveIntBtn.addEventListener('click', () => {
      const showPublic = document.getElementById('prof-show-interests')?.checked !== false;
      const res = UserService.updateProfile(user.id, {
        researchInterests: Array.from(selectedInterests),
        privacySettings: { show_interests_public: showPublic }
      });
      if (!res.ok) return Toast.error(res.error);
      user = res.user;
      Toast.success('علایق پژوهشی و تنظیمات حریم خصوصی ذخیره شد و در داشبورد اعمال گردید.');
    });
  }

  // Save Unified Identity Form
  const profileForm = document.getElementById('profile-form');
  if (profileForm) {
    profileForm.addEventListener('submit', (e) => {
      e.preventDefault();
      clearFormErrors(profileForm);
      const res = UserService.updateProfile(user.id, {
        firstName: document.getElementById('prof-firstname').value,
        lastName: document.getElementById('prof-lastname').value,
        username: document.getElementById('prof-username').value,
        email: document.getElementById('prof-email').value,
        bio: document.getElementById('prof-bio').value
      });
      if (!res.ok) {
        const map = {
          firstName: 'prof-firstname',
          lastName: 'prof-lastname',
          username: 'prof-username',
          email: 'prof-email'
        };
        if (res.field && map[res.field]) showFieldError(map[res.field], res.error);
        Toast.error(res.error);
        return;
      }
      user = res.user;
      mountShell();
      renderProfileUI();
      renderAvatarPicker();
      Toast.success('اطلاعات حساب کاربری ذخیره شد و در تمام بخش‌های سامانه به‌روز گردید.');
    });
  }

  let profPwWidget = null;
  const pwNewEl = document.getElementById('pw-new');
  const pwConfEl = document.getElementById('pw-confirm');
  const pwMeterEl = document.getElementById('prof-pw-strength');
  const pwConfStatusEl = document.getElementById('prof-confirm-status');
  const pwSubmitBtn = document.getElementById('pw-submit-btn');
  if (pwNewEl && pwMeterEl) {
    profPwWidget = PasswordStrengthWidget.attach({
      passwordInput: pwNewEl,
      confirmInput: pwConfEl,
      meterContainer: pwMeterEl,
      confirmStatusContainer: pwConfStatusEl,
      submitBtn: pwSubmitBtn,
      getContext: () => ({
        firstName: user.first_name || '',
        lastName: user.last_name || '',
        username: user.username || '',
        email: user.email || ''
      })
    });
  }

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
    if (profPwWidget) profPwWidget.refresh();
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
