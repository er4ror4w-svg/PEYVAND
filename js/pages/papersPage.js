/**
 * Controller for PG-04: Papers Explorer (FR-05, FR-03, FR-06 + Favorites Bookmarking + Bilingual)
 */

import { StorageService } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES, PAGE_SIZE_DEFAULT } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { ReadingListService } from '../services/studyService.js';
import { UserService } from '../services/authService.js';
import { FavoriteService } from '../services/favoriteService.js';
import { I18n } from '../core/i18n.js';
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

  function mountShell() {
    renderAppShell({
      user,
      activeNav: 'papers',
      breadcrumbs: [
        { label: I18n.t('nav_dashboard'), href: './dashboard.html' },
        { label: I18n.t('nav_papers') }
      ],
      onLangChange: () => {
        mountShell();
        syncFilterLabels();
        render();
      }
    });
  }

  const searchInput = document.getElementById('filter-search');
  const categorySelect = document.getElementById('filter-category');
  const statusSelect = document.getElementById('filter-status');
  const scopeSelect = document.getElementById('filter-scope');
  const sortSelect = document.getElementById('filter-sort');
  const clearBtn = document.getElementById('clear-filters-btn');

  // Ensure "favorites" scope option exists
  if (scopeSelect && !scopeSelect.querySelector('option[value="favorites"]')) {
    const favOpt = document.createElement('option');
    favOpt.value = 'favorites';
    favOpt.textContent = I18n.t('papers_filter_scope_fav');
    scopeSelect.appendChild(favOpt);
  }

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

  function syncFilterLabels() {
    if (searchInput) searchInput.placeholder = I18n.t('papers_search_ph');
    if (categorySelect && categorySelect.options[0]) categorySelect.options[0].textContent = I18n.t('papers_filter_cat');
    if (statusSelect && statusSelect.options[0]) statusSelect.options[0].textContent = I18n.t('papers_filter_status');
    if (scopeSelect) {
      const map = {
        all: I18n.t('papers_filter_scope_all'),
        own: I18n.t('papers_filter_scope_own'),
        shared: I18n.t('papers_filter_scope_shared'),
        favorites: I18n.t('papers_filter_scope_fav')
      };
      Array.from(scopeSelect.options).forEach((opt) => {
        if (map[opt.value]) opt.textContent = map[opt.value];
      });
    }
    if (clearBtn) clearBtn.textContent = I18n.t('btn_clear_filters');
    I18n.translateDOM(document);
  }

  function openAddToListModal(paper) {
    const myLists = ReadingListService.getMyLists(user.id);
    if (myLists.length === 0) {
      Toast.warning(I18n.pick('ابتدا در صفحه فهرست‌های مطالعه یک فهرست ایجاد کنید.', 'Please create a reading list first.'));
      return;
    }

    Modal.open({
      title: I18n.pick('افزودن مقاله به فهرست مطالعه', 'Add Paper to Reading List'),
      bodyHtml: `
        <p class="text-sm mb-3">${escapeHtml(I18n.pick('مقاله انتخاب‌شده:', 'Selected paper:'))} <strong>${escapeHtml(paper.title)}</strong></p>
        <div class="pv-form-group mb-0">
          <label for="modal-list-select" class="pv-label">${escapeHtml(I18n.pick('انتخاب فهرست مطالعه', 'Select Reading List'))}</label>
          <select id="modal-list-select" class="pv-select">
            ${myLists.map((l) => `<option value="${l.id}">${escapeHtml(l.title)} (${l.items.length})</option>`).join('')}
          </select>
        </div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="modal-cancel">${escapeHtml(I18n.t('btn_cancel'))}</button>
        <button type="button" class="pv-btn pv-btn-primary" id="modal-confirm-add">${escapeHtml(I18n.pick('افزودن به فهرست', 'Add to List'))}</button>
      `,
      onMount(overlay) {
        overlay.querySelector('#modal-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#modal-confirm-add').addEventListener('click', () => {
          const listId = Number(overlay.querySelector('#modal-list-select').value);
          const res = ReadingListService.addPaperToList(user, listId, paper.id);
          if (res.ok) {
            Toast.success(I18n.pick('مقاله با موفقیت به فهرست مطالعه اضافه شد.', 'Paper added to reading list.'));
            Modal.close();
          } else {
            Toast.warning(res.error);
          }
        });
      }
    });
  }

  function resetFilters() {
    state.search = '';
    state.categoryId = '';
    state.status = '';
    state.scope = 'all';
    state.sort = 'newest';
    state.page = 1;
    searchInput.value = '';
    categorySelect.value = '';
    statusSelect.value = '';
    scopeSelect.value = 'all';
    sortSelect.value = 'newest';
    render();
  }

  function render() {
    const isFavFilter = state.scope === 'favorites';
    const queryState = { ...state, scope: isFavFilter ? 'all' : state.scope, pageSize: isFavFilter ? 999 : state.pageSize };
    const raw = PaperService.searchAndFilter(user, queryState);

    let items = raw.items;
    let total = raw.total;
    if (isFavFilter) {
      const favIds = new Set(FavoriteService.getIds(user.id));
      const filtered = items.filter((p) => favIds.has(p.id));
      total = filtered.length;
      const start = (state.page - 1) * state.pageSize;
      items = filtered.slice(start, start + state.pageSize);
    }

    const summaryEl = document.getElementById('results-summary');
    summaryEl.textContent = I18n.pick(`تعداد کل نتایج یافت‌شده: ${total} مقاله`, `Total matching papers: ${total}`);

    const container = document.getElementById('papers-list-container');
    const pagContainer = document.getElementById('papers-pagination');
    pagContainer.innerHTML = '';

    if (items.length === 0) {
      container.innerHTML = renderEmptyState({
        icon: '🔍',
        title: I18n.t('papers_empty_title'),
        description: I18n.t('papers_empty_desc'),
        actionHtml: `<button type="button" class="pv-btn pv-btn-secondary pv-btn-sm" id="empty-reset-filters">${escapeHtml(I18n.t('btn_clear_filters'))}</button>`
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
              <th style="width:42px;">★</th>
              <th>${escapeHtml(I18n.pick('مقاله و نویسندگان', 'Paper & Authors'))}</th>
              <th>${escapeHtml(I18n.pick('دسته‌بندی', 'Category'))}</th>
              <th>${escapeHtml(I18n.pick('سال / DOI', 'Year / DOI'))}</th>
              <th>${escapeHtml(I18n.pick('وضعیت مطالعه', 'Status'))}</th>
              <th>${escapeHtml(I18n.pick('نقش شما', 'Ownership'))}</th>
              <th>${escapeHtml(I18n.pick('عملیات', 'Actions'))}</th>
            </tr>
          </thead>
          <tbody>
            ${items
              .map((p) => {
                const owner = UserService.getUserById(p.owner_id);
                const isFav = FavoriteService.isFavorite(user.id, p.id);
                return `
                  <tr>
                    <td>
                      <button
                        type="button"
                        class="pv-fav-btn ${isFav ? 'active' : ''}"
                        data-fav-id="${p.id}"
                        aria-label="${escapeHtml(I18n.pick('نشان‌گذاری مقاله', 'Toggle bookmark'))}"
                        data-tooltip="${escapeHtml(isFav ? I18n.pick('حذف از علاقه‌مندی‌ها', 'Remove bookmark') : I18n.pick('افزودن به علاقه‌مندی‌ها', 'Add bookmark'))}"
                      >${isFav ? '★' : '☆'}</button>
                    </td>
                    <td>
                      <a href="./paper-detail.html?id=${p.id}" class="fw-bold">${escapeHtml(p.title)}</a>
                      <div class="text-xs text-muted">${escapeHtml(p.authors)}</div>
                      ${p.hasSummary ? `<span class="pv-badge pv-badge-gold mt-1">${escapeHtml(I18n.pick('دارای خلاصه رسمی', 'Has Summary'))}</span>` : ''}
                    </td>
                    <td><span class="pv-badge pv-badge-muted">${escapeHtml(catMap.get(p.category_id) || '—')}</span></td>
                    <td>
                      <div class="fw-bold text-sm">${p.publication_year}</div>
                      ${p.doi ? `<div class="text-xs text-muted" style="direction:ltr;font-family:var(--pv-font-mono);">${escapeHtml(p.doi)}</div>` : `<div class="text-xs text-muted">${escapeHtml(I18n.pick('بدون DOI', 'No DOI'))}</div>`}
                    </td>
                    <td>${renderStatusBadge(p.userStatus)}</td>
                    <td>
                      ${
                        p.isOwner
                          ? `<span class="pv-badge pv-badge-primary">${escapeHtml(I18n.pick('صاحب مقاله', 'Owner'))}</span>`
                          : `<span class="pv-badge pv-badge-gold">${escapeHtml(I18n.pick(`اشتراکی از ${owner?.full_name || '—'}`, `Shared by ${owner?.full_name || '—'}`))}</span>`
                      }
                    </td>
                    <td>
                      <div class="d-flex flex-wrap gap-1">
                        <a href="./paper-detail.html?id=${p.id}" class="pv-btn pv-btn-primary pv-btn-sm">${escapeHtml(I18n.pick('جزئیات', 'Details'))}</a>
                        <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-add-list" data-id="${p.id}">＋ ${escapeHtml(I18n.pick('فهرست', 'List'))}</button>
                        ${
                          p.isOwner
                            ? `
                              <a href="./paper-form.html?id=${p.id}" class="pv-btn pv-btn-secondary pv-btn-sm">${escapeHtml(I18n.t('btn_edit'))}</a>
                              <button type="button" class="pv-btn pv-btn-danger pv-btn-sm btn-del-paper" data-id="${p.id}" data-title="${escapeHtml(p.title)}">${escapeHtml(I18n.t('btn_delete'))}</button>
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

    // Bookmark toggle
    container.querySelectorAll('[data-fav-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const added = FavoriteService.toggle(user.id, Number(btn.dataset.favId));
        Toast.info(I18n.t(added ? 'toast_fav_added' : 'toast_fav_removed'));
        render();
      });
    });

    // Add to reading list
    container.querySelectorAll('.btn-add-list').forEach((btn) => {
      btn.addEventListener('click', () => {
        const paper = items.find((p) => p.id === Number(btn.dataset.id));
        if (paper) openAddToListModal(paper);
      });
    });

    // Delete paper
    container.querySelectorAll('.btn-del-paper').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = Number(btn.dataset.id);
        const title = btn.dataset.title;
        const ok = await Modal.confirm({
          title: I18n.pick('حذف مقاله', 'Delete Paper'),
          message: I18n.pick(
            `آیا از حذف مقاله «${title}» مطمئن هستید؟ خلاصه، پیوست‌ها، اشتراک‌ها و دیدگاه‌های مرتبط نیز حذف می‌شوند (BR-10).`,
            `Delete paper "${title}"? Associated summary, attachments, shares, and comments will also be removed (BR-10).`
          ),
          confirmText: I18n.t('btn_delete'),
          danger: true
        });
        if (!ok) return;
        const res = PaperService.deletePaper(user, pid);
        if (res.ok) {
          Toast.success(I18n.pick('مقاله با موفقیت حذف شد.', 'Paper deleted successfully.'));
          render();
        } else {
          Toast.error(res.error);
        }
      });
    });

    pagContainer.appendChild(
      renderPagination({
        currentPage: state.page,
        totalItems: total,
        pageSize: state.pageSize,
        onPageChange: (nextPage) => {
          state.page = nextPage;
          render();
        }
      })
    );
  }

  searchInput.addEventListener(
    'input',
    debounce((e) => {
      state.search = e.target.value;
      state.page = 1;
      render();
    }, 200)
  );
  categorySelect.addEventListener('change', (e) => {
    state.categoryId = e.target.value;
    state.page = 1;
    render();
  });
  statusSelect.addEventListener('change', (e) => {
    state.status = e.target.value;
    state.page = 1;
    render();
  });
  scopeSelect.addEventListener('change', (e) => {
    state.scope = e.target.value;
    state.page = 1;
    render();
  });
  sortSelect.addEventListener('change', (e) => {
    state.sort = e.target.value;
    state.page = 1;
    render();
  });
  clearBtn.addEventListener('click', resetFilters);

  mountShell();
  syncFilterLabels();
  render();
})();
