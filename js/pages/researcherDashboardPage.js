/**
 * Controller for PG-03: Researcher Dashboard (Modern Emerald Academic SaaS Edition)
 * Duotone SVG icons, Emerald Charts, Progress Bar, Suggested Next Reads, Favorites & Recent Notes.
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES, READING_STATUS } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { ReadingProgressService, ReadingListService } from '../services/studyService.js';
import { SharingService } from '../services/collaborationService.js';
import { FavoriteService } from '../services/favoriteService.js';
import { RecentViewService } from '../services/recentViewService.js';
import { I18n } from '../core/i18n.js';
import { renderAppShell, renderEmptyState, Toast } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { renderDonutChart, renderHorizontalBarChart } from '../components/charts.js';
import { escapeHtml, formatPersianDateTime } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth(ROLES.USER);
  if (!user) return;

  function mountShell() {
    renderAppShell({
      user,
      activeNav: 'dashboard',
      breadcrumbs: [
        { label: I18n.t('brand_short') },
        { label: I18n.t('nav_dashboard') }
      ],
      onLangChange: () => {
        mountShell();
        renderDashboard();
      }
    });
  }

  function renderDashboard() {
    const greetEl = document.getElementById('dash-greeting');
    if (greetEl) greetEl.textContent = I18n.t('dash_welcome', { name: user.full_name });

    const accessiblePapers = PaperService.getAccessiblePapers(user);
    const categories = new Map(CategoryService.getAll().map((c) => [c.id, c.name]));
    const myLists = ReadingListService.getMyLists(user.id);
    const sharedWithMe = SharingService.getPapersSharedWithMe(user.id);
    const favIds = new Set(FavoriteService.getIds(user.id));

    let queued = 0;
    let reading = 0;
    let completed = 0;
    const queuedPapers = [];
    accessiblePapers.forEach((p) => {
      const st = ReadingProgressService.getStatus(user.id, p.id);
      if (st === READING_STATUS.COMPLETED) completed++;
      else if (st === READING_STATUS.READING) reading++;
      else {
        queued++;
        queuedPapers.push(p);
      }
    });

    const total = accessiblePapers.length;
    const pctDone = total > 0 ? Math.round((completed / total) * 100) : 0;

    // KPIs with Duotone SVG icons
    document.getElementById('dash-kpis').innerHTML = `
      <div class="pv-stat-card">
        <div class="pv-stat-icon primary">${pvIcon('books', 24)}</div>
        <div>
          <div class="pv-stat-value">${total}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.t('dash_kpi_total'))}</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon queued">${pvIcon('clock', 24)}</div>
        <div>
          <div class="pv-stat-value" style="color:var(--pv-status-queued);">${queued}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.t('status_QUEUED'))}</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon reading">${pvIcon('book-open', 24)}</div>
        <div>
          <div class="pv-stat-value" style="color:var(--pv-status-reading);">${reading}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.t('dash_kpi_reading'))}</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon completed">${pvIcon('check-circle', 24)}</div>
        <div>
          <div class="pv-stat-value" style="color:var(--pv-status-completed);">${completed}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.t('dash_kpi_completed'))}</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon gold">${pvIcon('star', 24)}</div>
        <div>
          <div class="pv-stat-value" style="color:var(--pv-gold);">${favIds.size}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.t('dash_kpi_favorites'))}</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon primary">${pvIcon('bookmark-simple', 24)}</div>
        <div>
          <div class="pv-stat-value">${myLists.length} / ${sharedWithMe.length}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.pick('فهرست‌ها / اشتراکی‌ها', 'Lists / Shared'))}</div>
        </div>
      </div>
    `;

    // Overall Progress Bar + Emerald Donut Chart + Suggested Next Reads
    const chartEl = document.getElementById('dash-progress-chart');
    if (chartEl) {
      let progWrap = document.getElementById('dash-overall-progress');
      if (!progWrap) {
        progWrap = document.createElement('div');
        progWrap.id = 'dash-overall-progress';
        progWrap.className = 'mb-3';
        chartEl.parentElement.insertBefore(progWrap, chartEl);
      }
      progWrap.innerHTML = `
        <div class="d-flex justify-between align-center text-sm mb-1">
          <span class="fw-bold">${escapeHtml(I18n.t('dash_progress_title'))}</span>
          <span class="fw-bold" style="color:var(--pv-primary);">${pctDone}${I18n.pick('٪', '%')} (${completed}/${total})</span>
        </div>
        <div class="pv-progress">
          <div class="pv-progress-fill completed" style="width:${pctDone}%;"></div>
        </div>
      `;

      renderDonutChart(
        chartEl,
        [
          { label: I18n.t('status_QUEUED'), value: queued, color: '#0F766E' },
          { label: I18n.t('status_READING'), value: reading, color: '#D97706' },
          { label: I18n.t('status_COMPLETED'), value: completed, color: '#16A34A' }
        ],
        I18n.pick('مقاله', 'Papers')
      );

      // Suggested Next Reads strip below chart
      let nextWrap = document.getElementById('dash-next-reads');
      if (!nextWrap) {
        nextWrap = document.createElement('div');
        nextWrap.id = 'dash-next-reads';
        nextWrap.className = 'mt-3 pt-3';
        nextWrap.style.borderTop = '1px solid var(--pv-border)';
        chartEl.parentElement.appendChild(nextWrap);
      }
      if (queuedPapers.length > 0) {
        nextWrap.innerHTML = `
          <div class="text-xs fw-bold mb-2 d-flex align-center gap-1" style="color:var(--pv-primary);">
            ${pvIcon('target', 15)} <span>${escapeHtml(I18n.pick('پیشنهاد مطالعه بعدی (در صف)', 'Suggested Next Reads'))}</span>
          </div>
          ${queuedPapers
            .slice(0, 2)
            .map(
              (p) => `
            <a href="./paper-detail.html?id=${p.id}" class="d-flex justify-between align-center text-xs mb-1" style="padding:0.45rem 0.65rem;border-radius:var(--pv-radius-sm);background:var(--pv-surface-muted);color:var(--pv-text);">
              <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:78%;">${escapeHtml(p.title)}</span>
              <span class="pv-badge pv-badge-queued">${p.publication_year}</span>
            </a>
          `
            )
            .join('')}
        `;
      } else {
        nextWrap.innerHTML = '';
      }
    }

    // Recent papers with quick status dropdown
    const recent = [...accessiblePapers]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5);

    const recentEl = document.getElementById('dash-recent-papers');
    if (recentEl) {
      if (recent.length === 0) {
        recentEl.innerHTML = renderEmptyState({
          icon: 'file-pdf',
          title: I18n.pick('هنوز مقاله‌ای ثبت نشده است', 'No papers added yet'),
          description: I18n.pick('اولین مقاله پژوهشی خود را ثبت کنید تا چرخه مطالعه را آغاز نمایید.', 'Add your first research paper to get started.'),
          actionHtml: `<a href="./paper-form.html" class="pv-btn pv-btn-primary pv-btn-sm">${escapeHtml(I18n.t('nav_paper_form'))}</a>`
        });
      } else {
        recentEl.innerHTML = `
          <div class="pv-table-wrap">
            <table class="pv-table">
              <thead>
                <tr>
                  <th>${escapeHtml(I18n.pick('عنوان مقاله', 'Paper Title'))}</th>
                  <th>${escapeHtml(I18n.pick('دسته‌بندی', 'Category'))}</th>
                  <th>${escapeHtml(I18n.pick('وضعیت مطالعه شما', 'Your Status'))}</th>
                  <th>${escapeHtml(I18n.pick('عملیات', 'Action'))}</th>
                </tr>
              </thead>
              <tbody>
                ${recent
                  .map((p) => {
                    const st = ReadingProgressService.getStatus(user.id, p.id);
                    return `
                      <tr>
                        <td>
                          <a href="./paper-detail.html?id=${p.id}" class="fw-bold">${escapeHtml(p.title)}</a>
                          <div class="text-xs text-muted">${escapeHtml(p.authors)} (${p.publication_year})</div>
                        </td>
                        <td><span class="pv-badge pv-badge-muted">${escapeHtml(categories.get(p.category_id) || '—')}</span></td>
                        <td>
                          <select class="pv-select pv-quick-status" data-paper-id="${p.id}" style="padding:0.3rem 0.5rem;font-size:0.8rem;min-width:130px;" aria-label="${escapeHtml(I18n.pick('تغییر سریع وضعیت', 'Quick status'))}">
                            <option value="QUEUED" ${st === 'QUEUED' ? 'selected' : ''}>${escapeHtml(I18n.t('status_QUEUED'))}</option>
                            <option value="READING" ${st === 'READING' ? 'selected' : ''}>${escapeHtml(I18n.t('status_READING'))}</option>
                            <option value="COMPLETED" ${st === 'COMPLETED' ? 'selected' : ''}>${escapeHtml(I18n.t('status_COMPLETED'))}</option>
                          </select>
                        </td>
                        <td>
                          <a href="./paper-detail.html?id=${p.id}" class="pv-btn pv-btn-secondary pv-btn-sm">${escapeHtml(I18n.pick('میز کار', 'Open'))}</a>
                        </td>
                      </tr>
                    `;
                  })
                  .join('')}
              </tbody>
            </table>
          </div>
        `;

        recentEl.querySelectorAll('.pv-quick-status').forEach((sel) => {
          sel.addEventListener('change', (e) => {
            const pid = Number(e.target.dataset.paperId);
            const res = ReadingProgressService.updateStatus(user, pid, e.target.value);
            if (res.ok) {
              Toast.success(I18n.pick('وضعیت مطالعه شما به‌روزرسانی شد.', 'Reading status updated.'));
              renderDashboard();
            } else {
              Toast.error(res.error);
            }
          });
        });
      }
    }

    // Category Distribution Bar Chart
    const catChartEl = document.getElementById('dash-category-chart');
    if (catChartEl) {
      const catCounts = new Map();
      accessiblePapers.forEach((p) => {
        const name = categories.get(p.category_id) || I18n.pick('سایر', 'Other');
        catCounts.set(name, (catCounts.get(name) || 0) + 1);
      });
      const catRows = Array.from(catCounts.entries())
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value);
      renderHorizontalBarChart(catChartEl, catRows);
    }

    // Recently Viewed Papers (via RecentViewService)
    const rvEl = document.getElementById('dash-recent-views');
    if (rvEl) {
      const paperById = new Map(accessiblePapers.map((p) => [p.id, p]));
      const recentViewed = RecentViewService.getRecent(user.id)
        .map((entry) => ({ paper: paperById.get(entry.paperId), viewedAt: entry.viewedAt }))
        .filter((x) => Boolean(x.paper))
        .slice(0, 5);

      if (recentViewed.length === 0) {
        rvEl.innerHTML = renderEmptyState({
          icon: 'clock',
          title: I18n.pick('هنوز مقاله‌ای را اخیراً باز نکرده‌اید', 'No recently viewed papers'),
          description: I18n.pick('با باز کردن هر مقاله از کتابخانه، دسترسی سریع به آن در اینجا ثبت می‌شود.', 'Papers you open will appear here for quick access.')
        });
      } else {
        rvEl.innerHTML = recentViewed
          .map(
            (item) => `
            <div style="padding:0.6rem 0;border-bottom:1px solid var(--pv-border);display:flex;justify-content:space-between;align-items:center;gap:0.75rem;">
              <div style="min-width:0;">
                <a href="./paper-detail.html?id=${item.paper.id}" class="fw-bold text-sm" style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(item.paper.title)}</a>
                <div class="text-xs text-muted">${escapeHtml(categories.get(item.paper.category_id) || '—')} • ${escapeHtml(formatPersianDateTime(item.viewedAt))}</div>
              </div>
              <a href="./paper-detail.html?id=${item.paper.id}" class="pv-btn pv-btn-secondary pv-btn-sm">${escapeHtml(I18n.pick('ادامه', 'Open'))}</a>
            </div>
          `
          )
          .join('');
      }
    }

    // Shared With Me List
    const sharedEl = document.getElementById('dash-shared-list');
    if (sharedEl) {
      if (sharedWithMe.length === 0) {
        sharedEl.innerHTML = renderEmptyState({
          icon: 'share-network',
          title: I18n.pick('هنوز مقاله‌ای با شما به اشتراک گذاشته نشده است', 'No papers shared with you yet'),
          description: I18n.pick('مقالات اشتراکی سایر پژوهشگران و استاد راهنما در این بخش نمایش داده می‌شوند.', 'Papers shared by peers or advisors will appear here.')
        });
      } else {
        sharedEl.innerHTML = sharedWithMe
          .slice(0, 5)
          .map(
            (item) => `
            <div style="padding:0.65rem 0;border-bottom:1px solid var(--pv-border);display:flex;justify-content:space-between;align-items:center;gap:0.75rem;">
              <div style="min-width:0;">
                <a href="./paper-detail.html?id=${item.paper.id}" class="fw-bold text-sm">${escapeHtml(item.paper.title)}</a>
                <div class="text-xs text-muted">${escapeHtml(I18n.pick('اشتراک از:', 'Shared by:'))} ${escapeHtml(item.ownerName)}</div>
              </div>
              <a href="./paper-detail.html?id=${item.paper.id}" class="pv-btn pv-btn-secondary pv-btn-sm">${escapeHtml(I18n.pick('مشاهده', 'View'))}</a>
            </div>
          `
          )
          .join('');
      }
    }

    // Recent Activity Feed + Private Notes Preview
    const actEl = document.getElementById('dash-timeline');
    if (actEl) {
      const myLogs = DataRepository.getAll('activityLogs')
        .filter((l) => l.user_id === user.id)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 6);

      const myNotes = DataRepository.getAll('notes')
        .filter((n) => n.user_id === user.id)
        .sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at))
        .slice(0, 2);

      const notesHtml = myNotes.length
        ? `<div class="mb-3">
            <div class="text-xs fw-bold mb-2 d-flex align-center gap-1" style="color:var(--pv-primary);">${pvIcon('lock', 14)} <span>${escapeHtml(I18n.t('dash_recent_notes'))}</span></div>
            ${myNotes
              .map(
                (n) => `
              <div class="pv-note-item mb-2 text-xs">
                <div>${escapeHtml(String(n.note_body || '').slice(0, 110))}${String(n.note_body || '').length > 110 ? '...' : ''}</div>
              </div>
            `
              )
              .join('')}
          </div>`
        : '';

      actEl.innerHTML =
        notesHtml +
        (myLogs.length === 0
          ? `<div class="text-sm text-muted">${escapeHtml(I18n.pick('فعالیتی ثبت نشده است.', 'No recent activity.'))}</div>`
          : myLogs
              .map(
                (l) => `
              <div style="padding:0.55rem 0;border-bottom:1px solid var(--pv-border);">
                <div class="text-sm fw-bold">${escapeHtml(l.details || l.action)}</div>
                <div class="text-xs text-muted">${escapeHtml(formatPersianDateTime(l.created_at))}</div>
              </div>
            `
              )
              .join(''));
    }

    I18n.translateDOM(document);
  }

  mountShell();
  renderDashboard();
})();
