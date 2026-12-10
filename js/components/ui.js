/**
 * PEYVAND Shared UI Components (Upgraded Professional Edition)
 * Toast, Modal, Confirm, Status Badges, Skeleton, Empty State, Pagination,
 * App Shell with Light/Dark Toggle, FA/EN i18n Toggle, Notification Center,
 * Global Quick Search (Ctrl+K), Onboarding Guide, Keyboard Shortcuts, and Back-to-Top.
 */

import { READING_STATUS_META, ROLES, resolvePath } from '../config/constants.js';
import { escapeHtml, getInitials, formatPersianDateTime, normalizeText } from '../utils/helpers.js';
import { SessionService } from '../core/session.js';
import { StorageService, DataRepository } from '../core/storage.js';
import { ThemeService } from '../core/theme.js';
import { I18n } from '../core/i18n.js';
import { NotificationService } from '../services/notificationService.js';
import { FavoriteService } from '../services/favoriteService.js';

/* ---------- Initialize Theme & Language Early ---------- */
export function initGlobalPreferences() {
  ThemeService.init();
  I18n.init();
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
    const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
    const toast = document.createElement('div');
    toast.className = `pv-toast pv-toast-${type}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `
      <div class="d-flex align-center gap-2">
        <strong>${icons[type] || 'ℹ'}</strong>
        <span>${escapeHtml(message)}</span>
      </div>
      <button type="button" class="pv-btn pv-btn-ghost pv-btn-icon" aria-label="${escapeHtml(I18n.t('btn_close'))}" style="width:24px;height:24px;">✕</button>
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
          <button type="button" class="pv-btn pv-btn-ghost pv-btn-icon" id="pv-modal-close-btn" aria-label="${escapeHtml(I18n.t('btn_close'))}">✕</button>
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
  return `<span class="pv-badge ${meta.badgeClass}">${meta.icon} ${escapeHtml(label)}</span>`;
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
          <span>🎓</span>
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
  btn.textContent = '↑';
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
    const tag = (e.target && e.target.tagName || '').toLowerCase();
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

/* ---------- Consistent App Shell (Sidebar + Topbar + Breadcrumb + Notifications + Quick Search + Footer) ---------- */
export function renderAppShell({ user, activeNav, breadcrumbs = [], onLangChange = null }) {
  initGlobalPreferences();
  registerGlobalShortcuts();
  mountBackToTop();

  const isAdmin = user.role === ROLES.ADMIN;
  const isDark = ThemeService.isDark();

  const incomingSharesCount = isAdmin
    ? 0
    : DataRepository.getAll('shares').filter((s) => s.recipient_id === user.id && !s.is_revoked).length;

  const researcherMenu = [
    { id: 'dashboard', label: I18n.t('nav_dashboard'), icon: '📊', href: resolvePath('pages/researcher/dashboard.html') },
    { id: 'papers', label: I18n.t('nav_papers'), icon: '📚', href: resolvePath('pages/researcher/papers.html') },
    { id: 'paper-form', label: I18n.t('nav_paper_form'), icon: '➕', href: resolvePath('pages/researcher/paper-form.html') },
    { id: 'reading-lists', label: I18n.t('nav_reading_lists'), icon: '📑', href: resolvePath('pages/researcher/reading-lists.html') },
    {
      id: 'collaboration',
      label: I18n.t('nav_collaboration'),
      icon: '🤝',
      href: resolvePath('pages/researcher/collaboration.html'),
      badge: incomingSharesCount > 0 ? incomingSharesCount : null
    },
    { id: 'profile', label: I18n.t('nav_profile'), icon: '👤', href: resolvePath('pages/researcher/profile.html') }
  ];

  const adminMenu = [
    { id: 'admin-dashboard', label: I18n.t('nav_admin_dashboard'), icon: '🏛️', href: resolvePath('pages/admin/dashboard.html') },
    { id: 'admin-moderation', label: I18n.t('nav_admin_moderation'), icon: '🛡️', href: resolvePath('pages/admin/moderation.html') },
    { id: 'admin-reports', label: I18n.t('nav_admin_reports'), icon: '📈', href: resolvePath('pages/admin/reports.html') },
    { id: 'profile', label: I18n.t('nav_admin_profile'), icon: '👤', href: resolvePath('pages/researcher/profile.html') }
  ];

  const menu = isAdmin ? adminMenu : researcherMenu;
  const sidebarEl = document.getElementById('pv-sidebar-mount');
  const topbarEl = document.getElementById('pv-topbar-mount');
  const footerEl = document.getElementById('pv-footer-mount');

  if (sidebarEl) {
    sidebarEl.innerHTML = `
      <div class="pv-sidebar-backdrop" id="pv-sidebar-backdrop"></div>
      <aside class="pv-sidebar" id="pv-sidebar" aria-label="${escapeHtml(I18n.pick('منوی اصلی سامانه', 'Main navigation'))}">
        <a href="${resolvePath(isAdmin ? 'pages/admin/dashboard.html' : 'pages/researcher/dashboard.html')}" class="pv-sidebar-brand">
          <img src="${resolvePath('assets/logos/peyvand-logo.svg')}" alt="PEYVAND Logo">
          <div>
            <div class="pv-brand-title">${escapeHtml(I18n.t('brand_title'))}</div>
            <span class="pv-brand-sub">${escapeHtml(I18n.t('brand_slogan'))}</span>
          </div>
        </a>
        <nav class="pv-sidebar-nav">
          <div class="pv-nav-section-label">${escapeHtml(isAdmin ? I18n.t('nav_admin_section') : I18n.t('nav_researcher_section'))}</div>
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
          <div class="pv-nav-section-label mt-2">${escapeHtml(I18n.t('nav_public_section'))}</div>
          <a href="${resolvePath('index.html')}" class="pv-nav-link">
            <span class="pv-nav-icon" aria-hidden="true">🏠</span>
            <span>${escapeHtml(I18n.t('nav_landing'))}</span>
          </a>
          <button type="button" class="pv-nav-link" id="pv-reset-demo-btn">
            <span class="pv-nav-icon" aria-hidden="true">🔄</span>
            <span>${escapeHtml(I18n.t('nav_reset_demo'))}</span>
          </button>
        </nav>
        <div class="pv-sidebar-footer">
          <div class="pv-user-mini">
            <div class="pv-avatar">${escapeHtml(getInitials(user.full_name))}</div>
            <div style="min-width:0;">
              <div class="pv-user-mini-name">${escapeHtml(user.full_name)}</div>
              <div class="pv-user-mini-role">${escapeHtml(I18n.t(`role_${user.role}`))}</div>
            </div>
          </div>
          <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm w-100" id="pv-logout-btn">
            ${escapeHtml(I18n.t('nav_logout'))}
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
          <button type="button" class="pv-menu-toggle" id="pv-menu-toggle" aria-label="${escapeHtml(I18n.t('nav_open_menu'))}">☰</button>
          <ol class="pv-breadcrumb">${crumbItems}</ol>
        </div>

        <div class="pv-quick-search-wrap">
          <span class="pv-quick-search-icon" aria-hidden="true">🔍</span>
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
              ? `<a href="${resolvePath('pages/researcher/paper-form.html')}" class="pv-btn pv-btn-gold pv-btn-sm">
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
            style="font-size:0.76rem;font-weight:700;"
          >${escapeHtml(I18n.t('lang_toggle_label'))}</button>

          <button
            type="button"
            class="pv-btn pv-btn-secondary pv-btn-icon"
            id="pv-theme-toggle"
            data-tooltip="${escapeHtml(isDark ? I18n.t('theme_toggle_light') : I18n.t('theme_toggle_dark'))}"
            aria-label="${escapeHtml(isDark ? I18n.t('theme_toggle_light') : I18n.t('theme_toggle_dark'))}"
          >${isDark ? '☀️' : '🌙'}</button>

          <div class="pv-dropdown-wrap">
            <button
              type="button"
              class="pv-btn pv-btn-secondary pv-btn-icon"
              id="pv-notif-btn"
              data-tooltip="${escapeHtml(I18n.t('notif_title'))}"
              aria-label="${escapeHtml(I18n.t('notif_title'))}"
            >
              🔔
              ${unreadCount > 0 ? `<span class="pv-notif-badge pv-notif-dot" id="pv-notif-count">${unreadCount}</span>` : ''}
            </button>
            <div class="pv-dropdown-panel" id="pv-notif-panel" role="region" aria-label="${escapeHtml(I18n.t('notif_title'))}"></div>
          </div>

          <button
            type="button"
            class="pv-btn pv-btn-secondary pv-btn-icon"
            id="pv-help-btn"
            data-tooltip="${escapeHtml(I18n.t('onboarding_btn_tooltip'))}"
            aria-label="${escapeHtml(I18n.t('onboarding_btn_tooltip'))}"
          >?</button>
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

  // Theme Toggle
  const themeBtn = document.getElementById('pv-theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = ThemeService.toggle();
      themeBtn.textContent = next === 'dark' ? '☀️' : '🌙';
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

  // Help / Onboarding button
  const helpBtn = document.getElementById('pv-help-btn');
  if (helpBtn) {
    helpBtn.addEventListener('click', () => openOnboardingModal());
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
                <div class="pv-notif-icon">${escapeHtml(n.icon || '🔔')}</div>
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
      renderNotifications();
      notifPanel.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
      if (!notifPanel.contains(e.target) && e.target !== notifBtn) {
        notifPanel.classList.remove('open');
      }
    });
  }

  // Global Quick Search
  const qsInput = document.getElementById('pv-quick-search-input');
  const qsResults = document.getElementById('pv-quick-search-results');
  if (qsInput && qsResults) {
    const runQuickSearch = () => {
      const q = normalizeText(qsInput.value);
      if (!q) {
        qsResults.classList.remove('open');
        return;
      }
      const shares = DataRepository.getAll('shares').filter((s) => s.recipient_id === user.id && !s.is_revoked);
      const sharedIds = new Set(shares.map((s) => s.paper_id));
      const papers = DataRepository.getAll('papers')
        .filter((p) => isAdmin || p.owner_id === user.id || sharedIds.has(p.id))
        .filter((p) => normalizeText(`${p.title} ${p.authors} ${p.doi || ''}`).includes(q))
        .slice(0, 6);

      if (papers.length === 0) {
        qsResults.innerHTML = `<div class="text-center text-muted text-sm" style="padding:0.9rem;">${escapeHtml(
          I18n.t('quick_search_empty')
        )}</div>`;
      } else {
        qsResults.innerHTML = papers
          .map(
            (p) => `
            <a class="pv-qs-item" href="${resolvePath(`pages/researcher/paper-detail.html?id=${p.id}`)}">
              <div style="min-width:0;">
                <div class="fw-bold" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.title)}</div>
                <div class="text-xs text-muted">${escapeHtml(p.authors)} (${p.publication_year})</div>
              </div>
              <span class="pv-badge pv-badge-primary">📄</span>
            </a>
          `
          )
          .join('');
      }
      qsResults.classList.add('open');
    };

    qsInput.addEventListener('input', runQuickSearch);
    qsInput.addEventListener('focus', () => {
      if (qsInput.value.trim()) runQuickSearch();
    });
    document.addEventListener('click', (e) => {
      if (!qsResults.contains(e.target) && e.target !== qsInput) {
        qsResults.classList.remove('open');
      }
    });
  }

  // Logout
  const logoutBtn = document.getElementById('pv-logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      const ok = await Modal.confirm({
        title: I18n.t('confirm_logout_title'),
        message: I18n.t('confirm_logout_msg'),
        confirmText: I18n.t('nav_logout'),
        danger: false
      });
      if (!ok) return;
      SessionService.logout();
      window.location.href = resolvePath('pages/public/auth.html');
    });
  }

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
      Toast.success(I18n.t('toast_reset_done'));
      setTimeout(() => window.location.reload(), 450);
    });
  }
}
