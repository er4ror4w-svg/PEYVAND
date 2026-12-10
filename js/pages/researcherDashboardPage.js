/**
 * Controller for PG-03: Researcher Dashboard
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES, READING_STATUS } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { ReadingProgressService, ReadingListService } from '../services/studyService.js';
import { SharingService } from '../services/collaborationService.js';
import { renderAppShell, renderStatusBadge, renderEmptyState, Toast } from '../components/ui.js';
import { renderDonutChart } from '../components/charts.js';
import { escapeHtml, formatPersianDateTime } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth(ROLES.USER);
  if (!user) return;

  renderAppShell({
    user,
    activeNav: 'dashboard',
    breadcrumbs: [{ label: 'سامانه پیوند' }, { label: 'داشبورد پژوهشگر' }]
  });

  document.getElementById('dash-greeting').textContent = `خوش آمدید، ${user.full_name}`;

  function renderDashboard() {
    const accessiblePapers = PaperService.getAccessiblePapers(user);
    const categories = new Map(CategoryService.getAll().map((c) => [c.id, c.name]));
    const myLists = ReadingListService.getMyLists(user.id);
    const sharedWithMe = SharingService.getPapersSharedWithMe(user.id);

    let queued = 0;
    let reading = 0;
    let completed = 0;
    accessiblePapers.forEach((p) => {
      const st = ReadingProgressService.getStatus(user.id, p.id);
      if (st === READING_STATUS.COMPLETED) completed++;
      else if (st === READING_STATUS.READING) reading++;
      else queued++;
    });

    // KPIs
    document.getElementById('dash-kpis').innerHTML = `
      <div class="pv-stat-card">
        <div>
          <div class="pv-stat-label">کل مقالات در دسترس</div>
          <div class="pv-stat-value">${accessiblePapers.length}</div>
        </div>
        <div class="pv-stat-icon" style="background:var(--pv-primary-soft);color:var(--pv-primary);">📚</div>
      </div>
      <div class="pv-stat-card">
        <div>
          <div class="pv-stat-label">در صف مطالعه</div>
          <div class="pv-stat-value" style="color:var(--pv-status-queued);">${queued}</div>
        </div>
        <div class="pv-stat-icon" style="background:var(--pv-status-queued-bg);color:var(--pv-status-queued);">◷</div>
      </div>
      <div class="pv-stat-card">
        <div>
          <div class="pv-stat-label">در حال مطالعه</div>
          <div class="pv-stat-value" style="color:var(--pv-status-reading);">${reading}</div>
        </div>
        <div class="pv-stat-icon" style="background:var(--pv-status-reading-bg);color:var(--pv-status-reading);">📖</div>
      </div>
      <div class="pv-stat-card">
        <div>
          <div class="pv-stat-label">مقالات تمام‌شده</div>
          <div class="pv-stat-value" style="color:var(--pv-status-completed);">${completed}</div>
        </div>
        <div class="pv-stat-icon" style="background:var(--pv-status-completed-bg);color:var(--pv-status-completed);">✓</div>
      </div>
      <div class="pv-stat-card">
        <div>
          <div class="pv-stat-label">فهرست‌های مطالعه من</div>
          <div class="pv-stat-value">${myLists.length}</div>
        </div>
        <div class="pv-stat-icon" style="background:var(--pv-gold-soft);color:var(--pv-gold);">📑</div>
      </div>
      <div class="pv-stat-card">
        <div>
          <div class="pv-stat-label">مقالات اشتراکی با من</div>
          <div class="pv-stat-value">${sharedWithMe.length}</div>
        </div>
        <div class="pv-stat-icon" style="background:var(--pv-primary-soft);color:var(--pv-primary);">🤝</div>
      </div>
    `;

    // Donut chart
    renderDonutChart(
      document.getElementById('dash-progress-chart'),
      [
        { label: 'در صف مطالعه', value: queued, color: '#0284C7' },
        { label: 'در حال مطالعه', value: reading, color: '#D97706' },
        { label: 'تمام‌شده', value: completed, color: '#15803D' }
      ],
      'مقاله'
    );

    // Recent papers with quick status dropdown
    const recent = [...accessiblePapers]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5);

    const recentEl = document.getElementById('dash-recent-papers');
    if (recent.length === 0) {
      recentEl.innerHTML = renderEmptyState({
        icon: '📄',
        title: 'هنوز مقاله‌ای ثبت نشده است',
        description: 'اولین مقاله پژوهشی خود را ثبت کنید تا چرخه مطالعه و خلاصه‌نویسی را آغاز نمایید.',
        actionHtml: '<a href="./paper-form.html" class="pv-btn pv-btn-primary pv-btn-sm">ثبت اولین مقاله</a>'
      });
    } else {
      recentEl.innerHTML = `
        <div class="pv-table-wrap">
          <table class="pv-table">
            <thead>
              <tr>
                <th>عنوان مقاله</th>
                <th>دسته‌بندی</th>
                <th>وضعیت مطالعه شما</th>
                <th>عملیات</th>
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
                      <td><span class="pv-badge pv-badge-neutral">${escapeHtml(categories.get(p.category_id) || '—')}</span></td>
                      <td>
                        <select class="pv-select pv-quick-status" data-paper-id="${p.id}" style="padding:0.3rem 0.5rem;font-size:0.8rem;min-width:130px;" aria-label="تغییر سریع وضعیت مطالعه">
                          <option value="QUEUED" ${st === 'QUEUED' ? 'selected' : ''}>در صف مطالعه</option>
                          <option value="READING" ${st === 'READING' ? 'selected' : ''}>در حال مطالعه</option>
                          <option value="COMPLETED" ${st === 'COMPLETED' ? 'selected' : ''}>تمام‌شده</option>
                        </select>
                      </td>
                      <td>
                        <a href="./paper-detail.html?id=${p.id}" class="pv-btn pv-btn-secondary pv-btn-sm">میز کار</a>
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
            Toast.success('وضعیت مطالعه شخصی شما به‌روزرسانی شد.');
            renderDashboard();
          } else {
            Toast.error(res.error);
          }
        });
      });
    }

    // Shared with me
    const sharedEl = document.getElementById('dash-shared-list');
    if (sharedWithMe.length === 0) {
      sharedEl.innerHTML = renderEmptyState({
        icon: '🤝',
        title: 'مقاله اشتراکی جدیدی وجود ندارد',
        description: 'وقتی استاد یا هم‌کلاسی مقاله‌ای را با شما به اشتراک بگذارد، در اینجا نمایش داده می‌شود.'
      });
    } else {
      sharedEl.innerHTML = sharedWithMe
        .slice(0, 4)
        .map(
          (item) => `
          <div class="d-flex justify-between align-center gap-2" style="padding:0.65rem 0;border-bottom:1px solid var(--pv-border);">
            <div>
              <a href="./paper-detail.html?id=${item.paper.id}" class="fw-bold text-sm">${escapeHtml(item.paper.title)}</a>
              <div class="text-xs text-muted">اشتراک‌گذاری توسط: ${escapeHtml(item.ownerName)}</div>
            </div>
            ${renderStatusBadge(ReadingProgressService.getStatus(user.id, item.paper.id))}
          </div>
        `
        )
        .join('');
    }

    // Activity timeline
    const logs = DataRepository.getAll('activityLogs')
      .filter((l) => l.user_id === user.id || sharedWithMe.some((s) => s.paper.id === l.entity_id))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 6);

    const timelineEl = document.getElementById('dash-timeline');
    if (logs.length === 0) {
      timelineEl.innerHTML = renderEmptyState({ icon: '🕒', title: 'فعالیتی ثبت نشده است' });
    } else {
      timelineEl.innerHTML = logs
        .map(
          (l) => `
          <div style="padding:0.55rem 0;border-bottom:1px solid var(--pv-border);">
            <div class="text-sm">${escapeHtml(l.description)}</div>
            <div class="text-xs text-muted">${formatPersianDateTime(l.created_at)}</div>
          </div>
        `
        )
        .join('');
    }
  }

  renderDashboard();
})();
