/**
 * Controller for PG-11: Admin User Management & Content Moderation (FR-13, BR-11, BR-12)
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES, ROLE_LABELS } from '../config/constants.js';
import { UserService } from '../services/authService.js';
import { RbacService } from '../services/rbacService.js';
import { AvatarService } from '../components/avatars.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { CommentService } from '../services/collaborationService.js';
import { renderAppShell, renderEmptyState, Modal, Toast } from '../components/ui.js';
import { escapeHtml, formatPersianDate, formatPersianDateTime } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const admin = AccessControl.requireAuth(ROLES.ADMIN);
  if (!admin) return;

  renderAppShell({
    user: admin,
    activeNav: 'admin-moderation',
    breadcrumbs: [
      { label: 'پنل مدیریت', href: './dashboard.html' },
      { label: 'کاربران و نظارت محتوا' }
    ]
  });

  const tabs = [
    { btn: document.getElementById('tab-users'), panel: document.getElementById('panel-users'), onOpen: renderUsers },
    { btn: document.getElementById('tab-papers'), panel: document.getElementById('panel-papers'), onOpen: renderPapers },
    { btn: document.getElementById('tab-comments'), panel: document.getElementById('panel-comments'), onOpen: renderComments }
  ];

  tabs.forEach((t) => {
    t.btn.addEventListener('click', () => {
      tabs.forEach((x) => {
        x.btn.classList.remove('active');
        x.panel.classList.add('hidden');
      });
      t.btn.classList.add('active');
      t.panel.classList.remove('hidden');
      t.onOpen();
    });
  });

  const uSearch = document.getElementById('user-search');
  const uRole = document.getElementById('user-role-filter');
  const uStatus = document.getElementById('user-status-filter');

  function renderUsers() {
    const users = UserService.getAllUsers({
      search: uSearch.value,
      role: uRole.value,
      status: uStatus.value
    });
    const papers = DataRepository.getAll('papers');
    const wrap = document.getElementById('users-table-wrap');

    if (users.length === 0) {
      wrap.innerHTML = renderEmptyState({ icon: 'users', title: 'کاربری با این مشخصات یافت نشد' });
      return;
    }

    wrap.innerHTML = `
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead>
            <tr>
              <th>نام کاربر</th>
              <th>ایمیل</th>
              <th>نقش</th>
              <th>مقالات ثبت‌شده</th>
              <th>تاریخ عضویت</th>
              <th>وضعیت حساب</th>
              <th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            ${users
              .map((u) => {
                const count = papers.filter((p) => p.owner_id === u.id).length;
                const isSelf = u.id === admin.id;
                return `
                  <tr>
                    <td class="fw-bold"><div class="d-flex align-center gap-2">${AvatarService.renderAvatar(u, 30)}<span>${escapeHtml(u.full_name)}</span> ${isSelf ? '<span class="pv-badge pv-badge-gold">شما</span>' : ''}</div></td>
                    <td class="ltr-text text-xs">${escapeHtml(u.email)}</td>
                    <td><span class="pv-badge ${u.role === ROLES.ADMIN ? 'pv-badge-primary' : 'pv-badge-neutral'}">${escapeHtml(RbacService.getUserRole(u.id)?.name || ROLE_LABELS[u.role])}</span></td>
                    <td>${count}</td>
                    <td class="text-xs text-muted">${formatPersianDate(u.created_at)}</td>
                    <td>${u.is_active ? '<span class="pv-badge pv-badge-completed">فعال</span>' : '<span class="pv-badge pv-badge-danger">غیرفعال</span>'}</td>
                    <td>
                      <button type="button" class="pv-btn ${u.is_active ? 'pv-btn-danger-outline' : 'pv-btn-primary'} pv-btn-sm btn-toggle-user" data-id="${u.id}" ${isSelf ? 'disabled title="امکان غیرفعال‌سازی حساب خود ادمین وجود ندارد"' : ''}>
                        ${u.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                      </button>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    wrap.querySelectorAll('.btn-toggle-user').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = UserService.toggleUserStatus(admin, Number(btn.dataset.id));
        if (res.ok) {
          Toast.success(res.is_active ? 'حساب کاربر فعال شد.' : 'حساب کاربر غیرفعال شد.');
          renderUsers();
        } else {
          Toast.error(res.error);
        }
      });
    });
  }

  function renderPapers() {
    const papers = DataRepository.getAll('papers');
    const cats = new Map(CategoryService.getAll().map((c) => [c.id, c.name]));
    const users = new Map(UserService.getAllUsers().map((u) => [u.id, u.full_name]));
    const wrap = document.getElementById('mod-papers-wrap');

    if (papers.length === 0) {
      wrap.innerHTML = renderEmptyState({ icon: 'books', title: 'مقاله‌ای در سامانه ثبت نشده است' });
      return;
    }

    wrap.innerHTML = `
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead>
            <tr>
              <th>عنوان مقاله</th>
              <th>مالک</th>
              <th>دسته‌بندی</th>
              <th>سال</th>
              <th>عملیات نظارتی</th>
            </tr>
          </thead>
          <tbody>
            ${papers
              .map(
                (p) => `
                <tr>
                  <td>
                    <a href="../researcher/paper-detail.html?id=${p.id}" class="fw-bold">${escapeHtml(p.title)}</a>
                    <div class="text-xs text-muted">${escapeHtml(p.authors)}</div>
                  </td>
                  <td>${escapeHtml(users.get(p.owner_id) || '—')}</td>
                  <td><span class="pv-badge pv-badge-neutral">${escapeHtml(cats.get(p.category_id) || '—')}</span></td>
                  <td>${p.publication_year}</td>
                  <td>
                    <div class="d-flex gap-1">
                      <a href="../researcher/paper-detail.html?id=${p.id}" class="pv-btn pv-btn-secondary pv-btn-sm">مشاهده</a>
                      <button type="button" class="pv-btn pv-btn-danger-outline pv-btn-sm btn-mod-del-paper" data-id="${p.id}" data-title="${escapeHtml(p.title)}">حذف ناقض مقررات</button>
                    </div>
                  </td>
                </tr>
              `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    wrap.querySelectorAll('.btn-mod-del-paper').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await Modal.confirm({
          title: 'حذف نظارتی مقاله (BR-10 / BR-12)',
          message: `آیا از حذف مقاله «${btn.dataset.title}» به دلیل نقض مقررات مطمئن هستید؟ تمامی وابستگی‌های آن به صورت آبشاری حذف می‌شوند.`,
          confirmText: 'حذف مقاله'
        });
        if (!ok) return;
        const res = PaperService.deletePaper(admin, Number(btn.dataset.id));
        if (res.ok) {
          Toast.success('مقاله با موفقیت حذف شد.');
          renderPapers();
        } else {
          Toast.error(res.error);
        }
      });
    });
  }

  function renderComments() {
    const comments = CommentService.getAllCommentsForAdmin();
    const papers = new Map(DataRepository.getAll('papers').map((p) => [p.id, p.title]));
    const users = new Map(UserService.getAllUsers().map((u) => [u.id, u.full_name]));
    const wrap = document.getElementById('mod-comments-wrap');

    if (comments.length === 0) {
      wrap.innerHTML = renderEmptyState({ icon: 'chat-circle-dots', title: 'نظری در سامانه ثبت نشده است' });
      return;
    }

    wrap.innerHTML = `
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead>
            <tr>
              <th>نویسنده نظر</th>
              <th>مقاله مرتبط</th>
              <th>نوع / بخش</th>
              <th>متن نظر</th>
              <th>تاریخ</th>
              <th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            ${comments
              .map(
                (c) => `
                <tr>
                  <td class="fw-bold">${escapeHtml(users.get(c.user_id) || '—')}</td>
                  <td class="text-sm">${escapeHtml(papers.get(c.paper_id) || '—')}</td>
                  <td>${c.target_section ? `<span class="pv-badge pv-badge-gold">${escapeHtml(c.target_section)}</span>` : '<span class="pv-badge pv-badge-primary">کل مقاله</span>'}</td>
                  <td class="text-sm" style="max-width:300px;">${escapeHtml(c.comment_text)}</td>
                  <td class="text-xs text-muted">${formatPersianDateTime(c.created_at)}</td>
                  <td>
                    <button type="button" class="pv-btn pv-btn-danger-outline pv-btn-sm btn-mod-del-comment" data-id="${c.id}">حذف نظر</button>
                  </td>
                </tr>
              `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    wrap.querySelectorAll('.btn-mod-del-comment').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await Modal.confirm({
          title: 'حذف نظارتی نظر (BR-11)',
          message: 'آیا از حذف این نظر مطمئن هستید؟',
          confirmText: 'حذف نظر'
        });
        if (!ok) return;
        const res = CommentService.deleteComment(admin, Number(btn.dataset.id));
        if (res.ok) {
          Toast.success('نظر با موفقیت حذف شد.');
          renderComments();
        } else {
          Toast.error(res.error);
        }
      });
    });
  }

  uSearch.addEventListener('input', renderUsers);
  uRole.addEventListener('change', renderUsers);
  uStatus.addEventListener('change', renderUsers);
  renderUsers();
})();
