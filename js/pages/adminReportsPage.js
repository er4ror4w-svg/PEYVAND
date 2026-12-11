/**
 * Controller for PG-12: Admin Analytical Reports (FR-14 — RP-01, RP-02, RP-03, RP-04)
 * Upgraded with UTF-8 BOM CSV Export, Duotone SVG icons, and Emerald-Forest chart palette.
 */

import { StorageService } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { CategoryService } from '../services/paperService.js';
import { ReportService } from '../services/reportService.js';
import { renderAppShell, renderEmptyState, Toast } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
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

  // Add Duotone icons to header action buttons
  const csvBtn = document.getElementById('export-csv-btn');
  const printBtn = document.getElementById('print-report-btn');
  if (csvBtn) csvBtn.innerHTML = `${pvIcon('download-simple', 16)} <span>خروجی CSV گزارش فعال</span>`;
  if (printBtn) printBtn.innerHTML = `${pvIcon('printer', 16)} <span>چاپ گزارش</span>`;

  // Populate category filters for RP-03 & RP-04
  const cats = CategoryService.getRoots({ activeOnly: false });
  ['rp3-cat', 'rp4-cat'].forEach((id) => {
    const sel = document.getElementById(id);
    cats.forEach((c) => {
      const o = document.createElement('option');
      o.value = c.id;
      o.textContent = c.name;
      sel.appendChild(o);
    });
  });

  let activeRp = 'rp01';
  const lastReportData = { rp01: [], rp02: [], rp03: [], rp04: [] };

  // Tab switching
  const tabBtns = document.querySelectorAll('[data-rp]');
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeRp = btn.dataset.rp;
      tabBtns.forEach((b) => {
        b.classList.remove('active');
        document.getElementById(`panel-${b.dataset.rp}`).classList.add('hidden');
      });
      btn.classList.add('active');
      document.getElementById(`panel-${btn.dataset.rp}`).classList.remove('hidden');
    });
  });

  // CSV Export Helper (UTF-8 with BOM for Excel Persian compatibility)
  function downloadCsv(filename, headers, rows) {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  if (csvBtn) {
    csvBtn.addEventListener('click', () => {
      if (activeRp === 'rp01') {
        downloadCsv(
          'PEYVAND_RP01_Categories.csv',
          ['دسته‌بندی علمی', 'وضعیت', 'تعداد مقاله', 'خلاصه‌ها', 'در صف', 'در حال مطالعه', 'تمام‌شده', 'نرخ تکمیل (%)'],
          lastReportData.rp01.map((r) => [r.categoryName, r.isActive ? 'فعال' : 'غیرفعال', r.paperCount, r.summaryCount, r.queued, r.reading, r.completed, r.completionRate])
        );
      } else if (activeRp === 'rp02') {
        downloadCsv(
          'PEYVAND_RP02_Researchers.csv',
          ['نام پژوهشگر', 'ایمیل', 'مقالات', 'تمام‌شده', 'خلاصه‌ها', 'ضمایم', 'نظرات'],
          lastReportData.rp02.map((r) => [r.fullName, r.email, r.paperCount, r.completedPapers, r.summaryCount, r.attachmentCount, r.commentCount])
        );
      } else if (activeRp === 'rp03') {
        downloadCsv(
          'PEYVAND_RP03_Collaboration.csv',
          ['عنوان مقاله', 'دسته‌بندی', 'مالک', 'اشتراک فعال', 'نظرات کلی', 'نظرات بخشی', 'امتیاز تعامل'],
          lastReportData.rp03.map((r) => [r.title, r.categoryName, r.ownerName, r.activeShares, r.generalComments, r.sectionComments, r.interactionScore])
        );
      } else {
        downloadCsv(
          'PEYVAND_RP04_Storage_DOI.csv',
          ['دسته‌بندی', 'تعداد فایل', 'حجم (MB)', 'دارای DOI', 'کل مقالات', 'فاقد خلاصه'],
          lastReportData.rp04.map((r) => [r.categoryName, r.fileCount, r.totalMb, r.withDoi, r.paperCount, r.withoutSummary])
        );
      }
      Toast.success(`فایل CSV گزارش ${activeRp.toUpperCase()} آماده و دانلود شد.`);
    });
  }

  /* ---------- RP-01 ---------- */
  function renderRP01() {
    const rows = ReportService.getRP01({ rootOnly: true, 
      fromDate: document.getElementById('rp1-from').value,
      toDate: document.getElementById('rp1-to').value,
      activeOnly: document.getElementById('rp1-status').value,
      sortBy: document.getElementById('rp1-sort').value
    });
    lastReportData.rp01 = rows;

    const tableEl = document.getElementById('rp1-table');
    if (rows.length === 0) {
      tableEl.innerHTML = renderEmptyState({ icon: 'chart-bar', title: 'داده‌ای برای فیلترهای انتخاب‌شده یافت نشد' });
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
        color: r.isActive ? '#174D38' : '#94A3B8',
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
    lastReportData.rp02 = rows;

    const tableEl = document.getElementById('rp2-table');
    if (rows.length === 0) {
      tableEl.innerHTML = renderEmptyState({ icon: 'users-three', title: 'پژوهشگری با این فیلتر یافت نشد' });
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
        color: '#16A34A',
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
    lastReportData.rp03 = rows;

    const tableEl = document.getElementById('rp3-table');
    if (rows.length === 0) {
      tableEl.innerHTML = renderEmptyState({ icon: 'chat-circle-dots', title: 'مقاله‌ای با این سطح تعامل یافت نشد' });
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
        color: '#0F766E',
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
    lastReportData.rp04 = data.byCategory;

    document.getElementById('rp4-kpis').innerHTML = `
      <div class="pv-stat-card"><div class="pv-stat-icon primary">${pvIcon('file-pdf', 22)}</div><div><div class="pv-stat-value">${s.totalFiles}</div><div class="pv-stat-label">مجموع فایل‌ها</div></div></div>
      <div class="pv-stat-card"><div class="pv-stat-icon gold">${pvIcon('chart-bar', 22)}</div><div><div class="pv-stat-value">${s.totalMb} MB</div><div class="pv-stat-label">حجم کل مصرفی</div></div></div>
      <div class="pv-stat-card"><div class="pv-stat-icon completed">${pvIcon('check-circle', 22)}</div><div><div class="pv-stat-value" style="color:var(--pv-status-completed);">${s.doiPercent}٪</div><div class="pv-stat-label">پوشش شناسه DOI</div></div></div>
      <div class="pv-stat-card"><div class="pv-stat-icon reading">${pvIcon('note-pencil', 22)}</div><div><div class="pv-stat-value" style="color:var(--pv-status-reading);">${s.missingSummaryCount}</div><div class="pv-stat-label">مقالات فاقد خلاصه</div></div></div>
    `;

    const tableEl = document.getElementById('rp4-table');
    if (data.byCategory.length === 0) {
      tableEl.innerHTML = renderEmptyState({ icon: 'file-pdf', title: 'داده‌ای برای این فیلتر یافت نشد' });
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
        { label: 'دارای DOI معتبر', value: s.withDoiCount, color: '#16A34A' },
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
