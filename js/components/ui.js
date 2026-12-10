/**
 * PEYVAND Shared UI Components
 * Toast notifications, Modal & Confirmation dialogs, Status badges, Empty states, Pagination, App Shell
 */

import { READING_STATUS_META, ROLE_LABELS, ROLES, resolvePath } from '../config/constants.js';
import { escapeHtml, getInitials } from '../utils/helpers.js';
import { SessionService } from '../core/session.js';
import { StorageService, DataRepository } from '../core/storage.js';

/* ---------- Toast System ---------- */
function ensureToastContainer() {
  let container = document.getElementById('pv-toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'pv-toast-container';
    container.className = 'pv-toast-container';
    container.setAttribute('aria-live', 'polite');
    document.body.appendChild(container);
  }
  return container;
}

export const Toast = {
  show(message, type = 'info', duration = 3800) {
    const container = ensureToastContainer();
    const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
    const toast = document.createElement('div');
    toast.className = `pv-toast pv-toast-${type}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `
      <div class="d-flex align-center gap-2">
        <strong>${icons[type] || 'ℹ'}</strong>
        <span>${escapeHtml(message)}</span>
      </div>
      <button type="button" class="pv-btn pv-btn-ghost pv-btn-icon" aria-label="بستن اعلان" style="width:24px;height:24px;">✕</button>
    `;
    const closeBtn = toast.querySelector('button');
    closeBtn.addEventListener('click', () => toast.remove());
    container.appendChild(toast);
    if (duration > 0) {
      setTimeout(() => {
        if (toast.parentElement) toast.remove();
      }, duration);
    }
  },
  success(msg) { this.show(msg, 'success'); },
  error(msg) { this.show(msg, 'error', 4800); },
  warning(msg) { this.show(msg, 'warning', 4500); },
  info(msg) { this.show(msg, 'info'); }
};

/* ---------- Modal & Confirm Dialog ---------- */
export const Modal = {
  open({ title, bodyHtml, footerHtml = '', onMount = null }) {
    this.close();
    const overlay = document.createElement('div');
    overlay.id = 'pv-active-modal';
    overlay.className = 'pv-modal-overlay open';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML = `
      <div class="pv-modal-dialog">
        <div class="pv-modal-header">
          <h3 class="pv-card-title">${escapeHtml(title)}</h3>
          <button type="button" class="pv-btn pv-btn-ghost pv-btn-icon" id="pv-modal-close-btn" aria-label="بستن پنجره">✕</button>
        </div>
        <div class="pv-modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="pv-modal-footer">${footerHtml}</div>` : ''}
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#pv-modal-close-btn').addEventListener('click', () => this.close());
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) this.close();
    });
    if (typeof onMount === 'function') onMount(overlay);
    return overlay;
  },

  close() {
    const existing = document.getElementById('pv-active-modal');
    if (existing) existing.remove();
  },

  confirm({ title = 'تأیید عملیات', message, confirmText = 'تأیید', danger = true }) {
    return new Promise((resolve) => {
      const overlay = this.open({
        title,
        bodyHtml: `<p class="mb-0">${escapeHtml(message)}</p>`,
        footerHtml: `
          <button type="button" class="pv-btn pv-btn-secondary" id="pv-confirm-cancel">انصراف</button>
          <button type="button" class="pv-btn ${danger ? 'pv-btn-danger' : 'pv-btn-primary'}" id="pv-confirm-ok">${escapeHtml(confirmText)}</button>
        `
      });
      overlay.querySelector('#pv-confirm-cancel').addEventListener('click', () => {
        this.close();
        resolve(false);
      });
      overlay.querySelector('#pv-confirm-ok').addEventListener('click', () => {
        this.close();
        resolve(true);
      });
    });
  }
};

/* ---------- Badges, Empty State, Pagination ---------- */
export function renderStatusBadge(status) {
  const meta = READING_STATUS_META[status] || READING_STATUS_META.QUEUED;
  return `<span class="pv-badge ${meta.badgeClass}">${meta.icon} ${escapeHtml(meta.label)}</span>`;
}

export function renderEmptyState({ icon = '📚', title, description = '', actionHtml = '' }) {
  return `
    <div class="pv-empty-state">
      <div class="pv-empty-icon">${icon}</div>
      <div class="pv-empty-title">${escapeHtml(title)}</div>
      ${description ? `<p class="text-sm text-muted mb-3">${escapeHtml(description)}</p>` : ''}
      ${actionHtml}
    </div>
  `;
}

export function renderPagination({ currentPage, totalItems, pageSize, onPageChange }) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const wrap = document.createElement('div');
  wrap.className = 'pv-pagination';

  const start = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const end = Math.min(totalItems, currentPage * pageSize);

  wrap.innerHTML = `
    <div class="text-sm text-muted">نمایش ${start} تا ${end} از ${totalItems} مورد (صفحه ${currentPage} از ${totalPages})</div>
    <div class="pv-page-btns"></div>
  `;

  const btns = wrap.querySelector('.pv-page-btns');
  const prevBtn = document.createElement('button');
  prevBtn.className = 'pv-btn pv-btn-secondary pv-btn-sm';
  prevBtn.textContent = 'قبلی';
  prevBtn.disabled = currentPage <= 1;
  prevBtn.addEventListener('click', () => onPageChange(currentPage - 1));
  btns.appendChild(prevBtn);

  for (let p = 1; p <= totalPages; p++) {
    const btn = document.createElement('button');
    btn.className = `pv-btn pv-btn-sm ${p === currentPage ? 'pv-btn-primary' : 'pv-btn-secondary'}`;
    btn.textContent = String(p);
    btn.addEventListener('click', () => onPageChange(p));
    btns.appendChild(btn);
  }

  const nextBtn = document.createElement('button');
  nextBtn.className = 'pv-btn pv-btn-secondary pv-btn-sm';
  nextBtn.textContent = 'بعدی';
  nextBtn.disabled = currentPage >= totalPages;
  nextBtn.addEventListener('click', () => onPageChange(currentPage + 1));
  btns.appendChild(nextBtn);

  return wrap;
}

/* ---------- Consistent App Shell (Sidebar + Topbar + Breadcrumb + Footer) ---------- */
export function renderAppShell({ user, activeNav, breadcrumbs = [] }) {
  const isAdmin = user.role === ROLES.ADMIN;

  // Count active incoming shares for Researcher badge
  const incomingSharesCount = isAdmin
    ? 0
    : DataRepository.getAll('shares').filter((s) => s.recipient_id === user.id && !s.is_revoked).length;

  const researcherMenu = [
    { id: 'dashboard', label: 'داشبورد پژوهشی', icon: '📊', href: resolvePath('pages/researcher/dashboard.html') },
    { id: 'papers', label: 'کتابخانه مقالات', icon: '📚', href: resolvePath('pages/researcher/papers.html') },
    { id: 'paper-form', label: 'افزودن مقاله جدید', icon: '➕', href: resolvePath('pages/researcher/paper-form.html') },
    { id: 'reading-lists', label: 'فهرست‌های مطالعه من', icon: '📑', href: resolvePath('pages/researcher/reading-lists.html') },
    {
      id: 'collaboration',
      label: 'هم‌اندیشی و اشتراک‌ها',
      icon: '🤝',
      href: resolvePath('pages/researcher/collaboration.html'),
      badge: incomingSharesCount > 0 ? incomingSharesCount : null
    },
    { id: 'profile', label: 'پروفایل و تنظیمات', icon: '👤', href: resolvePath('pages/researcher/profile.html') }
  ];

  const adminMenu = [
    { id: 'admin-dashboard', label: 'داشبورد و دسته‌بندی‌ها', icon: '🏛️', href: resolvePath('pages/admin/dashboard.html') },
    { id: 'admin-moderation', label: 'کاربران و نظارت محتوا', icon: '🛡️', href: resolvePath('pages/admin/moderation.html') },
    { id: 'admin-reports', label: 'گزارش‌های آماری (RP)', icon: '📈', href: resolvePath('pages/admin/reports.html') },
    { id: 'profile', label: 'پروفایل مدیر', icon: '👤', href: resolvePath('pages/researcher/profile.html') }
  ];

  const menu = isAdmin ? adminMenu : researcherMenu;
  const sidebarEl = document.getElementById('pv-sidebar-mount');
  const topbarEl = document.getElementById('pv-topbar-mount');
  const footerEl = document.getElementById('pv-footer-mount');

  if (sidebarEl) {
    sidebarEl.innerHTML = `
      <div class="pv-sidebar-backdrop" id="pv-sidebar-backdrop"></div>
      <aside class="pv-sidebar" id="pv-sidebar" aria-label="منوی اصلی سامانه">
        <a href="${resolvePath(isAdmin ? 'pages/admin/dashboard.html' : 'pages/researcher/dashboard.html')}" class="pv-sidebar-brand">
          <img src="${resolvePath('assets/logos/peyvand-logo.svg')}" alt="لوگوی پیوند">
          <div>
            <div class="pv-brand-title">پیوند | PEYVAND</div>
            <span class="pv-brand-sub">از مطالعه تا هم‌اندیشی</span>
          </div>
        </a>
        <nav class="pv-sidebar-nav">
          <div class="pv-nav-section-label">${isAdmin ? 'پنل مدیریت سامانه' : 'فضای کاری پژوهشگر'}</div>
          ${menu
            .map(
              (item) => `
            <a href="${item.href}" class="pv-nav-link ${activeNav === item.id ? 'active' : ''}" ${activeNav === item.id ? 'aria-current="page"' : ''}>
              <span class="pv-nav-icon" aria-hidden="true">${item.icon}</span>
              <span>${escapeHtml(item.label)}</span>
              ${item.badge ? `<span class="pv-nav-badge">${item.badge}</span>` : ''}
            </a>
          `
            )
            .join('')}
          <div class="pv-nav-section-label mt-2">عمومی و آزمایشی</div>
          <a href="${resolvePath('index.html')}" class="pv-nav-link">
            <span class="pv-nav-icon" aria-hidden="true">🏠</span>
            <span>صفحه معرفی سامانه</span>
          </a>
          <button type="button" class="pv-nav-link" id="pv-reset-demo-btn">
            <span class="pv-nav-icon" aria-hidden="true">🔄</span>
            <span>بازنشانی داده‌های آزمایشی</span>
          </button>
        </nav>
        <div class="pv-sidebar-footer">
          <div class="pv-user-mini">
            <div class="pv-avatar">${escapeHtml(getInitials(user.full_name))}</div>
            <div style="min-width:0;">
              <div class="pv-user-mini-name">${escapeHtml(user.full_name)}</div>
              <div class="pv-user-mini-role">${escapeHtml(ROLE_LABELS[user.role] || user.role)}</div>
            </div>
          </div>
          <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm w-100" id="pv-logout-btn">
            خروج از حساب کاربری
          </button>
        </div>
      </aside>
    `;
  }

  if (topbarEl) {
    const bcHtml = breadcrumbs
      .map((bc, idx) => {
        const isLast = idx === breadcrumbs.length - 1;
        if (isLast || !bc.href) {
          return `<li class="current">${escapeHtml(bc.label)}</li>`;
        }
        return `<li><a href="${bc.href}">${escapeHtml(bc.label)}</a></li>`;
      })
      .join('');

    topbarEl.innerHTML = `
      <header class="pv-topbar">
        <div class="pv-topbar-right">
          <button type="button" class="pv-menu-toggle" id="pv-menu-toggle" aria-label="باز کردن منو">☰</button>
          <nav aria-label="مسیر صفحه">
            <ol class="pv-breadcrumb">${bcHtml}</ol>
          </nav>
        </div>
        <div class="pv-topbar-actions">
          ${
            !isAdmin
              ? `<a href="${resolvePath('pages/researcher/paper-form.html')}" class="pv-btn pv-btn-primary pv-btn-sm">
                  <span>＋</span><span class="pv-btn-label">افزودن مقاله</span>
                </a>`
              : `<a href="${resolvePath('pages/admin/reports.html')}" class="pv-btn pv-btn-gold pv-btn-sm">
                  <span>📈</span><span class="pv-btn-label">گزارش‌های آماری</span>
                </a>`
          }
          <a href="${resolvePath('pages/researcher/profile.html')}" class="pv-btn pv-btn-secondary pv-btn-sm" title="پروفایل کاربری">
            <span>👤</span><span class="pv-btn-label">${escapeHtml(user.full_name)}</span>
          </a>
        </div>
      </header>
    `;
  }

  if (footerEl) {
    footerEl.innerHTML = `
      <footer class="pv-app-footer">
        <div><strong>سامانه پیوند (PEYVAND)</strong> — از مطالعه تا هم‌اندیشی</div>
        <div>فاز دوم (Frontend Mock + LocalStorage) | درس برنامه‌نویسی وب</div>
      </footer>
    `;
  }

  // Wire mobile menu toggle
  const toggleBtn = document.getElementById('pv-menu-toggle');
  const sidebar = document.getElementById('pv-sidebar');
  const backdrop = document.getElementById('pv-sidebar-backdrop');
  if (toggleBtn && sidebar && backdrop) {
    const closeMenu = () => {
      sidebar.classList.remove('open');
      backdrop.classList.remove('show');
    };
    toggleBtn.addEventListener('click', () => {
      sidebar.classList.toggle('open');
      backdrop.classList.toggle('show');
    });
    backdrop.addEventListener('click', closeMenu);
  }

  // Wire logout
  const logoutBtn = document.getElementById('pv-logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      SessionService.clearSession();
      Toast.success('با موفقیت از حساب کاربری خارج شدید.');
      setTimeout(() => {
        window.location.href = resolvePath('pages/public/auth.html');
      }, 400);
    });
  }

  // Wire Reset Demo Data
  const resetBtn = document.getElementById('pv-reset-demo-btn');
  if (resetBtn) {
    resetBtn.addEventListener('click', async () => {
      const ok = await Modal.confirm({
        title: 'بازنشانی داده‌های آزمایشی',
        message: 'تمامی تغییرات ذخیره‌شده در مرورگر (مقالات، خلاصه‌ها، یادداشت‌ها و نظرات جدید) پاک شده و داده‌های اولیه JSON بازگردانی می‌شوند. آیا ادامه می‌دهید؟',
        confirmText: 'بله، بازنشانی شود',
        danger: true
      });
      if (!ok) return;
      await StorageService.reset();
      Toast.success('داده‌های آزمایشی به وضعیت اولیه بازنشانی شدند.');
      setTimeout(() => window.location.reload(), 450);
    });
  }
}
