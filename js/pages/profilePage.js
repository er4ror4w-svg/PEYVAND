/**
 * Controller for PG-09: User Profile & Account Settings (Accessible by USER and ADMIN)
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES, ROLE_LABELS } from '../config/constants.js';
import { UserService } from '../services/authService.js';
import { PrivateNoteService } from '../services/studyService.js';
import { renderAppShell, Toast } from '../components/ui.js';
import { escapeHtml, formatPersianDate } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth([ROLES.USER, ROLES.ADMIN]);
  if (!user) return;

  const isAdmin = user.role === ROLES.ADMIN;

  renderAppShell({
    user,
    activeNav: 'profile',
    breadcrumbs: [
      { label: isAdmin ? 'پنل مدیریت' : 'داشبورد', href: isAdmin ? '../admin/dashboard.html' : './dashboard.html' },
      { label: 'پروفایل و تنظیمات حساب' }
    ]
  });

  // Populate fields
  document.getElementById('prof-name').value = user.full_name;
  document.getElementById('prof-email').value = user.email;
  document.getElementById('prof-meta').innerHTML = `
    <span class="pv-badge pv-badge-primary">${escapeHtml(ROLE_LABELS[user.role])}</span>
    <span class="text-xs text-muted">عضویت از: ${formatPersianDate(user.created_at)}</span>
  `;

  // Compute real stats
  const myPapers = DataRepository.getAll('papers').filter((p) => p.owner_id === user.id).length;
  const mySummaries = DataRepository.getAll('summaries').filter((s) => s.author_id === user.id).length;
  const myNotes = PrivateNoteService.getMyAllNotesCount(user.id);
  const myComments = DataRepository.getAll('comments').filter((c) => c.user_id === user.id).length;

  document.getElementById('profile-stats').innerHTML = isAdmin
    ? `
      <div class="pv-stat-card"><div><div class="pv-stat-label">کل کاربران سامانه</div><div class="pv-stat-value">${DataRepository.getAll('users').length}</div></div><div class="pv-stat-icon" style="background:var(--pv-primary-soft);color:var(--pv-primary);">👥</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">کل مقالات ثبت‌شده</div><div class="pv-stat-value">${DataRepository.getAll('papers').length}</div></div><div class="pv-stat-icon" style="background:var(--pv-gold-soft);color:var(--pv-gold);">📚</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">دسته‌بندی‌های علمی</div><div class="pv-stat-value">${DataRepository.getAll('categories').length}</div></div><div class="pv-stat-icon" style="background:var(--pv-status-completed-bg);color:var(--pv-status-completed);">🏷️</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">کل نظرات ثبت‌شده</div><div class="pv-stat-value">${DataRepository.getAll('comments').length}</div></div><div class="pv-stat-icon" style="background:var(--pv-status-queued-bg);color:var(--pv-status-queued);">💬</div></div>
    `
    : `
      <div class="pv-stat-card"><div><div class="pv-stat-label">مقالات ثبت‌شده من</div><div class="pv-stat-value">${myPapers}</div></div><div class="pv-stat-icon" style="background:var(--pv-primary-soft);color:var(--pv-primary);">📚</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">خلاصه‌های رسمی من</div><div class="pv-stat-value">${mySummaries}</div></div><div class="pv-stat-icon" style="background:var(--pv-gold-soft);color:var(--pv-gold);">📝</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">یادداشت‌های خصوصی من</div><div class="pv-stat-value">${myNotes}</div></div><div class="pv-stat-icon" style="background:var(--pv-status-reading-bg);color:var(--pv-status-reading);">🔒</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">نظرات علمی ثبت‌شده</div><div class="pv-stat-value">${myComments}</div></div><div class="pv-stat-icon" style="background:var(--pv-status-completed-bg);color:var(--pv-status-completed);">💬</div></div>
    `;

  document.getElementById('profile-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const res = UserService.updateProfile(user.id, {
      fullName: document.getElementById('prof-name').value
    });
    if (!res.ok) {
      Toast.error(res.error);
      return;
    }
    Toast.success('نام نمایشی شما با موفقیت به‌روزرسانی شد.');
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
    Toast.success('رمز عبور شما با موفقیت تغییر یافت.');
  });
})();
