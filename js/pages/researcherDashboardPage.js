/**
 * Controller for PG-03: Redesigned Researcher Dashboard (Islamic-Academic Edition)
 * 8 uniform clickable KPI cards, interactive animated donut chart with tooltip,
 * searchable/sortable/paginated accessible papers table with mobile card view,
 * Continue Reading, Suggested Reads, Recently Viewed, Favorites, Reading Lists, Shares & Activity.
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES, READING_STATUS } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { ReadingProgressService, ReadingListService } from '../services/studyService.js';
import { SharingService } from '../services/collaborationService.js';
import { FavoriteService } from '../services/favoriteService.js';
import { RecentViewService } from '../services/recentViewService.js';
import { RbacService } from '../services/rbacService.js';
import { I18n } from '../core/i18n.js';
import { AvatarService } from '../components/avatars.js';
import {
  renderAppShell,
  renderEmptyState,
  renderPagination,
  Modal,
  Toast
} from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { renderDonutChart, renderHorizontalBarChart } from '../components/charts.js';
import { escapeHtml, formatPersianDateTime, normalizeText } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth(ROLES.USER);
  if (!user) return;

  const tableState = {
    search: '',
    status: '',
    sort: 'newest',
    page: 1,
    pageSize: 6
  };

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

  function openQuickAddToList(paper) {
    const myLists = ReadingListService.getMyLists(user.id);
    if (myLists.length === 0) {
      Toast.warning('ابتدا در صفحه فهرست‌های مطالعه یک فهرست ایجاد کنید.');
      return;
    }
    Modal.open({
      title: 'افزودن به فهرست مطالعه',
      bodyHtml: `
        <p class="text-sm mb-3">مقاله: <strong>${escapeHtml(paper.title)}</strong></p>
        <div class="pv-form-group mb-0">
          <label for="dash-list-sel" class="pv-label">انتخاب فهرست</label>
          <select id="dash-list-sel" class="pv-select">
            ${myLists.map((l) => `<option value="${l.id}">${escapeHtml(l.title)} (${l.items.length})</option>`).join('')}
          </select>
        </div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="dl-cancel">انصراف</button>
        <button type="button" class="pv-btn pv-btn-primary" id="dl-ok">افزودن</button>
      `,
      onMount(overlay) {
        overlay.querySelector('#dl-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#dl-ok').addEventListener('click', () => {
          const listId = Number(overlay.querySelector('#dash-list-sel').value);
          const res = ReadingListService.addPaperToList(user, listId, paper.id);
          if (res.ok) {
            Toast.success('مقاله با موفقیت به فهرست اضافه شد.');
            Modal.close();
            renderDashboard();
          } else {
            Toast.warning(res.error);
          }
        });
      }
    });
  }

  function renderDashboard() {
    // 1. Welcome Banner with SVG Avatar & RBAC Role
    const userRole = RbacService.getUserRole(user.id);
    const avEl = document.getElementById('dash-welcome-avatar');
    if (avEl) avEl.innerHTML = AvatarService.renderAvatar(user, 56);
    const rolePill = document.getElementById('dash-role-pill');
    if (rolePill) rolePill.textContent = userRole ? userRole.name : 'پژوهشگر فعال سامانه پیوند';
    const greetEl = document.getElementById('dash-greeting');
    if (greetEl) greetEl.textContent = I18n.t('dash_welcome', { name: user.full_name });

    const accessiblePapers = PaperService.getAccessiblePapers(user);
    const categories = new Map(CategoryService.getAll().map((c) => [c.id, c.name]));
    const summarySet = new Set(DataRepository.getAll('summaries').map((s) => s.paper_id));
    const myLists = ReadingListService.getMyLists(user.id);
    const sharedWithMe = SharingService.getPapersSharedWithMe(user.id);
    const activeSharesCount = DataRepository.getAll('shares').filter(
      (s) => !s.is_revoked && (s.owner_id === user.id || s.recipient_id === user.id)
    ).length;
    const favIds = new Set(FavoriteService.getIds(user.id));
    const myLogs = DataRepository.getAll('activityLogs')
      .filter((l) => l.user_id === user.id)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    let queued = 0;
    let reading = 0;
    let completed = 0;
    const readingPapers = [];
    const queuedPapers = [];
    const statusMap = new Map();

    accessiblePapers.forEach((p) => {
      const st = ReadingProgressService.getStatus(user.id, p.id);
      statusMap.set(p.id, st);
      if (st === READING_STATUS.COMPLETED) completed++;
      else if (st === READING_STATUS.READING) {
        reading++;
        readingPapers.push(p);
      } else {
        queued++;
        queuedPapers.push(p);
      }
    });

    const total = accessiblePapers.length;
    const pctDone = total > 0 ? Math.round((completed / total) * 100) : 0;

    // 2. 8 Uniform Clickable KPI Cards
    const kpiCards = [
      { href: './papers.html', icon: 'books', iconCls: 'primary', val: total, label: 'کل مقالات قابل دسترس', color: 'var(--pv-primary)' },
      { href: './papers.html?status=QUEUED', icon: 'clock', iconCls: 'queued', val: queued, label: 'در صف مطالعه', color: 'var(--pv-status-queued)' },
      { href: './papers.html?status=READING', icon: 'book-open', iconCls: 'reading', val: reading, label: 'در حال مطالعه', color: 'var(--pv-status-reading)' },
      { href: './papers.html?status=COMPLETED', icon: 'check-circle', iconCls: 'completed', val: completed, label: 'مقالات تکمیل‌شده', color: 'var(--pv-status-completed)' },
      { href: './reading-lists.html', icon: 'bookmark-simple', iconCls: 'primary', val: myLists.length, label: 'فهرست‌های مطالعه', color: 'var(--pv-primary-dark)' },
      { href: './collaboration.html', icon: 'share-network', iconCls: 'queued', val: activeSharesCount, label: 'اشتراک‌گذاری‌های فعال', color: 'var(--pv-status-queued)' },
      { href: './papers.html?scope=favorites', icon: 'star', iconCls: 'gold', val: favIds.size, label: 'مقالات نشان‌شده', color: 'var(--pv-gold-dark)' },
      { href: '#dash-activity-section', icon: 'chart-line-up', iconCls: 'completed', val: myLogs.length, label: 'فعالیت‌های اخیر', color: 'var(--pv-primary)' }
    ];

    document.getElementById('dash-kpis').innerHTML = kpiCards
      .map(
        (k) => `
      <a href="${k.href}" class="pv-kpi-link">
        <div class="pv-stat-icon ${k.iconCls}">${pvIcon(k.icon, 22)}</div>
        <div style="min-width:0;">
          <div class="pv-stat-value" style="color:${k.color};">${k.val}</div>
          <div class="pv-stat-label">${escapeHtml(k.label)}</div>
        </div>
      </a>
    `
      )
      .join('');

    // 3. Interactive Donut Chart & Progress Bar + Category Chart
    const progWrap = document.getElementById('dash-overall-progress');
    if (progWrap) {
      progWrap.innerHTML = `
        <div class="d-flex justify-between align-center text-sm mb-1">
          <span class="fw-bold">درصد پیشرفت کلی مطالعه</span>
          <span class="fw-bold" style="color:var(--pv-primary);">${pctDone}٪ (${completed} از ${total})</span>
        </div>
        <div class="pv-progress">
          <div class="pv-progress-fill completed" style="width:${pctDone}%;"></div>
        </div>
      `;
    }

    renderDonutChart(
      document.getElementById('dash-progress-chart'),
      [
        { label: I18n.t('status_QUEUED'), value: queued, color: '#0F766E' },
        { label: I18n.t('status_READING'), value: reading, color: '#C8A45D' },
        { label: I18n.t('status_COMPLETED'), value: completed, color: '#16A34A' }
      ],
      I18n.pick('مقاله', 'Papers')
    );

    const catChartEl = document.getElementById('dash-category-chart');
    if (catChartEl) {
      const catCounts = new Map();
      accessiblePapers.forEach((p) => {
        const name = categories.get(p.category_id) || 'سایر';
        catCounts.set(name, (catCounts.get(name) || 0) + 1);
      });
      const catRows = Array.from(catCounts.entries())
        .map(([label, value]) => ({ label, value }))
        .sort((a, b) => b.value - a.value);
      renderHorizontalBarChart(catChartEl, catRows);
    }

    // 4. Interactive Accessible Papers Table (Search + Filter + Sort + Paginate + Inline Actions)
    let filtered = [...accessiblePapers];
    if (tableState.status) {
      filtered = filtered.filter((p) => statusMap.get(p.id) === tableState.status);
    }
    if (tableState.search.trim()) {
      const q = normalizeText(tableState.search);
      filtered = filtered.filter((p) =>
        normalizeText(`${p.title} ${p.authors} ${categories.get(p.category_id) || ''}`).includes(q)
      );
    }

    if (tableState.sort === 'newest') filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    else if (tableState.sort === 'year_desc') filtered.sort((a, b) => b.publication_year - a.publication_year);
    else if (tableState.sort === 'title_asc') filtered.sort((a, b) => a.title.localeCompare(b.title, 'fa'));
    else if (tableState.sort === 'status') {
      const rank = { READING: 1, QUEUED: 2, COMPLETED: 3 };
      filtered.sort((a, b) => (rank[statusMap.get(a.id)] || 9) - (rank[statusMap.get(b.id)] || 9));
    }

    const startIdx = (tableState.page - 1) * tableState.pageSize;
    const pageRows = filtered.slice(startIdx, startIdx + tableState.pageSize);
    const recentEl = document.getElementById('dash-recent-papers');
    const pagEl = document.getElementById('dash-table-pagination');
    if (pagEl) pagEl.innerHTML = '';

    if (recentEl) {
      if (pageRows.length === 0) {
        recentEl.innerHTML = renderEmptyState({
          icon: 'file-pdf',
          title: 'مقاله‌ای با این فیلتر یافت نشد',
          description: 'فیلتر جست‌وجو را تغییر دهید یا مقاله جدیدی ثبت کنید.',
          actionHtml: '<a href="./paper-form.html" class="pv-btn pv-btn-primary pv-btn-sm">ثبت مقاله جدید</a>'
        });
      } else {
        recentEl.innerHTML = `
          <div class="pv-table-wrap">
            <table class="pv-table">
              <thead>
                <tr>
                  <th>عنوان مقاله</th>
                  <th>دسته‌بندی</th>
                  <th>سال</th>
                  <th>وضعیت مطالعه</th>
                  <th style="width:44px;">نشان</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                ${pageRows
                  .map((p) => {
                    const st = statusMap.get(p.id);
                    const isFav = favIds.has(p.id);
                    const hasSum = summarySet.has(p.id);
                    return `
                      <tr>
                        <td data-label="عنوان مقاله">
                          <a href="./paper-detail.html?id=${p.id}" class="fw-bold" style="display:block;line-height:1.45;">${escapeHtml(p.title)}</a>
                          <div class="text-xs text-muted">${escapeHtml(p.authors)}</div>
                          ${hasSum ? '<span class="pv-badge pv-badge-gold mt-1">دارای خلاصه</span>' : ''}
                        </td>
                        <td data-label="دسته‌بندی"><span class="pv-badge pv-badge-muted">${escapeHtml(categories.get(p.category_id) || '—')}</span></td>
                        <td data-label="سال" class="fw-bold text-sm">${p.publication_year}</td>
                        <td data-label="وضعیت مطالعه">
                          <select class="pv-select pv-quick-status" data-paper-id="${p.id}" style="padding:0.28rem 0.45rem;font-size:0.78rem;min-width:122px;" aria-label="تغییر سریع وضعیت">
                            <option value="QUEUED" ${st === 'QUEUED' ? 'selected' : ''}>در صف مطالعه</option>
                            <option value="READING" ${st === 'READING' ? 'selected' : ''}>در حال مطالعه</option>
                            <option value="COMPLETED" ${st === 'COMPLETED' ? 'selected' : ''}>تمام‌شده</option>
                          </select>
                        </td>
                        <td data-label="نشان">
                          <button type="button" class="pv-fav-btn ${isFav ? 'active' : ''}" data-dash-fav="${p.id}" style="color:${isFav ? 'var(--pv-gold)' : 'var(--pv-text-muted)'};" aria-label="نشان‌گذاری">
                            ${pvIcon(isFav ? 'star-fill' : 'star', 16)}
                          </button>
                        </td>
                        <td data-label="عملیات">
                          <div class="d-flex flex-wrap gap-1">
                            <a href="./paper-detail.html?id=${p.id}" class="pv-btn pv-btn-primary pv-btn-sm">میز کار</a>
                            <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-dash-list" data-pid="${p.id}" title="افزودن به فهرست">${pvIcon('bookmark-simple', 14)}</button>
                          </div>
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
            const res = ReadingProgressService.updateStatus(user, Number(e.target.dataset.paperId), e.target.value);
            if (res.ok) {
              Toast.success('وضعیت مطالعه به‌روزرسانی شد.');
              renderDashboard();
            } else Toast.error(res.error);
          });
        });

        recentEl.querySelectorAll('[data-dash-fav]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const added = FavoriteService.toggle(user.id, Number(btn.dataset.dashFav));
            Toast.info(added ? 'به علاقه‌مندی‌ها اضافه شد.' : 'از علاقه‌مندی‌ها حذف شد.');
            renderDashboard();
          });
        });

        recentEl.querySelectorAll('.btn-dash-list').forEach((btn) => {
          btn.addEventListener('click', () => {
            const paper = accessiblePapers.find((x) => x.id === Number(btn.dataset.pid));
            if (paper) openQuickAddToList(paper);
          });
        });

        if (pagEl && filtered.length > tableState.pageSize) {
          pagEl.appendChild(
            renderPagination({
              currentPage: tableState.page,
              totalItems: filtered.length,
              pageSize: tableState.pageSize,
              onPageChange: (next) => {
                tableState.page = next;
                renderDashboard();
              }
            })
          );
        }
      }
    }

    // 5. Continue Reading (READING status)
    const contEl = document.getElementById('dash-continue-reading');
    if (contEl) {
      if (readingPapers.length === 0) {
        contEl.innerHTML = renderEmptyState({
          icon: 'book-open',
          title: 'مقاله‌ای در حال مطالعه ندارید',
          description: 'وضعیت یکی از مقالات صف مطالعه را به «در حال مطالعه» تغییر دهید.'
        });
      } else {
        contEl.innerHTML = readingPapers
          .slice(0, 4)
          .map(
            (p) => `
          <div class="d-flex justify-between align-center gap-2" style="padding:0.65rem 0;border-bottom:1px solid var(--pv-border);">
            <div style="min-width:0;">
              <a href="./paper-detail.html?id=${p.id}" class="fw-bold text-sm" style="display:block;">${escapeHtml(p.title)}</a>
              <div class="text-xs text-muted">${escapeHtml(categories.get(p.category_id) || '—')} • ${p.publication_year}</div>
            </div>
            <a href="./paper-detail.html?id=${p.id}" class="pv-btn pv-btn-primary pv-btn-sm">ادامه</a>
          </div>
        `
          )
          .join('');
      }
    }

    // 6. Suggested Next Reads (QUEUED + preferred categories)
    const sugEl = document.getElementById('dash-suggested-reads');
    if (sugEl) {
      if (queuedPapers.length === 0) {
        sugEl.innerHTML = renderEmptyState({
          icon: 'target',
          title: 'صف مطالعه شما کامل شده است',
          description: 'مقاله جدیدی ثبت کنید یا از کتابخانه مقالات اشتراکی بازدید کنید.'
        });
      } else {
        sugEl.innerHTML = queuedPapers
          .slice(0, 4)
          .map(
            (p) => `
          <div class="d-flex justify-between align-center gap-2" style="padding:0.65rem 0;border-bottom:1px solid var(--pv-border);">
            <div style="min-width:0;">
              <a href="./paper-detail.html?id=${p.id}" class="fw-bold text-sm" style="display:block;">${escapeHtml(p.title)}</a>
              <div class="text-xs text-muted">${escapeHtml(categories.get(p.category_id) || '—')} • ${escapeHtml(p.authors)}</div>
            </div>
            <a href="./paper-detail.html?id=${p.id}" class="pv-btn pv-btn-secondary pv-btn-sm">شروع</a>
          </div>
        `
          )
          .join('');
      }
    }

    // 7. Recently Viewed Papers
    const rvEl = document.getElementById('dash-recent-views');
    if (rvEl) {
      const paperById = new Map(accessiblePapers.map((p) => [p.id, p]));
      const recentViewed = RecentViewService.getRecent(user.id)
        .map((entry) => ({ paper: paperById.get(entry.paperId), viewedAt: entry.viewedAt }))
        .filter((x) => Boolean(x.paper))
        .slice(0, 4);

      if (recentViewed.length === 0) {
        rvEl.innerHTML = renderEmptyState({
          icon: 'clock',
          title: 'بازدید اخیری ثبت نشده است',
          description: 'مقالاتی که باز می‌کنید اینجا نمایش داده می‌شوند.'
        });
      } else {
        rvEl.innerHTML = recentViewed
          .map(
            (item) => `
          <a href="./paper-detail.html?id=${item.paper.id}" class="d-flex justify-between align-center gap-2" style="padding:0.55rem 0;border-bottom:1px solid var(--pv-border);color:var(--pv-text);">
            <div style="min-width:0;">
              <div class="fw-bold text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(item.paper.title)}</div>
              <div class="text-xs text-muted">${escapeHtml(formatPersianDateTime(item.viewedAt))}</div>
            </div>
            <span class="pv-badge pv-badge-muted">${item.paper.publication_year}</span>
          </a>
        `
          )
          .join('');
      }
    }

    // 8. Bookmarked Papers
    const favEl = document.getElementById('dash-favorites-list');
    if (favEl) {
      const favPapers = accessiblePapers.filter((p) => favIds.has(p.id)).slice(0, 4);
      if (favPapers.length === 0) {
        favEl.innerHTML = renderEmptyState({
          icon: 'star',
          title: 'مقاله نشان‌شده‌ای ندارید',
          description: 'با کلیک روی آیکون ستاره، مقالات کلیدی را نشان‌گذاری کنید.'
        });
      } else {
        favEl.innerHTML = favPapers
          .map(
            (p) => `
          <a href="./paper-detail.html?id=${p.id}" class="d-flex justify-between align-center gap-2" style="padding:0.55rem 0;border-bottom:1px solid var(--pv-border);color:var(--pv-text);">
            <div style="min-width:0;">
              <div class="fw-bold text-sm" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(p.title)}</div>
              <div class="text-xs text-muted">${escapeHtml(categories.get(p.category_id) || '—')}</div>
            </div>
            <span style="color:var(--pv-gold);">${pvIcon('star-fill', 15)}</span>
          </a>
        `
          )
          .join('');
      }
    }

    // 9. Recent Reading Lists
    const listsEl = document.getElementById('dash-reading-lists');
    if (listsEl) {
      if (myLists.length === 0) {
        listsEl.innerHTML = renderEmptyState({
          icon: 'bookmark-simple',
          title: 'فهرست مطالعه‌ای نساخته‌اید',
          actionHtml: '<a href="./reading-lists.html" class="pv-btn pv-btn-primary pv-btn-sm">ساخت فهرست</a>'
        });
      } else {
        listsEl.innerHTML = myLists
          .slice(0, 4)
          .map(
            (l) => `
          <a href="./reading-lists.html" class="d-flex justify-between align-center gap-2" style="padding:0.55rem 0;border-bottom:1px solid var(--pv-border);color:var(--pv-text);">
            <div style="min-width:0;">
              <div class="fw-bold text-sm">${escapeHtml(l.title)}</div>
              <div class="text-xs text-muted">${escapeHtml((l.description || '').slice(0, 48))}</div>
            </div>
            <span class="pv-badge pv-badge-primary">${l.items.length} مقاله</span>
          </a>
        `
          )
          .join('');
      }
    }

    // 10. Shared With Me List
    const sharedEl = document.getElementById('dash-shared-list');
    if (sharedEl) {
      if (sharedWithMe.length === 0) {
        sharedEl.innerHTML = renderEmptyState({
          icon: 'share-network',
          title: 'مقاله‌ای با شما اشتراک‌گذاری نشده است',
          description: 'مقالات اشتراکی سایر پژوهشگران و استاد راهنما در این بخش نمایش داده می‌شوند.'
        });
      } else {
        sharedEl.innerHTML = sharedWithMe
          .slice(0, 5)
          .map(
            (item) => `
            <div style="padding:0.65rem 0;border-bottom:1px solid var(--pv-border);display:flex;justify-content:space-between;align-items:center;gap:0.75rem;">
              <div style="min-width:0;">
                <a href="./paper-detail.html?id=${item.paper.id}" class="fw-bold text-sm">${escapeHtml(item.paper.title)}</a>
                <div class="text-xs text-muted">اشتراک از: ${escapeHtml(item.ownerName)}</div>
              </div>
              <a href="./paper-detail.html?id=${item.paper.id}" class="pv-btn pv-btn-secondary pv-btn-sm">مشاهده</a>
            </div>
          `
          )
          .join('');
      }
    }

    // 11. Activity Timeline + Private Notes Preview
    const actEl = document.getElementById('dash-timeline');
    if (actEl) {
      const myNotes = DataRepository.getAll('notes')
        .filter((n) => n.user_id === user.id)
        .sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at))
        .slice(0, 2);

      const notesHtml = myNotes.length
        ? `<div class="mb-3">
            <div class="text-xs fw-bold mb-2 d-flex align-center gap-1" style="color:var(--pv-primary);">${pvIcon('lock', 14)} <span>آخرین یادداشت‌های خصوصی شما</span></div>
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
          ? '<div class="text-sm text-muted">فعالیتی ثبت نشده است.</div>'
          : myLogs
              .slice(0, 5)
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

  // Table filter/sort listeners
  const tSearch = document.getElementById('dash-table-search');
  const tStatus = document.getElementById('dash-table-status');
  const tSort = document.getElementById('dash-table-sort');
  if (tSearch) {
    tSearch.addEventListener('input', (e) => {
      tableState.search = e.target.value;
      tableState.page = 1;
      renderDashboard();
    });
  }
  if (tStatus) {
    tStatus.addEventListener('change', (e) => {
      tableState.status = e.target.value;
      tableState.page = 1;
      renderDashboard();
    });
  }
  if (tSort) {
    tSort.addEventListener('change', (e) => {
      tableState.sort = e.target.value;
      tableState.page = 1;
      renderDashboard();
    });
  }

  mountShell();
  renderDashboard();
})();
