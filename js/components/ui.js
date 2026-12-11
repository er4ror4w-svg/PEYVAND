/**
 * PEYVAND Shared UI Components (Modern Academic SaaS Edition)
 * Phosphor-style Duotone SVG icons (zero Emoji chrome), Collapsible Charcoal-Forest Sidebar,
 * Topbar Profile Dropdown, Notification Center, Quick Search (Ctrl+K), Light/Dark & FA/EN Toggles,
 * Onboarding Guide, Keyboard Shortcuts, and Back-to-Top.
 */

import { READING_STATUS_META, ROLES, resolvePath } from '../config/constants.js';
import { escapeHtml, getInitials, formatPersianDateTime, normalizeText } from '../utils/helpers.js';
import { SessionService } from '../core/session.js';
import { PermissionService } from '../core/permissions.js';
import { AuthService } from '../services/authService.js';
import { StorageService, DataRepository } from '../core/storage.js';
import { ThemeService } from '../core/theme.js';
import { I18n } from '../core/i18n.js';
import { NotificationService } from '../services/notificationService.js';
import { FavoriteService } from '../services/favoriteService.js';
import { RecentViewService } from '../services/recentViewService.js';
import { pvIcon } from './icons.js';
import { AvatarService } from './avatars.js';
import { RbacService } from '../services/rbacService.js';

const SIDEBAR_COLLAPSE_KEY = 'peyvand_sidebar_collapsed';
const SEARCH_HISTORY_KEY = 'peyvand_search_history_v1';

/* ---------- Initialize Theme, Language & Sidebar State Early ---------- */
export function initGlobalPreferences() {
  ThemeService.init();
  I18n.init();
  try {
    if (localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === '1') {
      document.body.classList.add('pv-sidebar-collapsed');
    }
  } catch {
    // Ignore storage restriction
  }
}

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
    const iconMap = {
      success: pvIcon('check-circle', 18),
      error: pvIcon('x', 18),
      warning: pvIcon('info', 18),
      info: pvIcon('sparkle', 18)
    };
    const toast = document.createElement('div');
    toast.className = `pv-toast pv-toast-${type}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `
      <div class="d-flex align-center gap-2">
        <span style="display:inline-flex;flex-shrink:0;">${iconMap[type] || iconMap.info}</span>
        <span>${escapeHtml(message)}</span>
      </div>
      <button type="button" class="pv-btn pv-btn-ghost pv-btn-icon" aria-label="${escapeHtml(I18n.t('btn_close'))}" style="width:26px;height:26px;">${pvIcon('x', 14)}</button>
    `;
    toast.querySelector('button').addEventListener('click', () => toast.remove());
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
  _lastFocused: null,

  open({ title, bodyHtml, footerHtml = '', onMount = null }) {
    this.close();
    try {
      this._lastFocused = document.activeElement || null;
    } catch {
      this._lastFocused = null;
    }
    const overlay = document.createElement('div');
    overlay.id = 'pv-active-modal';
    overlay.className = 'pv-modal-overlay open';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'pv-modal-title');
    overlay.innerHTML = `
      <div class="pv-modal-dialog" tabindex="-1">
        <div class="pv-modal-header">
          <h3 class="pv-card-title" id="pv-modal-title">${escapeHtml(title)}</h3>
          <button type="button" class="pv-btn pv-btn-ghost pv-btn-icon" id="pv-modal-close-btn" aria-label="${escapeHtml(I18n.t('btn_close'))}">${pvIcon('x', 16)}</button>
        </div>
        <div class="pv-modal-body">${bodyHtml}</div>
        ${footerHtml ? `<div class="pv-modal-footer">${footerHtml}</div>` : ''}
      </div>
    `;
    document.body.appendChild(overlay);
    const closeBtn = overlay.querySelector('#pv-modal-close-btn');
    closeBtn.addEventListener('click', () => this.close());
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) this.close();
    });
    if (typeof onMount === 'function') onMount(overlay);
    if (closeBtn && typeof closeBtn.focus === 'function') {
      try { closeBtn.focus(); } catch { /* ignore */ }
    }
    return overlay;
  },

  close() {
    const existing = document.getElementById('pv-active-modal');
    if (existing) existing.remove();
    if (this._lastFocused && typeof this._lastFocused.focus === 'function') {
      try { this._lastFocused.focus(); } catch { /* ignore */ }
    }
    this._lastFocused = null;
  },

  confirm({ title = null, message, confirmText = null, danger = true }) {
    return new Promise((resolve) => {
      const overlay = this.open({
        title: title || I18n.pick('تأیید عملیات', 'Confirm Action'),
        bodyHtml: `<p class="mb-0">${escapeHtml(message)}</p>`,
        footerHtml: `
          <button type="button" class="pv-btn pv-btn-secondary" id="pv-confirm-cancel">${escapeHtml(I18n.t('btn_cancel'))}</button>
          <button type="button" class="pv-btn ${danger ? 'pv-btn-danger' : 'pv-btn-primary'}" id="pv-confirm-ok">${escapeHtml(confirmText || I18n.t('btn_confirm'))}</button>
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

/* ---------- Badges, Skeleton, Empty State, Pagination ---------- */
export function renderStatusBadge(status) {
  const meta = READING_STATUS_META[status] || READING_STATUS_META.QUEUED;
  const label = I18n.t(`status_${status}`) || meta.label;
  const iconName = status === 'COMPLETED' ? 'check-circle' : status === 'READING' ? 'book-open' : 'clock';
  return `<span class="pv-badge ${meta.badgeClass}">${pvIcon(iconName, 14)} ${escapeHtml(label)}</span>`;
}

export function renderSkeletonCards(count = 3) {
  return Array.from({ length: count })
    .map(
      () => `
    <div class="pv-card">
      <div class="pv-card-body">
        <div class="pv-skeleton pv-skeleton-title"></div>
        <div class="pv-skeleton pv-skeleton-line" style="width:92%;"></div>
        <div class="pv-skeleton pv-skeleton-line" style="width:70%;"></div>
      </div>
    </div>
  `
    )
    .join('');
}

export function renderEmptyState({ icon = 'books', title, description = '', actionHtml = '' }) {
  const isSvgOrName = typeof icon === 'string' && !icon.trim().startsWith('<');
  const iconMarkup = isSvgOrName && /^[a-z0-9-]+$/i.test(icon) ? pvIcon(icon, 36) : pvIcon('books', 36);
  return `
    <div class="pv-empty-state">
      <div class="pv-empty-icon">${iconMarkup}</div>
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
    <div class="text-sm text-muted">${escapeHtml(
      I18n.t('pagination_summary', { start, end, total: totalItems, page: currentPage, pages: totalPages })
    )}</div>
    <div class="pv-page-btns"></div>
  `;

  const btns = wrap.querySelector('.pv-page-btns');
  const prevBtn = document.createElement('button');
  prevBtn.className = 'pv-btn pv-btn-secondary pv-btn-sm';
  prevBtn.textContent = I18n.t('prev_page');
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
  nextBtn.textContent = I18n.t('next_page');
  nextBtn.disabled = currentPage >= totalPages;
  nextBtn.addEventListener('click', () => onPageChange(currentPage + 1));
  btns.appendChild(nextBtn);

  return wrap;
}

/* ---------- Onboarding & Keyboard Shortcuts Modal ---------- */
export function openOnboardingModal() {
  const isEn = I18n.isEn();
  Modal.open({
    title: I18n.t('onboarding_title'),
    bodyHtml: `
      <div class="d-flex flex-column gap-3">
        <div class="pv-alert pv-alert-info">
          <span style="display:inline-flex;flex-shrink:0;">${pvIcon('graduation-cap', 22)}</span>
          <div>${escapeHtml(
            isEn
              ? 'Welcome to PEYVAND! This workspace helps you organize papers, write structured summaries, keep private notes, and collaborate with peers & advisors.'
              : 'به سامانه پیوند خوش آمدید! این فضا برای بایگانی مقالات علمی، خلاصه‌نویسی ساختاریافته، ثبت یادداشت خصوصی و هم‌اندیشی با پژوهشگران و استاد راهنما طراحی شده است.'
          )}</div>
        </div>
        <div>
          <h4 class="mb-2" style="font-size:0.94rem;">${escapeHtml(isEn ? 'Keyboard Shortcuts' : 'میانبرهای صفحه‌کلید')}</h4>
          <div class="pv-table-wrap">
            <table class="pv-table">
              <tbody>
                <tr><td><code>Ctrl + K</code> / <code>/</code></td><td>${escapeHtml(isEn ? 'Focus Quick Search' : 'تمرکز روی جست‌وجوی سریع')}</td></tr>
                <tr><td><code>Alt + T</code></td><td>${escapeHtml(isEn ? 'Toggle Light / Dark Mode' : 'تغییر حالت روشن و تاریک')}</td></tr>
                <tr><td><code>Alt + L</code></td><td>${escapeHtml(isEn ? 'Switch Persian (RTL) / English (LTR)' : 'تغییر زبان فارسی / انگلیسی')}</td></tr>
                <tr><td><code>Esc</code></td><td>${escapeHtml(isEn ? 'Close active modal or dropdown' : 'بستن پنجره یا منوی باز')}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `,
    footerHtml: `<button type="button" class="pv-btn pv-btn-primary" id="pv-onboard-close">${escapeHtml(
      isEn ? 'Got it!' : 'متوجه شدم'
    )}</button>`,
    onMount(overlay) {
      overlay.querySelector('#pv-onboard-close').addEventListener('click', () => Modal.close());
    }
  });
}

/* ---------- Floating Back-to-Top Button ---------- */
function mountBackToTop() {
  if (document.getElementById('pv-back-to-top')) return;
  const btn = document.createElement('button');
  btn.id = 'pv-back-to-top';
  btn.type = 'button';
  btn.className = 'pv-back-to-top';
  btn.setAttribute('aria-label', I18n.t('back_to_top'));
  btn.setAttribute('data-tooltip', I18n.t('back_to_top'));
  btn.innerHTML = pvIcon('arrow-up', 18);
  btn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  document.body.appendChild(btn);

  window.addEventListener(
    'scroll',
    () => {
      btn.classList.toggle('visible', window.scrollY > 280);
    },
    { passive: true }
  );
}

/* ---------- Global Keyboard Shortcuts (registered once) ---------- */
let shortcutsRegistered = false;
function registerGlobalShortcuts() {
  if (shortcutsRegistered) return;
  shortcutsRegistered = true;
  document.addEventListener('keydown', (e) => {
    const tag = ((e.target && e.target.tagName) || '').toLowerCase();
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const input = document.getElementById('pv-quick-search-input');
      if (input) input.focus();
    } else if (!isTyping && e.key === '/') {
      const input = document.getElementById('pv-quick-search-input');
      if (input) {
        e.preventDefault();
        input.focus();
      }
    } else if (e.altKey && e.key.toLowerCase() === 't') {
      e.preventDefault();
      const next = ThemeService.toggle();
      Toast.info(I18n.t(next === 'dark' ? 'toast_theme_dark' : 'toast_theme_light'));
    } else if (e.altKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      I18n.toggle();
      Toast.info(I18n.t('toast_lang_changed'));
    } else if (e.key === 'Escape') {
      Modal.close();
      document.querySelectorAll('.pv-dropdown-panel.open, .pv-quick-search-results.open').forEach((el) => {
        el.classList.remove('open');
      });
    }
  });
}

/* ---------- Consistent App Shell (Collapsible Sidebar + Topbar + Profile Dropdown + Notifications + Quick Search + Footer) ---------- */
export function renderAppShell({ user, activeNav, breadcrumbs = [], onLangChange = null }) {
  initGlobalPreferences();
  registerGlobalShortcuts();
  mountBackToTop();

  const canAdmin = PermissionService.canAccessAdminPanel(user);
  const inAdminArea = String(activeNav || '').startsWith('admin-');
  const isAdmin = canAdmin && (inAdminArea || user.role === ROLES.ADMIN);
  const isDark = ThemeService.isDark();

  const incomingSharesCount = DataRepository.getAll('shares').filter(
    (s) => Number(s.recipient_id) === Number(user.id) && !s.is_revoked
  ).length;

  const researcherMenu = [
    { id: 'dashboard', label: I18n.t('nav_dashboard'), icon: 'squares-four', href: resolvePath('pages/researcher/dashboard.html') },
    { id: 'papers', label: I18n.t('nav_papers'), icon: 'books', href: resolvePath('pages/researcher/papers.html') },
    { id: 'search', label: I18n.pick('جست‌وجوی پیشرفته', 'Advanced Search'), icon: 'magnifying-glass', href: resolvePath('pages/researcher/search.html') },
    { id: 'paper-form', label: I18n.t('nav_paper_form'), icon: 'file-plus', href: resolvePath('pages/researcher/paper-form.html') },
    { id: 'reading-lists', label: I18n.t('nav_reading_lists'), icon: 'bookmark-simple', href: resolvePath('pages/researcher/reading-lists.html') },
    {
      id: 'collaboration',
      label: I18n.t('nav_collaboration'),
      icon: 'chat-circle-dots',
      href: resolvePath('pages/researcher/collaboration.html'),
      badge: incomingSharesCount > 0 ? incomingSharesCount : null
    },
    { id: 'profile', label: I18n.t('nav_profile'), icon: 'user-circle', href: resolvePath('pages/researcher/profile.html') }
  ];

  const adminMenuAll = [
    { id: 'admin-dashboard', label: I18n.t('nav_admin_dashboard'), icon: 'squares-four', href: resolvePath('pages/admin/dashboard.html'), perm: null },
    { id: 'admin-categories', label: I18n.pick('مدیریت موضوعات و دسته‌بندی‌ها', 'Scientific Topics'), icon: 'tag', href: resolvePath('pages/admin/categories.html'), perm: 'categories.view' },
        { id: 'admin-wisdom', label: I18n.pick('مدیریت آیات و احادیث', 'Verses & Hadiths'), icon: 'book-open', href: resolvePath('pages/admin/wisdom.html') },
    { id: 'admin-moderation', label: I18n.t('nav_admin_moderation'), icon: 'users', href: resolvePath('pages/admin/moderation.html'), perm: 'users.view' },
    { id: 'admin-roles', label: I18n.pick('نقش‌ها و سطح دسترسی', 'Roles & Permissions'), icon: 'shield-check', href: resolvePath('pages/admin/roles.html'), perm: 'roles.view' },
    { id: 'admin-reports', label: I18n.t('nav_admin_reports'), icon: 'chart-line-up', href: resolvePath('pages/admin/reports.html'), perm: 'reports.view' },
    { id: 'profile', label: I18n.t('nav_admin_profile'), icon: 'user-circle', href: resolvePath('pages/researcher/profile.html'), perm: null }
  ];
  const adminMenu = adminMenuAll.filter((m) => !m.perm || PermissionService.hasRbacPermission(user, m.perm));

  const menu = (canAdmin && (inAdminArea || (user.role === ROLES.ADMIN && activeNav === 'profile'))) ? adminMenu : researcherMenu;
  const sidebarEl = document.getElementById('pv-sidebar-mount');
  const topbarEl = document.getElementById('pv-topbar-mount');
  const footerEl = document.getElementById('pv-footer-mount');

  if (sidebarEl) {
    sidebarEl.innerHTML = `
      <div class="pv-sidebar-backdrop" id="pv-sidebar-backdrop"></div>
      <aside class="pv-sidebar" id="pv-sidebar" aria-label="${escapeHtml(I18n.pick('منوی اصلی سامانه', 'Main navigation'))}">
        <a href="${resolvePath(isAdmin ? 'pages/admin/dashboard.html' : 'pages/researcher/dashboard.html')}" class="pv-sidebar-brand">
          <img src="${resolvePath('assets/logos/peyvand-logo.svg')}" alt="PEYVAND Logo">
          <div class="pv-brand-text">
            <div class="pv-brand-title">${escapeHtml(I18n.t('brand_title'))}</div>
            <span class="pv-brand-sub">${escapeHtml(I18n.t('brand_slogan'))}</span>
          </div>
        </a>
        <nav class="pv-sidebar-nav">
          <div class="pv-nav-section-label">${escapeHtml(isAdmin ? I18n.t('nav_admin_section') : I18n.t('nav_researcher_section'))}</div>
          ${menu
            .map(
              (item) => `
            <a href="${item.href}" class="pv-nav-link ${activeNav === item.id ? 'active' : ''}" ${activeNav === item.id ? 'aria-current="page"' : ''} title="${escapeHtml(item.label)}">
              <span class="pv-nav-icon" aria-hidden="true">${pvIcon(item.icon, 21)}</span>
              <span class="pv-nav-text">${escapeHtml(item.label)}</span>
              ${item.badge ? `<span class="pv-nav-badge">${item.badge}</span>` : ''}
            </a>
          `
            )
            .join('')}
          <div class="pv-nav-section-label mt-2">${escapeHtml(I18n.t('nav_public_section'))}</div>
          <a href="${resolvePath('index.html')}" class="pv-nav-link" title="${escapeHtml(I18n.t('nav_landing'))}">
            <span class="pv-nav-icon" aria-hidden="true">${pvIcon('house', 21)}</span>
            <span class="pv-nav-text">${escapeHtml(I18n.t('nav_landing'))}</span>
          </a>
          <button type="button" class="pv-nav-link" id="pv-reset-demo-btn" title="${escapeHtml(I18n.t('nav_reset_demo'))}">
            <span class="pv-nav-icon" aria-hidden="true">${pvIcon('refresh', 21)}</span>
            <span class="pv-nav-text">${escapeHtml(I18n.t('nav_reset_demo'))}</span>
          </button>
        </nav>
        <div class="pv-sidebar-footer">
          <div class="pv-user-mini">
            ${AvatarService.renderAvatar(user, 38)}
            <div class="pv-user-mini-info" style="min-width:0;">
              <div class="pv-user-mini-name">${escapeHtml(user.full_name)}</div>
              <div class="pv-user-mini-role">${escapeHtml((RbacService.getUserRole(user.id)?.name) || I18n.t(`role_${user.role}`))}</div>
            </div>
          </div>
          <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm w-100" id="pv-logout-btn" title="${escapeHtml(I18n.t('nav_logout'))}">
            ${pvIcon('sign-out', 16)}
            <span class="pv-nav-text">${escapeHtml(I18n.t('nav_logout'))}</span>
          </button>
        </div>
      </aside>
    `;
  }

  const unreadCount = NotificationService.getUnreadCount(user.id);

  if (topbarEl) {
    const crumbItems = breadcrumbs
      .map((c, idx) => {
        const isLast = idx === breadcrumbs.length - 1;
        if (isLast || !c.href) {
          return `<li class="current" aria-current="page">${escapeHtml(c.label)}</li>`;
        }
        return `<li><a href="${c.href}">${escapeHtml(c.label)}</a></li>`;
      })
      .join('');

    topbarEl.innerHTML = `
      <header class="pv-topbar">
        <div class="pv-topbar-right">
          <button type="button" class="pv-menu-toggle" id="pv-menu-toggle" aria-label="${escapeHtml(I18n.t('nav_open_menu'))}">${pvIcon('sidebar-simple', 19)}</button>
          <button type="button" class="pv-btn pv-btn-secondary pv-btn-icon" id="pv-sidebar-collapse-btn" data-tooltip="${escapeHtml(I18n.pick('جمع / باز کردن منو', 'Toggle sidebar'))}" aria-label="${escapeHtml(I18n.pick('جمع / باز کردن منو', 'Toggle sidebar'))}">${pvIcon('sidebar-simple', 18)}</button>
          <ol class="pv-breadcrumb">${crumbItems}</ol>
        </div>

        <div class="pv-quick-search-wrap">
          <span class="pv-quick-search-icon" aria-hidden="true">${pvIcon('magnifying-glass', 16)}</span>
          <input
            type="search"
            id="pv-quick-search-input"
            class="pv-quick-search-input"
            placeholder="${escapeHtml(I18n.t('quick_search_placeholder'))}"
            autocomplete="off"
            aria-label="${escapeHtml(I18n.t('quick_search_placeholder'))}"
          >
          <span class="pv-quick-search-kbd">Ctrl+K</span>
          <div class="pv-quick-search-results" id="pv-quick-search-results"></div>
        </div>

        <div class="pv-topbar-actions">
          ${
            !isAdmin
              ? `<a href="${resolvePath('pages/researcher/paper-form.html')}" class="pv-btn pv-btn-primary pv-btn-sm">
                  ${pvIcon('file-plus', 16)}
                  <span class="pv-btn-label">${escapeHtml(I18n.t('nav_quick_add'))}</span>
                </a>`
              : ''
          }
          <button
            type="button"
            class="pv-btn pv-btn-secondary pv-btn-icon"
            id="pv-lang-toggle"
            data-tooltip="${escapeHtml(I18n.t('lang_toggle_tooltip'))}"
            aria-label="${escapeHtml(I18n.t('lang_toggle_tooltip'))}"
            style="font-size:0.75rem;font-weight:700;"
          >${escapeHtml(I18n.t('lang_toggle_label'))}</button>

          <button
            type="button"
            class="pv-btn pv-btn-secondary pv-btn-icon"
            id="pv-theme-toggle"
            data-tooltip="${escapeHtml(isDark ? I18n.t('theme_toggle_light') : I18n.t('theme_toggle_dark'))}"
            aria-label="${escapeHtml(isDark ? I18n.t('theme_toggle_light') : I18n.t('theme_toggle_dark'))}"
          >${pvIcon(isDark ? 'sun' : 'moon', 18)}</button>

          <div class="pv-dropdown-wrap">
            <button
              type="button"
              class="pv-btn pv-btn-secondary pv-btn-icon"
              id="pv-notif-btn"
              data-tooltip="${escapeHtml(I18n.t('notif_title'))}"
              aria-label="${escapeHtml(I18n.t('notif_title'))}"
            >
              ${pvIcon('bell', 18)}
              ${unreadCount > 0 ? `<span class="pv-notif-badge pv-notif-dot" id="pv-notif-count">${unreadCount}</span>` : ''}
            </button>
            <div class="pv-dropdown-panel" id="pv-notif-panel" role="region" aria-label="${escapeHtml(I18n.t('notif_title'))}"></div>
          </div>

          <div class="pv-dropdown-wrap">
            <button
              type="button"
              class="pv-btn pv-btn-secondary pv-btn-sm"
              id="pv-profile-btn"
              aria-haspopup="true"
              aria-expanded="false"
              style="padding:0.25rem 0.5rem;border-radius:var(--pv-radius-pill);"
            >
              ${AvatarService.renderAvatar(user, 28)}
              <span class="pv-btn-label" style="font-size:0.8rem;">${escapeHtml(user.full_name.split(' ')[0])}</span>
            </button>
            <div class="pv-dropdown-panel pv-profile-menu" id="pv-profile-menu" role="menu">
              <div style="padding:0.75rem 0.9rem;border-bottom:1px solid var(--pv-border);">
                <div class="fw-bold text-sm">${escapeHtml(user.full_name)}</div>
                <div class="text-xs text-muted" dir="ltr" style="text-align:right;">${user.username ? '@' + escapeHtml(user.username) + ' · ' : ''}${escapeHtml(user.email)}</div>
                <span class="pv-badge pv-badge-primary mt-1" style="font-size:0.7rem;">${escapeHtml((RbacService.getUserRole(user.id)?.name) || I18n.t(`role_${user.role}`))}</span>
              </div>
              <div style="padding:0.4rem;">
                ${
                  canAdmin
                    ? inAdminArea
                      ? `<a href="${resolvePath('pages/researcher/dashboard.html')}" class="pv-btn pv-btn-ghost pv-btn-sm w-100" style="justify-content:flex-start;">
                          ${pvIcon('books', 16)} <span>${escapeHtml(I18n.pick('ورود به فضای پژوهشگر', 'Researcher Workspace'))}</span>
                        </a>`
                      : `<a href="${resolvePath('pages/admin/dashboard.html')}" class="pv-btn pv-btn-ghost pv-btn-sm w-100" style="justify-content:flex-start;color:var(--pv-primary);font-weight:700;">
                          ${pvIcon('shield-check', 16)} <span>${escapeHtml(I18n.pick('ورود به پنل مدیریت', 'Enter Admin Panel'))}</span>
                        </a>`
                    : ''
                }
                <a href="${resolvePath('pages/researcher/profile.html')}" class="pv-btn pv-btn-ghost pv-btn-sm w-100" style="justify-content:flex-start;">
                  ${pvIcon('user-circle', 16)} <span>${escapeHtml(I18n.t('nav_profile'))}</span>
                </a>
                <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm w-100" id="pv-help-btn" style="justify-content:flex-start;">
                  ${pvIcon('info', 16)} <span>${escapeHtml(I18n.t('onboarding_btn_tooltip'))}</span>
                </button>
                <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm w-100 text-danger" id="pv-profile-logout-btn" style="justify-content:flex-start;">
                  ${pvIcon('sign-out', 16)} <span>${escapeHtml(I18n.t('nav_logout'))}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>
    `;
  }

  if (footerEl) {
    footerEl.innerHTML = `
      <footer class="pv-footer">
        <span>${escapeHtml(I18n.t('footer_left'))}</span>
        <span>${escapeHtml(I18n.t('footer_right'))}</span>
      </footer>
    `;
  }

  // Mobile sidebar drawer toggle
  const sidebar = document.getElementById('pv-sidebar');
  const backdrop = document.getElementById('pv-sidebar-backdrop');
  const toggleBtn = document.getElementById('pv-menu-toggle');
  if (toggleBtn && sidebar && backdrop) {
    const closeDrawer = () => {
      sidebar.classList.remove('open');
      backdrop.classList.remove('open');
    };
    toggleBtn.addEventListener('click', () => {
      sidebar.classList.toggle('open');
      backdrop.classList.toggle('open');
    });
    backdrop.addEventListener('click', closeDrawer);
  }

  // Desktop Collapsible Sidebar Toggle
  const collapseBtn = document.getElementById('pv-sidebar-collapse-btn');
  if (collapseBtn) {
    collapseBtn.addEventListener('click', () => {
      const collapsed = document.body.classList.toggle('pv-sidebar-collapsed');
      try {
        localStorage.setItem(SIDEBAR_COLLAPSE_KEY, collapsed ? '1' : '0');
      } catch {
        // Ignore storage error
      }
    });
  }

  // Theme Toggle
  const themeBtn = document.getElementById('pv-theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = ThemeService.toggle();
      themeBtn.innerHTML = pvIcon(next === 'dark' ? 'sun' : 'moon', 18);
      const tip = next === 'dark' ? I18n.t('theme_toggle_light') : I18n.t('theme_toggle_dark');
      themeBtn.setAttribute('data-tooltip', tip);
      themeBtn.setAttribute('aria-label', tip);
      Toast.info(I18n.t(next === 'dark' ? 'toast_theme_dark' : 'toast_theme_light'));
    });
  }

  // Language Toggle
  const langBtn = document.getElementById('pv-lang-toggle');
  if (langBtn) {
    langBtn.addEventListener('click', () => {
      I18n.toggle();
      Toast.info(I18n.t('toast_lang_changed'));
      if (typeof onLangChange === 'function') {
        onLangChange();
      } else {
        window.location.reload();
      }
    });
  }

  // Profile Menu Dropdown
  const profileBtn = document.getElementById('pv-profile-btn');
  const profileMenu = document.getElementById('pv-profile-menu');
  if (profileBtn && profileMenu) {
    profileBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = profileMenu.classList.toggle('open');
      profileBtn.setAttribute('aria-expanded', String(open));
      const np = document.getElementById('pv-notif-panel');
      if (np) np.classList.remove('open');
    });
    document.addEventListener('click', (e) => {
      if (!profileMenu.contains(e.target) && !profileBtn.contains(e.target)) {
        profileMenu.classList.remove('open');
        profileBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // Help / Onboarding button
  const helpBtn = document.getElementById('pv-help-btn');
  if (helpBtn) {
    helpBtn.addEventListener('click', () => {
      if (profileMenu) profileMenu.classList.remove('open');
      openOnboardingModal();
    });
  }

  // Notification Bell Dropdown
  const notifBtn = document.getElementById('pv-notif-btn');
  const notifPanel = document.getElementById('pv-notif-panel');
  const renderNotifications = () => {
    if (!notifPanel) return;
    const list = NotificationService.getForUser(user.id);
    const unread = list.filter((n) => !n.read).length;
    const badge = document.getElementById('pv-notif-count');
    if (badge) {
      if (unread > 0) badge.textContent = String(unread);
      else badge.remove();
    }
    notifPanel.innerHTML = `
      <div class="pv-notif-header">
        <strong>${escapeHtml(I18n.t('notif_title'))} (${unread})</strong>
        ${
          unread > 0
            ? `<button type="button" class="pv-btn pv-btn-ghost pv-btn-sm" id="pv-notif-mark-all">${escapeHtml(I18n.t('notif_mark_all'))}</button>`
            : ''
        }
      </div>
      <div class="pv-notif-list">
        ${
          list.length === 0
            ? `<div class="text-center text-muted text-sm" style="padding:1.5rem;">${escapeHtml(I18n.t('notif_empty'))}</div>`
            : list
                .slice(0, 12)
                .map(
                  (n) => `
              <div class="pv-notif-item ${n.read ? '' : 'unread'}" data-notif-id="${n.id}" data-notif-link="${escapeHtml(n.link || '')}">
                <div class="pv-notif-icon">${pvIcon(n.type === 'share' ? 'share-network' : n.type === 'comment' ? 'chat-circle-dots' : 'bell', 18)}</div>
                <div style="min-width:0;flex:1;">
                  <div class="fw-bold text-sm">${escapeHtml(I18n.isEn() ? n.title_en : n.title_fa)}</div>
                  <div class="text-xs text-muted mt-1">${escapeHtml(I18n.isEn() ? n.body_en : n.body_fa)}</div>
                  <div class="text-xs text-muted mt-1">${escapeHtml(formatPersianDateTime(n.created_at))}</div>
                </div>
              </div>
            `
                )
                .join('')
        }
      </div>
    `;
    const markAllBtn = notifPanel.querySelector('#pv-notif-mark-all');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        NotificationService.markAllRead(user.id);
        renderNotifications();
      });
    }
    notifPanel.querySelectorAll('.pv-notif-item').forEach((item) => {
      item.addEventListener('click', () => {
        const nid = Number(item.dataset.notifId);
        const link = item.dataset.notifLink;
        NotificationService.markRead(nid);
        renderNotifications();
        if (link) window.location.href = resolvePath(link);
      });
    });
  };

  if (notifBtn && notifPanel) {
    notifBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (profileMenu) profileMenu.classList.remove('open');
      renderNotifications();
      notifPanel.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
      if (!notifPanel.contains(e.target) && !notifBtn.contains(e.target)) {
        notifPanel.classList.remove('open');
      }
    });
  }

  // Global Quick Search (Two-level: Instant Dropdown + Recent History + Enter -> Advanced Search)
  const qsInput = document.getElementById('pv-quick-search-input');
  const qsResults = document.getElementById('pv-quick-search-results');
  if (qsInput && qsResults) {
    const getSearchHistory = () => {
      try {
        const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
        return raw ? JSON.parse(raw) : [];
      } catch {
        return [];
      }
    };
    const pushSearchHistory = (term) => {
      const clean = (term || '').trim();
      if (clean.length < 2) return;
      const list = getSearchHistory().filter((t) => t !== clean);
      list.unshift(clean);
      try {
        localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(list.slice(0, 6)));
      } catch {
        // ignore
      }
    };

    let qsTimer = null;
    const renderHistoryDropdown = () => {
      const hist = getSearchHistory();
      if (hist.length === 0) {
        qsResults.classList.remove('open');
        return;
      }
      qsResults.innerHTML = `
        <div class="pv-search-history">
          <span class="text-xs text-muted" style="width:100%;">جست‌وجوهای اخیر:</span>
          ${hist.map((h) => `<button type="button" class="pv-chip-btn pv-qs-hist-chip" data-term="${escapeHtml(h)}">${escapeHtml(h)}</button>`).join('')}
        </div>
        <a class="pv-qs-item" href="${resolvePath('pages/researcher/search.html')}">
          <span class="text-xs fw-bold" style="color:var(--pv-primary);">باز کردن صفحه جست‌وجوی پیشرفته ←</span>
          ${pvIcon('magnifying-glass', 14)}
        </a>
      `;
      qsResults.querySelectorAll('.pv-qs-hist-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          qsInput.value = btn.dataset.term;
          runQuickSearch();
        });
      });
      qsResults.classList.add('open');
    };

    const runQuickSearch = () => {
      const rawVal = qsInput.value.trim();
      const q = normalizeText(rawVal);
      if (!q) {
        renderHistoryDropdown();
        return;
      }
      const tokens = q.split(' ').filter(Boolean);
      const shares = DataRepository.getAll('shares').filter((s) => s.recipient_id === user.id && !s.is_revoked);
      const sharedIds = new Set(shares.map((s) => s.paper_id));
      const catMap = new Map(DataRepository.getAll('categories').map((c) => [c.id, c.name]));
      const summaryMap = new Map(DataRepository.getAll('summaries').map((s) => [s.paper_id, s]));

      const matchedPages = menu
        .filter((m) => normalizeText(`${m.label} ${m.id}`).includes(q))
        .slice(0, 3);

      // Respect BR-01 & BR-04: ONLY accessible papers & public summaries (never private notes!)
      const papers = DataRepository.getAll('papers')
        .filter((p) => isAdmin || p.owner_id === user.id || sharedIds.has(p.id))
        .filter((p) => {
          const sum = summaryMap.get(p.id);
          const hay = normalizeText(`${p.title} ${p.authors} ${p.doi || ''} ${catMap.get(p.category_id) || ''} ${sum?.summary_text || ''}`);
          return tokens.every((tok) => hay.includes(tok));
        })
        .slice(0, 5);

      const allCats = DataRepository.getAll('categories');
      const matchedTopics = allCats
        .filter((c) => c.is_active && tokens.every((tok) => normalizeText(`${c.name} ${c.name_en || ''} ${c.description || ''}`).includes(tok)))
        .slice(0, 4);

      const matchedUsers = DataRepository.getAll('users')
        .filter((u) => (isAdmin || u.is_active) && normalizeText(`${u.full_name} ${u.email}`).includes(q))
        .slice(0, 2);

      if (matchedPages.length === 0 && papers.length === 0 && matchedUsers.length === 0 && matchedTopics.length === 0) {
        qsResults.innerHTML = `<div class="text-center text-muted text-sm" style="padding:0.9rem;">${escapeHtml(
          I18n.t('quick_search_empty')
        )}</div>`;
      } else {
        const pageRows = matchedPages
          .map(
            (m) => `
            <a class="pv-qs-item" href="${m.href}">
              <div style="min-width:0;">
                <div class="fw-bold" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(m.label)}</div>
                <div class="text-xs text-muted">${escapeHtml(I18n.pick('صفحه سامانه', 'App Page'))}</div>
              </div>
              <span class="pv-badge pv-badge-muted">${pvIcon(m.icon, 14)}</span>
            </a>
          `
          )
          .join('');
        const topicRows = matchedTopics
          .map((c) => {
            const parentObj = c.parent_id ? allCats.find((p) => Number(p.id) === Number(c.parent_id)) : null;
            return `
            <a class="pv-qs-item" href="${resolvePath(`pages/researcher/search.html?category=${c.id}`)}">
              <div style="min-width:0;">
                <div class="fw-bold" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(c.name)}</div>
                <div class="text-xs text-muted">${parentObj ? escapeHtml(parentObj.name + ' ← ') : 'حوزه اصلی علوم کامپیوتر'}${c.name_en ? ' • ' + escapeHtml(c.name_en) : ''}</div>
              </div>
              <span class="pv-badge pv-badge-completed">${pvIcon('tag', 14)}</span>
            </a>
          `;
          })
          .join('');
        const paperRows = papers
          .map(
            (p) => `
            <a class="pv-qs-item" href="${resolvePath(`pages/researcher/paper-detail.html?id=${p.id}`)}">
              <div style="min-width:0;">
                <div class="fw-bold" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.title)}</div>
                <div class="text-xs text-muted">${escapeHtml(p.authors)} (${p.publication_year})</div>
              </div>
              <span class="pv-badge pv-badge-primary">${pvIcon('file-pdf', 14)}</span>
            </a>
          `
          )
          .join('');
        const userRows = matchedUsers
          .map(
            (u) => `
            <a class="pv-qs-item" href="${resolvePath(isAdmin ? 'pages/admin/moderation.html' : 'pages/researcher/collaboration.html')}">
              <div class="d-flex align-center gap-2" style="min-width:0;">
                ${AvatarService.renderAvatar(u, 24)}
                <div style="min-width:0;">
                  <div class="fw-bold text-xs">${escapeHtml(u.full_name)}</div>
                  <div class="text-xs text-muted">${escapeHtml(I18n.pick('پژوهشگر سامانه', 'Platform Member'))}</div>
                </div>
              </div>
              <span class="pv-badge pv-badge-muted">${pvIcon('users', 13)}</span>
            </a>
          `
          )
          .join('');
        const advLink = `
          <a class="pv-qs-item" href="${resolvePath(`pages/researcher/search.html?q=${encodeURIComponent(rawVal)}`)}">
            <span class="text-xs fw-bold" style="color:var(--pv-primary);">جست‌وجوی پیشرفته برای «${escapeHtml(rawVal)}» (Enter) ←</span>
            ${pvIcon('magnifying-glass', 14)}
          </a>
        `;
        qsResults.innerHTML = pageRows + paperRows + userRows + advLink;
      }
      qsResults.classList.add('open');
    };

    qsInput.addEventListener('input', () => {
      clearTimeout(qsTimer);
      qsTimer = setTimeout(runQuickSearch, 150);
    });
    qsInput.addEventListener('focus', () => {
      if (qsInput.value.trim()) runQuickSearch();
      else renderHistoryDropdown();
    });
    qsInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && qsInput.value.trim()) {
        e.preventDefault();
        pushSearchHistory(qsInput.value);
        window.location.href = resolvePath(`pages/researcher/search.html?q=${encodeURIComponent(qsInput.value.trim())}`);
      }
    });
    document.addEventListener('click', (e) => {
      if (!qsResults.contains(e.target) && e.target !== qsInput) {
        qsResults.classList.remove('open');
      }
    });
  }

  // Logout (both sidebar & profile dropdown)
  const handleLogout = async () => {
    const ok = await Modal.confirm({
      title: I18n.t('confirm_logout_title'),
      message: I18n.t('confirm_logout_msg'),
      confirmText: I18n.t('nav_logout'),
      danger: false
    });
    if (!ok) return;
    AuthService.logout();
    window.location.replace(resolvePath('pages/public/auth.html?logged_out=1'));
  };
  const logoutBtn = document.getElementById('pv-logout-btn');
  if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);
  const profileLogoutBtn = document.getElementById('pv-profile-logout-btn');
  if (profileLogoutBtn) profileLogoutBtn.addEventListener('click', handleLogout);

  // Reset Demo Data
  const resetBtn = document.getElementById('pv-reset-demo-btn');
  if (resetBtn) {
    resetBtn.addEventListener('click', async () => {
      const ok = await Modal.confirm({
        title: I18n.t('confirm_reset_title'),
        message: I18n.t('confirm_reset_msg'),
        confirmText: I18n.t('btn_confirm'),
        danger: true
      });
      if (!ok) return;
      await StorageService.reset();
      NotificationService.reset();
      FavoriteService.clearAll();
      RecentViewService.clearAll();
      AvatarService.clearAll();
      try { localStorage.removeItem(SEARCH_HISTORY_KEY); } catch {}
      Toast.success(I18n.t('toast_reset_done'));
      setTimeout(() => window.location.reload(), 450);
    });
  }
}
