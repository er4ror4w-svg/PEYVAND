/**
 * Controller for PG-04: Papers Explorer (FR-05, FR-03, FR-06)
 */

import { StorageService } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES, PAGE_SIZE_DEFAULT } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { ReadingListService } from '../services/studyService.js';
import { UserService } from '../services/authService.js';
import {
  renderAppShell,
  renderStatusBadge,
  renderEmptyState,
  renderPagination,
  Modal,
  Toast
} from '../components/ui.js';
import { debounce, escapeHtml } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth(ROLES.USER);
  if (!user) return;

  renderAppShell({
    user,
    activeNav: 'papers',
    breadcrumbs: [
      { label: 'داشبورد', href: './dashboard.html' },
      { label: 'کتابخانه مقالات' }
    ]
  });

  const searchInput = document.getElementById('filter-search');
  const categorySelect = document.getElementById('filter-category');
  const statusSelect = document.getElementById('filter-status');
  const scopeSelect = document.getElementById('filter-scope');
  const sortSelect = document.getElementById('filter-sort');
  const clearBtn = document.getElementById('clear-filters-btn');

  // Populate active categories in filter (FR-04)
  const categories = CategoryService.getAll();
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  categories
    .filter((c) => c.is_active)
    .forEach((c) => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.name;
      categorySelect.appendChild(opt);
    });

  const state = {
    search: '',
    categoryId: '',
    status: '',
    scope: 'all',
    sort: 'newest',
    page: 1,
    pageSize: PAGE_SIZE_DEFAULT
  };

  function openAddToListModal(paper) {
    const myLists = ReadingListService.getMyLists(user.id);
    if (myLists.length === 0) {
      Toast.warning('ابتدا در صفحه فهرست‌های مطالعه یک فهرست ایجاد کنید.');
      return;
    }

    Modal.open({
      title: 'افزودن مقاله به فهرست مطالعه',
      bodyHtml: `
        <p class="text-sm mb-3">مقاله انتخاب‌شده: <strong>${escapeHtml(paper.title)}</strong></p>
        <div class="pv-form-group mb-0">
          <label for="modal-list-select" class="pv-label">انتخاب فهرست مطالعه</label>
          <select id="modal-list-select" class="pv-select">
            ${myLists.map((l) => `<option value="${l.id}">${escapeHtml(l.title)} (${l.items.length} مقاله)</option>`).join('')}
          </select>
        </div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="modal-cancel">انصراف</button>
        <button type="button" class="pv-btn pv-btn-primary" id="modal-confirm-add">افزودن به فهرست</button>
      `,
      onMount(overlay) {
        overlay.querySelector('#modal-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#modal-confirm-add').addEventListener('click', () => {
          const listId = Number(overlay.querySelector('#modal-list-select').value);
          const res = ReadingListService.addPaperToList(user, listId, paper.id);
          if (res.ok) {
            Toast.success('مقاله با موفقیت به فهرست مطالعه اضافه شد.');
            Modal.close();
          } else {
            Toast.warning(res.error);
          }
        });
      }
    });
  }

  function render() {
    const { items, total, page, pageSize } = PaperService.searchAndFilter(user, state);
    const summaryEl = document.getElementById('results-summary');
    summaryEl.textContent = `تعداد کل نتایج یافت‌شده: ${total} مقاله`;

    const container = document.getElementById('papers-list-container');
    const pagContainer = document.getElementById('papers-pagination');
    pagContainer.innerHTML = '';

    if (items.length === 0) {
      container.innerHTML = renderEmptyState({
        icon: '🔍',
        title: 'مقاله‌ای با این مشخصات یافت نشد',
        description: 'می‌توانید عبارت جست‌وجو یا فیلترها را تغییر دهید یا مقاله جدیدی ثبت کنید.',
        actionHtml: '<button type="button" class="pv-btn pv-btn-secondary pv-btn-sm" id="empty-reset-filters">پاک کردن فیلترها</button>'
      });
      const resetBtn = document.getElementById('empty-reset-filters');
      if (resetBtn) resetBtn.addEventListener('click', resetFilters);
      return;
    }

    container.innerHTML = `
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead>
            <tr>
              <th>مقاله و نویسندگان</th>
              <th>دسته‌بندی</th>
              <th>سال / DOI</th>
              <th>وضعیت مطالعه</th>
              <th>نقش شما</th>
              <th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map((p) => {
                const owner = UserService.getUserById(p.owner_id);
                return `
                  <tr>
                    <td>
                      <a href="./paper-detail.html?id=${p.id}" class="fw-bold">${escapeHtml(p.title)}</a>
                      <div class="text-xs text-muted">${escapeHtml(p.authors)}</div>
                      ${p.hasSummary ? '<span class="pv-badge pv-badge-gold mt-1">دارای خلاصه رسمی</span>' : ''}
                    </td>
                    <td><span class="pv-badge pv-badge-neutral">${escapeHtml(catMap.get(p.category_id) || '—')}</span></td>
                    <td>
                      <div class="fw-bold text-sm">${p.publication_year}</div>
                      ${p.doi ? `<div class="text-xs text-muted ltr-text mono-text">${escapeHtml(p.doi)}</div>` : '<div class="text-xs text-muted">بدون DOI</div>'}
                    </td>
                    <td>${renderStatusBadge(p.userStatus)}</td>
                    <td>
                      ${
                        p.isOwner
                          ? '<span class="pv-badge pv-badge-primary">صاحب مقاله</span>'
                          : `<span class="pv-badge pv-badge-gold">اشتراکی از ${escapeHtml(owner?.full_name || '—')}</span>`
                      }
                    </td>
                    <td>
                      <div class="d-flex flex-wrap gap-1">
                        <a href="./paper-detail.html?id=${p.id}" class="pv-btn pv-btn-primary pv-btn-sm">جزئیات</a>
                        <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-add-list" data-id="${p.id}">＋ فهرست</button>
                        ${
                          p.isOwner
                            ? `
                              <a href="./paper-form.html?id=${p.id}" class="pv-btn pv-btn-secondary pv-btn-sm">ویرایش</a>
                              <button type="button" class="pv-btn pv-btn-danger-outline pv-btn-sm btn-del-paper" data-id="${p.id}" data-title="${escapeHtml(p.title)}">حذف</button>
                            `
                            : ''
                        }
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

    container.querySelectorAll('.btn-add-list').forEach((btn) => {
      btn.addEventListener('click', () => {
        const paper = items.find((i) => i.id === Number(btn.dataset.id));
        if (paper) openAddToListModal(paper);
      });
    });

    container.querySelectorAll('.btn-del-paper').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await Modal.confirm({
          title: 'تأیید حذف مقاله (قانون BR-10)',
          message: `آیا از حذف کامل مقاله «${btn.dataset.title}» مطمئن هستید؟ تمامی اشتراک‌ها، خلاصه، فایل‌های ضمیمه، نظرات و وضعیت‌های مطالعه مرتبط به صورت آبشاری حذف خواهند شد.`,
          confirmText: 'بله، حذف کامل شود',
          danger: true
        });
        if (!ok) return;
        const res = PaperService.deletePaper(user, Number(btn.dataset.id));
        if (res.ok) {
          Toast.success('مقاله و وابستگی‌های آن با موفقیت حذف شد.');
          render();
        } else {
          Toast.error(res.error);
        }
      });
    });

    if (total > pageSize) {
      pagContainer.appendChild(
        renderPagination({
          currentPage: page,
          totalItems: total,
          pageSize,
          onPageChange: (nextPage) => {
            state.page = nextPage;
            render();
          }
        })
      );
    }
  }

  function resetFilters() {
    searchInput.value = '';
    categorySelect.value = '';
    statusSelect.value = '';
    scopeSelect.value = 'all';
    sortSelect.value = 'newest';
    state.search = '';
    state.categoryId = '';
    state.status = '';
    state.scope = 'all';
    state.sort = 'newest';
    state.page = 1;
    render();
  }

  const debouncedSearch = debounce(() => {
    state.search = searchInput.value;
    state.page = 1;
    render();
  }, 220);

  searchInput.addEventListener('input', debouncedSearch);
  categorySelect.addEventListener('change', () => { state.categoryId = categorySelect.value; state.page = 1; render(); });
  statusSelect.addEventListener('change', () => { state.status = statusSelect.value; state.page = 1; render(); });
  scopeSelect.addEventListener('change', () => { state.scope = scopeSelect.value; state.page = 1; render(); });
  sortSelect.addEventListener('change', () => { state.sort = sortSelect.value; state.page = 1; render(); });
  clearBtn.addEventListener('click', resetFilters);

  render();
})();
