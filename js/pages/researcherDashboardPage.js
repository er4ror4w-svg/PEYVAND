/**
 * Controller for PG-03: Researcher Dashboard (Upgraded Bilingual + Progress Bar + Favorites + Recent Notes)
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES, READING_STATUS } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { ReadingProgressService, ReadingListService, PrivateNoteService } from '../services/studyService.js';
import { SharingService } from '../services/collaborationService.js';
import { FavoriteService } from '../services/favoriteService.js';
import { I18n } from '../core/i18n.js';
import { renderAppShell, renderEmptyState, Toast } from '../components/ui.js';
import { renderDonutChart } from '../components/charts.js';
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
    accessiblePapers.forEach((p) => {
      const st = ReadingProgressService.getStatus(user.id, p.id);
      if (st === READING_STATUS.COMPLETED) completed++;
      else if (st === READING_STATUS.READING) reading++;
      else queued++;
    });

    const total = accessiblePapers.length;
    const pctDone = total > 0 ? Math.round((completed / total) * 100) : 0;

    // KPIs
    document.getElementById('dash-kpis').innerHTML = `
      <div class="pv-stat-card">
        <div class="pv-stat-icon primary">📚</div>
        <div>
          <div class="pv-stat-value">${total}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.t('dash_kpi_total'))}</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon queued">◷</div>
        <div>
          <div class="pv-stat-value" style="color:var(--pv-status-queued);">${queued}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.t('status_QUEUED'))}</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon reading">📖</div>
        <div>
          <div class="pv-stat-value" style="color:var(--pv-status-reading);">${reading}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.t('dash_kpi_reading'))}</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon completed">✓</div>
        <div>
          <div class="pv-stat-value" style="color:var(--pv-status-completed);">${completed}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.t('dash_kpi_completed'))}</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon gold">⭐</div>
        <div>
          <div class="pv-stat-value" style="color:var(--pv-gold);">${favIds.size}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.t('dash_kpi_favorites'))}</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon primary">📑</div>
        <div>
          <div class="pv-stat-value">${myLists.length} / ${sharedWithMe.length}</div>
          <div class="pv-stat-label">${escapeHtml(I18n.pick('فهرست‌ها / اشتراکی‌ها', 'Lists / Shared'))}</div>
        </div>
      </div>
    `;

    // Overall Progress Bar Card (inject above chart if not present)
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
          <span class="fw-bold text-success">${pctDone}${I18n.pick('٪', '%')} (${completed}/${total})</span>
        </div>
        <div class="pv-progress">
          <div class="pv-progress-fill completed" style="width:${pctDone}%;"></div>
        </div>
      `;

      renderDonutChart(
        chartEl,
        [
          { label: I18n.t('status_QUEUED'), value: queued, color: '#0284C7' },
          { label: I18n.t('status_READING'), value: reading, color: '#D97706' },
          { label: I18n.t('status_COMPLETED'), value: completed, color: '#15803D' }
        ],
        I18n.pick('مقاله', 'Papers')
      );
    }

    // Recent papers with quick status dropdown
    const recent = [...accessiblePapers]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5);

    const recentEl = document.getElementById('dash-recent-papers');
    if (recentEl) {
      if (recent.length === 0) {
        recentEl.innerHTML = renderEmptyState({
          icon: '📄',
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


    // Shared With Me List
    const sharedEl = document.getElementById('dash-shared-list');
    if (sharedEl) {
      if (sharedWithMe.length === 0) {
        sharedEl.innerHTML = renderEmptyState({
          icon: '🤝',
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

    // Recent Activity Feed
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
            <div class="text-xs fw-bold text-gold mb-2">🔒 ${escapeHtml(I18n.t('dash_recent_notes'))}</div>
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

    // Translate static HTML labels
    I18n.translateDOM(document);
  }

  mountShell();
  renderDashboard();
})();
