/**
 * Controller for PG-04: Papers Explorer (FR-05, FR-03, FR-06)
 * Upgraded with Grid View & List View switcher, rich editorial Paper Cards,
 * Duotone SVG Bookmarking, Multi-criteria Filtering, and Bilingual support.
 */

import { StorageService } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES, PAGE_SIZE_DEFAULT } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { ReadingListService, ReadingProgressService } from '../services/studyService.js';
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
import { pvIcon } from '../components/icons.js';
import { TopicPicker } from '../components/topicPicker.js';
import { debounce, escapeHtml, getQueryParam } from '../utils/helpers.js';

const VIEW_MODE_KEY = 'peyvand_papers_view';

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
  const yearSelect = document.getElementById('filter-year');
  const clearBtn = document.getElementById('clear-filters-btn');
  const toggleFiltersBtn = document.getElementById('toggle-filters-btn');
  const filterPanel = document.getElementById('papers-filter-panel');
  const bulkBar = document.getElementById('papers-bulk-bar');
  const bulkSelectAll = document.getElementById('bulk-select-all');
  const bulkCountEl = document.getElementById('bulk-selected-count');
  const selectedIds = new Set();

  if (toggleFiltersBtn && filterPanel) {
    toggleFiltersBtn.addEventListener('click', () => {
      const hidden = filterPanel.classList.toggle('hidden');
      toggleFiltersBtn.setAttribute('aria-expanded', String(!hidden));
    });
  }

  if (yearSelect) {
    const years = Array.from(new Set(PaperService.getAccessiblePapers(user).map((p) => Number(p.publication_year)).filter(Boolean))).sort((a, b) => b - a);
    years.forEach((yr) => {
      const opt = document.createElement('option');
      opt.value = String(yr);
      opt.textContent = String(yr);
      yearSelect.appendChild(opt);
    });
  }

  // Ensure "favorites" scope option exists
  if (scopeSelect && !scopeSelect.querySelector('option[value="favorites"]')) {
    const favOpt = document.createElement('option');
    favOpt.value = 'favorites';
    favOpt.textContent = I18n.t('papers_filter_scope_fav');
    scopeSelect.appendChild(favOpt);
  }

  const categories = CategoryService.getAll();
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  // Populate quick select with ONLY the 23 major CS/CE/IT domains (no 502-item flat dropdown)
  CategoryService.getRoots({ activeOnly: true }).forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    categorySelect.appendChild(opt);
  });

  let savedView = 'grid';
  try {
    const v = localStorage.getItem(VIEW_MODE_KEY);
    if (v === 'list' || v === 'grid') savedView = v;
  } catch {
    // Ignore storage error
  }

  const state = {
    search: getQueryParam('q') || '',
    categoryId: getQueryParam('category') || '',
    status: getQueryParam('status') || '',
    year: getQueryParam('year') || '',
    scope: getQueryParam('scope') || 'all',
    sort: getQueryParam('sort') || 'newest',
    viewMode: savedView,
    page: 1,
    pageSize: PAGE_SIZE_DEFAULT
  };
  if (state.search && searchInput) searchInput.value = state.search;
  if (state.categoryId && categorySelect) {
    const selCat = CategoryService.getById(state.categoryId);
    if (selCat && !selCat.parent_id) categorySelect.value = state.categoryId;
  }
  if (state.status && statusSelect) statusSelect.value = state.status;

  // Mount compact searchable hierarchical TopicPicker for selecting any of the 502 CS/CE/IT topics/subtopics
  let papersTopicPicker = null;
  const papersTreeEl = document.getElementById('papers-tree-picker');
  if (papersTreeEl) {
    papersTopicPicker = TopicPicker.mount(papersTreeEl, {
      mode: 'single',
      compact: true,
      activeOnly: true,
      selected: state.categoryId ? Number(state.categoryId) : null,
      placeholder: 'جست‌وجو در ۵۰۲ موضوع و زیرشاخه علوم کامپیوتر...',
      emptyLabel: 'همه حوزه‌ها و زیرموضوعات (برای انتخاب دقیق کلیک کنید)',
      maxHeight: '220px',
      onChange(val) {
        state.categoryId = val ? String(val) : '';
        const cObj = val ? CategoryService.getById(val) : null;
        categorySelect.value = cObj && !cObj.parent_id ? String(cObj.id) : '';
        state.page = 1;
        render();
      }
    });
  }
  if (state.scope && scopeSelect) scopeSelect.value = state.scope;
  if (state.sort && sortSelect) sortSelect.value = state.sort;

  // Mount Grid / List View Switcher next to clear filters button
  if (clearBtn && clearBtn.parentElement && !document.getElementById('pv-view-switcher')) {
    const switcher = document.createElement('div');
    switcher.id = 'pv-view-switcher';
    switcher.className = 'd-flex align-center gap-1';
    switcher.innerHTML = `
      <button type="button" class="pv-btn pv-btn-sm ${state.viewMode === 'grid' ? 'pv-btn-primary' : 'pv-btn-secondary'}" data-view-mode="grid" aria-label="Grid view" title="${escapeHtml(I18n.pick('نمای کارتی', 'Grid View'))}">${pvIcon('grid-four', 16)}</button>
      <button type="button" class="pv-btn pv-btn-sm ${state.viewMode === 'list' ? 'pv-btn-primary' : 'pv-btn-secondary'}" data-view-mode="list" aria-label="List view" title="${escapeHtml(I18n.pick('نمای جدولی', 'List View'))}">${pvIcon('list-bullets', 16)}</button>
    `;
    clearBtn.parentElement.insertBefore(switcher, clearBtn);
    switcher.querySelectorAll('[data-view-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.viewMode = btn.dataset.viewMode;
        try {
          localStorage.setItem(VIEW_MODE_KEY, state.viewMode);
        } catch {
          // Ignore
        }
        switcher.querySelectorAll('[data-view-mode]').forEach((b) => {
          const active = b.dataset.viewMode === state.viewMode;
          b.className = `pv-btn pv-btn-sm ${active ? 'pv-btn-primary' : 'pv-btn-secondary'}`;
        });
        render();
      });
    });
  }

  function syncFilterLabels() {
    if (searchInput) searchInput.placeholder = I18n.t('papers_search_ph');
    if (categorySelect && categorySelect.options[0]) categorySelect.options[0].textContent = I18n.t('papers_filter_cat');
    if (statusSelect && statusSelect.options[0]) statusSelect.options[0].textContent = I18n.t('papers_filter_status');
    if (scopeSelect) {
      const map = {
        all: I18n.t('papers_filter_scope_all'),
        owned: I18n.t('papers_filter_scope_own'),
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
    state.year = '';
    state.scope = 'all';
    state.sort = 'newest';
    state.page = 1;
    searchInput.value = '';
    categorySelect.value = '';
    if (papersTopicPicker) papersTopicPicker.setValue(null);
    statusSelect.value = '';
    if (yearSelect) yearSelect.value = '';
    scopeSelect.value = 'all';
    sortSelect.value = 'newest';
    render();
  }

  function renderGridView(items) {
    return `
      <div class="pv-grid pv-grid-3">
        ${items
          .map((p) => {
            const owner = UserService.getUserById(p.owner_id);
            const isFav = FavoriteService.isFavorite(user.id, p.id);
            const catName = catMap.get(p.category_id) || '—';
            const isSelected = selectedIds.has(p.id);
            return `
              <article class="pv-paper-card ${isSelected ? 'pv-selected' : ''}">
                <div class="pv-paper-cover">
                  <div class="d-flex align-center gap-2">
                    <input type="checkbox" class="pv-paper-select-chk" data-select-id="${p.id}" ${isSelected ? 'checked' : ''} aria-label="انتخاب مقاله ${escapeHtml(p.title)}">
                    <span class="pv-badge" style="background:rgba(168,213,184,0.18);color:#A8D5B8;border:1px solid rgba(168,213,184,0.28);">${escapeHtml(catName)}</span>
                  </div>
                  <div class="d-flex align-center gap-2">
                    <span class="text-xs fw-bold" style="color:#E2F2E8;">${p.publication_year}</span>
                    <button
                      type="button"
                      class="pv-fav-btn ${isFav ? 'active' : ''}"
                      data-fav-id="${p.id}"
                      style="color:${isFav ? '#FBBF24' : '#A8D5B8'};"
                      aria-label="${escapeHtml(I18n.pick('نشان‌گذاری مقاله', 'Toggle bookmark'))}"
                    >${pvIcon(isFav ? 'star-fill' : 'star', 17)}</button>
                  </div>
                </div>
                <div class="pv-paper-card-body">
                  <a href="./paper-detail.html?id=${p.id}" class="pv-paper-title">${escapeHtml(p.title)}</a>
                  <div class="pv-paper-meta">
                    <span>${escapeHtml(p.authors)}</span>
                  </div>
                  ${p.doi ? `<div class="text-xs text-muted" style="direction:ltr;font-family:var(--pv-font-mono);text-align:start;">DOI: ${escapeHtml(p.doi)}</div>` : ''}
                  <div class="d-flex flex-wrap align-center gap-1 mt-1">
                    ${renderStatusBadge(p.userStatus)}
                    ${p.hasSummary ? `<span class="pv-badge pv-badge-gold">${escapeHtml(I18n.pick('دارای خلاصه', 'Summary'))}</span>` : ''}
                    ${p.shareCount > 0 ? `<span class="pv-badge pv-badge-muted" title="${escapeHtml(I18n.pick('تعداد اشتراک‌گذاری', 'Shares'))}">${pvIcon('share-network', 12)} ${p.shareCount}</span>` : ''}
                    ${p.commentCount > 0 ? `<span class="pv-badge pv-badge-muted" title="${escapeHtml(I18n.pick('تعداد دیدگاه', 'Comments'))}">${pvIcon('chat-circle-dots', 12)} ${p.commentCount}</span>` : ''}
                    ${
                      p.isOwner
                        ? `<span class="pv-badge pv-badge-primary">${escapeHtml(I18n.pick('مالک', 'Owner'))}</span>`
                        : `<span class="pv-badge pv-badge-muted">${escapeHtml(I18n.pick(`اشتراکی (${owner?.full_name || '—'})`, `Shared (${owner?.full_name || '—'})`))}</span>`
                    }
                  </div>
                  <div class="d-flex flex-wrap gap-1 mt-auto pt-2" style="border-top:1px solid var(--pv-border);">
                    <a href="./paper-detail.html?id=${p.id}" class="pv-btn pv-btn-primary pv-btn-sm">${escapeHtml(I18n.pick('میز کار', 'Open'))}</a>
                    <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-add-list" data-id="${p.id}">${pvIcon('bookmark-simple', 14)} ${escapeHtml(I18n.pick('فهرست', 'List'))}</button>
                    ${
                      p.isOwner
                        ? `
                          <a href="./paper-form.html?id=${p.id}" class="pv-btn pv-btn-secondary pv-btn-sm">${escapeHtml(I18n.t('btn_edit'))}</a>
                          <button type="button" class="pv-btn pv-btn-danger pv-btn-sm btn-del-paper" data-id="${p.id}" data-title="${escapeHtml(p.title)}">${escapeHtml(I18n.t('btn_delete'))}</button>
                        `
                        : ''
                    }
                  </div>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;
  }

  function renderTableView(items) {
    return `
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead>
            <tr>
              <th style="width:36px;">انتخاب</th>
              <th style="width:42px;">${pvIcon('star', 15)}</th>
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
                const isSelected = selectedIds.has(p.id);
                return `
                  <tr>
                    <td><input type="checkbox" class="pv-paper-select-chk" data-select-id="${p.id}" ${isSelected ? 'checked' : ''} aria-label="انتخاب مقاله ${escapeHtml(p.title)}"></td>
                    <td>
                      <button
                        type="button"
                        class="pv-fav-btn ${isFav ? 'active' : ''}"
                        data-fav-id="${p.id}"
                        aria-label="${escapeHtml(I18n.pick('نشان‌گذاری مقاله', 'Toggle bookmark'))}"
                        data-tooltip="${escapeHtml(isFav ? I18n.pick('حذف از علاقه‌مندی‌ها', 'Remove bookmark') : I18n.pick('افزودن به علاقه‌مندی‌ها', 'Add bookmark'))}"
                      >${pvIcon(isFav ? 'star-fill' : 'star', 17)}</button>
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
                        <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-add-list" data-id="${p.id}">${pvIcon('bookmark-simple', 14)} ${escapeHtml(I18n.pick('فهرست', 'List'))}</button>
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
        icon: 'magnifying-glass',
        title: I18n.t('papers_empty_title'),
        description: I18n.t('papers_empty_desc'),
        actionHtml: `<button type="button" class="pv-btn pv-btn-secondary pv-btn-sm" id="empty-reset-filters">${escapeHtml(I18n.t('btn_clear_filters'))}</button>`
      });
      const resetBtn = document.getElementById('empty-reset-filters');
      if (resetBtn) resetBtn.addEventListener('click', resetFilters);
      return;
    }

    container.innerHTML = state.viewMode === 'grid' ? renderGridView(items) : renderTableView(items);

    const syncBulkBar = () => {
      if (!bulkBar) return;
      const count = selectedIds.size;
      bulkBar.classList.toggle('hidden', count === 0);
      if (bulkCountEl) bulkCountEl.textContent = `${count} مقاله انتخاب شده`;
      if (bulkSelectAll) {
        bulkSelectAll.checked = items.length > 0 && items.every((p) => selectedIds.has(p.id));
      }
    };
    syncBulkBar();

    container.querySelectorAll('[data-select-id]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const pid = Number(chk.dataset.selectId);
        if (chk.checked) selectedIds.add(pid);
        else selectedIds.delete(pid);
        const card = chk.closest ? chk.closest('.pv-paper-card') : null;
        if (card) card.classList.toggle('pv-selected', chk.checked);
        syncBulkBar();
      });
    });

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
    if (papersTopicPicker) papersTopicPicker.setValue(state.categoryId ? Number(state.categoryId) : null);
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
  if (yearSelect) {
    if (state.year) yearSelect.value = state.year;
    yearSelect.addEventListener('change', (e) => {
      state.year = e.target.value;
      state.page = 1;
      render();
    });
  }

  if (bulkSelectAll) {
    bulkSelectAll.addEventListener('change', () => {
      const visibleChecks = document.querySelectorAll('[data-select-id]');
      visibleChecks.forEach((chk) => {
        const pid = Number(chk.dataset.selectId);
        chk.checked = bulkSelectAll.checked;
        if (bulkSelectAll.checked) selectedIds.add(pid);
        else selectedIds.delete(pid);
      });
      render();
    });
  }

  const bulkClearBtn = document.getElementById('bulk-clear-btn');
  if (bulkClearBtn) {
    bulkClearBtn.addEventListener('click', () => {
      selectedIds.clear();
      render();
    });
  }

  const bulkBookmarkBtn = document.getElementById('bulk-bookmark-btn');
  if (bulkBookmarkBtn) {
    bulkBookmarkBtn.addEventListener('click', () => {
      let added = 0;
      selectedIds.forEach((pid) => {
        if (!FavoriteService.isFavorite(user.id, pid)) {
          FavoriteService.toggle(user.id, pid);
          added++;
        }
      });
      Toast.success(added > 0 ? `${added} مقاله به علاقه‌مندی‌ها اضافه شد.` : 'همه مقالات انتخاب‌شده قبلاً نشان‌گذاری شده بودند.');
      selectedIds.clear();
      render();
    });
  }

  const bulkStatusBtn = document.getElementById('bulk-status-apply-btn');
  const bulkStatusSel = document.getElementById('bulk-status-select');
  if (bulkStatusBtn && bulkStatusSel) {
    bulkStatusBtn.addEventListener('click', () => {
      const nextSt = bulkStatusSel.value;
      let updated = 0;
      selectedIds.forEach((pid) => {
        const r = ReadingProgressService.updateStatus(user, pid, nextSt);
        if (r.ok) updated++;
      });
      Toast.success(`وضعیت مطالعه ${updated} مقاله به‌روزرسانی شد.`);
      selectedIds.clear();
      render();
    });
  }

  const bulkAddListBtn = document.getElementById('bulk-add-list-btn');
  if (bulkAddListBtn) {
    bulkAddListBtn.addEventListener('click', () => {
      const myLists = ReadingListService.getMyLists(user.id);
      if (myLists.length === 0) {
        Toast.warning('ابتدا یک فهرست مطالعه ایجاد کنید.');
        return;
      }
      Modal.open({
        title: `افزودن گروهی ${selectedIds.size} مقاله به فهرست مطالعه`,
        bodyHtml: `
          <div class="pv-form-group mb-0">
            <label for="bulk-modal-list-sel" class="pv-label">انتخاب فهرست مقصد</label>
            <select id="bulk-modal-list-sel" class="pv-select">
              ${myLists.map((l) => `<option value="${l.id}">${escapeHtml(l.title)} (${l.items.length})</option>`).join('')}
            </select>
          </div>
        `,
        footerHtml: `
          <button type="button" class="pv-btn pv-btn-secondary" id="bulk-l-cancel">انصراف</button>
          <button type="button" class="pv-btn pv-btn-primary" id="bulk-l-ok">افزودن گروهی</button>
        `,
        onMount(overlay) {
          overlay.querySelector('#bulk-l-cancel').addEventListener('click', () => Modal.close());
          overlay.querySelector('#bulk-l-ok').addEventListener('click', () => {
            const listId = Number(overlay.querySelector('#bulk-modal-list-sel').value);
            let count = 0;
            selectedIds.forEach((pid) => {
              if (ReadingListService.addPaperToList(user, listId, pid).ok) count++;
            });
            Modal.close();
            Toast.success(`${count} مقاله به فهرست مطالعه اضافه شد.`);
            selectedIds.clear();
            render();
          });
        }
      });
    });
  }

  clearBtn.addEventListener('click', resetFilters);

  mountShell();
  syncFilterLabels();
  render();
})();
