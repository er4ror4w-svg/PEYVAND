/**
 * Controller for PG-12: Admin Analytical Reports (FR-14 — RP-01, RP-02, RP-03, RP-04)
 */

import { StorageService } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { CategoryService } from '../services/paperService.js';
import { ReportService } from '../services/reportService.js';
import { renderAppShell, renderEmptyState } from '../components/ui.js';
import { renderHorizontalBarChart, renderDonutChart } from '../components/charts.js';
import { escapeHtml, formatPersianDate, formatPersianDateTime } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const admin = AccessControl.requireAuth(ROLES.ADMIN);
  if (!admin) return;

  renderAppShell({
    user: admin,
    activeNav: 'admin-reports',
    breadcrumbs: [
      { label: 'پنل مدیریت', href: './dashboard.html' },
      { label: 'گزارش‌های آماری (RP-01 تا RP-04)' }
    ]
  });

  // Populate category filters for RP-03 & RP-04
  const cats = CategoryService.getAll();
  ['rp3-cat', 'rp4-cat'].forEach((id) => {
    const sel = document.getElementById(id);
    cats.forEach((c) => {
      const o = document.createElement('option');
      o.value = c.id;
      o.textContent = c.name;
      sel.appendChild(o);
    });
  });

  // Tab switching
  const tabBtns = document.querySelectorAll('[data-rp]');
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabBtns.forEach((b) => {
        b.classList.remove('active');
        document.getElementById(`panel-${b.dataset.rp}`).classList.add('hidden');
      });
      btn.classList.add('active');
      document.getElementById(`panel-${btn.dataset.rp}`).classList.remove('hidden');
    });
  });

  /* ---------- RP-01 ---------- */
  function renderRP01() {
    const rows = ReportService.getRP01({
      fromDate: document.getElementById('rp1-from').value,
      toDate: document.getElementById('rp1-to').value,
      activeOnly: document.getElementById('rp1-status').value,
      sortBy: document.getElementById('rp1-sort').value
    });

    const tableEl = document.getElementById('rp1-table');
    if (rows.length === 0) {
      tableEl.innerHTML = renderEmptyState({ icon: '📊', title: 'داده‌ای برای فیلترهای انتخاب‌شده یافت نشد' });
    } else {
      tableEl.innerHTML = `
        <div class="pv-table-wrap">
          <table class="pv-table">
            <thead>
              <tr>
                <th>دسته‌بندی علمی</th>
                <th>مقالات</th>
                <th>خلاصه‌ها</th>
                <th>در صف / مطالعه / تمام‌شده</th>
                <th>نرخ تکمیل</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r) => `
                  <tr>
                    <td class="fw-bold">${escapeHtml(r.categoryName)} ${!r.isActive ? '<span class="pv-badge pv-badge-neutral">غیرفعال</span>' : ''}</td>
                    <td>${r.paperCount}</td>
                    <td>${r.summaryCount}</td>
                    <td class="text-xs">${r.queued} / ${r.reading} / ${r.completed}</td>
                    <td><span class="pv-badge pv-badge-completed">${r.completionRate}٪</span></td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    renderHorizontalBarChart(
      document.getElementById('rp1-chart'),
      rows.map((r) => ({
        label: r.categoryName,
        value: r.paperCount,
        color: r.isActive ? '#0F3D5E' : '#94A3B8',
        sublabel: `نرخ تکمیل مطالعه: ${r.completionRate}٪ | خلاصه‌ها: ${r.summaryCount}`
      })),
      { valueSuffix: ' مقاله' }
    );
  }

  /* ---------- RP-02 ---------- */
  function renderRP02() {
    const rows = ReportService.getRP02({
      search: document.getElementById('rp2-search').value,
      fromDate: document.getElementById('rp2-from').value,
      status: document.getElementById('rp2-status').value,
      sortBy: document.getElementById('rp2-sort').value
    });

    const tableEl = document.getElementById('rp2-table');
    if (rows.length === 0) {
      tableEl.innerHTML = renderEmptyState({ icon: '👥', title: 'پژوهشگری با این فیلتر یافت نشد' });
    } else {
      tableEl.innerHTML = `
        <div class="pv-table-wrap">
          <table class="pv-table">
            <thead>
              <tr>
                <th>پژوهشگر</th>
                <th>عضویت</th>
                <th>مقالات</th>
                <th>تمام‌شده</th>
                <th>خلاصه‌ها</th>
                <th>ضمایم</th>
                <th>نظرات</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r) => `
                  <tr>
                    <td>
                      <div class="fw-bold">${escapeHtml(r.fullName)}</div>
                      <div class="text-xs text-muted ltr-text">${escapeHtml(r.email)}</div>
                    </td>
                    <td class="text-xs text-muted">${formatPersianDate(r.createdAt)}</td>
                    <td>${r.paperCount}</td>
                    <td><span class="pv-badge pv-badge-completed">${r.completedPapers}</span></td>
                    <td>${r.summaryCount}</td>
                    <td>${r.attachmentCount}</td>
                    <td>${r.commentCount}</td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    renderHorizontalBarChart(
      document.getElementById('rp2-chart'),
      rows.map((r) => ({
        label: r.fullName,
        value: r.summaryCount,
        color: '#C87D20',
        sublabel: `${r.paperCount} مقاله ثبت‌شده • ${r.completedPapers} تمام‌شده • ${r.commentCount} نظر`
      })),
      { valueSuffix: ' خلاصه' }
    );
  }

  /* ---------- RP-03 ---------- */
  function renderRP03() {
    const rows = ReportService.getRP03({
      categoryId: document.getElementById('rp3-cat').value,
      minInteraction: document.getElementById('rp3-min').value,
      commentType: document.getElementById('rp3-ctype').value,
      fromDate: document.getElementById('rp3-from').value
    });

    const tableEl = document.getElementById('rp3-table');
    if (rows.length === 0) {
      tableEl.innerHTML = renderEmptyState({ icon: '🤝', title: 'مقاله‌ای با این سطح تعامل یافت نشد' });
    } else {
      tableEl.innerHTML = `
        <div class="pv-table-wrap">
          <table class="pv-table">
            <thead>
              <tr>
                <th>عنوان مقاله</th>
                <th>مالک</th>
                <th>اشتراک فعال</th>
                <th>نظرات کلی / بخشی</th>
                <th>آخرین تعامل</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r) => `
                  <tr>
                    <td>
                      <div class="fw-bold text-sm">${escapeHtml(r.title)}</div>
                      <div class="text-xs text-muted">${escapeHtml(r.categoryName)} (${r.publicationYear})</div>
                    </td>
                    <td class="text-sm">${escapeHtml(r.ownerName)}</td>
                    <td><span class="pv-badge pv-badge-primary">${r.activeShares} نفر</span></td>
                    <td class="text-xs">${r.generalComments} کلی + <strong>${r.sectionComments} بخشی</strong></td>
                    <td class="text-xs text-muted">${formatPersianDateTime(r.lastInteractionAt)}</td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    renderHorizontalBarChart(
      document.getElementById('rp3-chart'),
      rows.slice(0, 6).map((r) => ({
        label: r.title.length > 36 ? r.title.slice(0, 36) + '…' : r.title,
        value: r.interactionScore,
        color: '#0284C7',
        sublabel: `${r.activeShares} اشتراک فعال + ${r.totalComments} نظر`
      })),
      { valueSuffix: ' تعامل' }
    );
  }

  /* ---------- RP-04 ---------- */
  function renderRP04() {
    const data = ReportService.getRP04({
      categoryId: document.getElementById('rp4-cat').value,
      fileType: document.getElementById('rp4-ftype').value,
      doiStatus: document.getElementById('rp4-doi').value
    });
    const s = data.summary;

    document.getElementById('rp4-kpis').innerHTML = `
      <div class="pv-stat-card"><div><div class="pv-stat-label">مجموع فایل‌ها</div><div class="pv-stat-value">${s.totalFiles}</div></div><div class="pv-stat-icon" style="background:var(--pv-primary-soft);color:var(--pv-primary);">📁</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">حجم کل مصرفی</div><div class="pv-stat-value">${s.totalMb} MB</div></div><div class="pv-stat-icon" style="background:var(--pv-gold-soft);color:var(--pv-gold);">💾</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">پوشش شناسه DOI</div><div class="pv-stat-value" style="color:var(--pv-status-completed);">${s.doiPercent}٪</div></div><div class="pv-stat-icon" style="background:var(--pv-status-completed-bg);color:var(--pv-status-completed);">🔖</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">مقالات فاقد خلاصه</div><div class="pv-stat-value" style="color:var(--pv-status-reading);">${s.missingSummaryCount}</div></div><div class="pv-stat-icon" style="background:var(--pv-status-reading-bg);color:var(--pv-status-reading);">📝</div></div>
    `;

    const tableEl = document.getElementById('rp4-table');
    if (data.byCategory.length === 0) {
      tableEl.innerHTML = renderEmptyState({ icon: '💾', title: 'داده‌ای برای این فیلتر یافت نشد' });
    } else {
      tableEl.innerHTML = `
        <div class="pv-table-wrap">
          <table class="pv-table">
            <thead>
              <tr>
                <th>دسته‌بندی</th>
                <th>تعداد فایل</th>
                <th>حجم مصرفی (MB)</th>
                <th>دارای DOI</th>
                <th>فاقد خلاصه</th>
              </tr>
            </thead>
            <tbody>
              ${data.byCategory
                .map(
                  (r) => `
                  <tr>
                    <td class="fw-bold">${escapeHtml(r.categoryName)}</td>
                    <td>${r.fileCount}</td>
                    <td>${r.totalMb} MB</td>
                    <td>${r.withDoi} / ${r.paperCount}</td>
                    <td>${r.withoutSummary}</td>
                  </tr>
                `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    renderDonutChart(
      document.getElementById('rp4-chart'),
      [
        { label: 'دارای DOI معتبر', value: s.withDoiCount, color: '#15803D' },
        { label: 'فاقد DOI', value: s.withoutDoiCount, color: '#D97706' }
      ],
      'مقاله'
    );
  }

  // Bind filter events
  ['rp1-from', 'rp1-to', 'rp1-status', 'rp1-sort'].forEach((id) =>
    document.getElementById(id).addEventListener('change', renderRP01)
  );
  ['rp2-search', 'rp2-from', 'rp2-status', 'rp2-sort'].forEach((id) =>
    document.getElementById(id).addEventListener('input', renderRP02)
  );
  ['rp3-cat', 'rp3-min', 'rp3-ctype', 'rp3-from'].forEach((id) =>
    document.getElementById(id).addEventListener('change', renderRP03)
  );
  ['rp4-cat', 'rp4-ftype', 'rp4-doi'].forEach((id) =>
    document.getElementById(id).addEventListener('change', renderRP04)
  );

  renderRP01();
  renderRP02();
  renderRP03();
  renderRP04();
})();
