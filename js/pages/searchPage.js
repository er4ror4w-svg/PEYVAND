/**
 * Controller for PG-04b: Dedicated Advanced Search (FR-05 / UC-05)
 * Supports Persian/English normalization (ی/ي, ک/ك), multi-word matching, DOI,
 * multi-criteria filters, saved filter presets, URL query persistence, Grid/Table toggle,
 * and strict BR-01/BR-04 privacy (never searches private notes or unauthorized papers).
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES, READING_STATUS } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { FavoriteService } from '../services/favoriteService.js';
import { UserService } from '../services/authService.js';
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
import { debounce, escapeHtml, normalizeText, getQueryParam } from '../utils/helpers.js';

const PRESETS_KEY = 'peyvand_search_presets_v1';

function loadPresets() {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function savePresets(list) {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function runAdvancedSearch(user, filters) {
  let papers = PaperService.getAccessiblePapers(user);
  const summaries = DataRepository.getAll('summaries');
  const summaryMap = new Map(summaries.map((s) => [s.paper_id, s]));
  const progressMap = new Map(
    DataRepository.getAll('readingProgress')
      .filter((r) => r.user_id === user.id)
      .map((r) => [r.paper_id, r.status])
  );
  const favSet = new Set(FavoriteService.getIds(user.id));
  const shareCountMap = new Map();
  DataRepository.getAll('shares')
    .filter((s) => !s.is_revoked)
    .forEach((s) => shareCountMap.set(s.paper_id, (shareCountMap.get(s.paper_id) || 0) + 1));
  const commentCountMap = new Map();
  DataRepository.getAll('comments').forEach((c) =>
    commentCountMap.set(c.paper_id, (commentCountMap.get(c.paper_id) || 0) + 1)
  );

  // Scope
  if (filters.scope === 'owned') papers = papers.filter((p) => p.owner_id === user.id);
  else if (filters.scope === 'shared') papers = papers.filter((p) => p.owner_id !== user.id);
  else if (filters.scope === 'favorites') papers = papers.filter((p) => favSet.has(p.id));

  // Category / Multi-Topic Hierarchical Filter
  const selectedTopicIds = [];
  if (Array.isArray(filters.categoryIds) && filters.categoryIds.length > 0) {
    filters.categoryIds.forEach((id) => { if (Number(id)) selectedTopicIds.push(Number(id)); });
  }
  if (filters.categoryId && !selectedTopicIds.includes(Number(filters.categoryId))) {
    selectedTopicIds.push(Number(filters.categoryId));
  }
  if (selectedTopicIds.length > 0) {
    const allowedIds = new Set();
    selectedTopicIds.forEach((tid) => {
      CategoryService.getDescendantIds(tid).forEach((d) => allowedIds.add(Number(d)));
    });
    papers = papers.filter(
      (p) =>
        allowedIds.has(Number(p.category_id)) ||
        (p.subtopic_id && allowedIds.has(Number(p.subtopic_id))) ||
        (Array.isArray(p.related_category_ids) && p.related_category_ids.some((rid) => allowedIds.has(Number(rid))))
    );
  }

  // Reading status
  if (filters.status) {
    papers = papers.filter((p) => (progressMap.get(p.id) || READING_STATUS.QUEUED) === filters.status);
  }

  // Year range
  if (filters.yearFrom) papers = papers.filter((p) => Number(p.publication_year) >= Number(filters.yearFrom));
  if (filters.yearTo) papers = papers.filter((p) => Number(p.publication_year) <= Number(filters.yearTo));

  // Has summary
  if (filters.hasSummary === 'yes') papers = papers.filter((p) => summaryMap.has(p.id));
  else if (filters.hasSummary === 'no') papers = papers.filter((p) => !summaryMap.has(p.id));

  // Author filter
  if (filters.author && filters.author.trim()) {
    const aq = normalizeText(filters.author);
    papers = papers.filter((p) => normalizeText(p.authors).includes(aq));
  }

  // Multi-word normalized Persian/English + DOI + public summary search (NEVER private notes!)
  if (filters.q && filters.q.trim()) {
    const tokens = normalizeText(filters.q).split(' ').filter(Boolean);
    const catMap = new Map(CategoryService.getAll().map((c) => [c.id, c.name]));
    papers = papers.filter((p) => {
      const sum = summaryMap.get(p.id);
      const haystack = normalizeText(
        `${p.title} ${p.title_en || ''} ${p.authors} ${p.doi || ''} ${(p.keywords || []).join(' ')} ${p.venue || ''} ${catMap.get(p.category_id) || ''} ${p.subtopic_id ? catMap.get(p.subtopic_id) || '' : ''} ${sum?.summary_text || ''} ${sum?.key_findings || ''}`
      );
      return tokens.every((tok) => haystack.includes(tok));
    });
  }

  // Sort
  const sort = filters.sort || 'newest';
  if (sort === 'newest') papers.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  else if (sort === 'year_desc') papers.sort((a, b) => b.publication_year - a.publication_year);
  else if (sort === 'year_asc') papers.sort((a, b) => a.publication_year - b.publication_year);
  else if (sort === 'title_asc') papers.sort((a, b) => a.title.localeCompare(b.title, 'fa'));
  else if (sort === 'popular') {
    const score = (p) =>
      (shareCountMap.get(p.id) || 0) * 3 + (commentCountMap.get(p.id) || 0) * 2 + (summaryMap.has(p.id) ? 1 : 0);
    papers.sort((a, b) => score(b) - score(a) || b.publication_year - a.publication_year);
  }

  const page = Number(filters.page) || 1;
  const pageSize = Number(filters.pageSize) || 6;
  const total = papers.length;
  const start = (page - 1) * pageSize;
  const items = papers.slice(start, start + pageSize).map((p) => ({
    ...p,
    userStatus: progressMap.get(p.id) || READING_STATUS.QUEUED,
    hasSummary: summaryMap.has(p.id),
    isOwner: p.owner_id === user.id,
    shareCount: shareCountMap.get(p.id) || 0,
    commentCount: commentCountMap.get(p.id) || 0
  }));

  return { items, total, page, pageSize };
}

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth([ROLES.USER, ROLES.ADMIN]);
  if (!user) return;

  renderAppShell({
    user,
    activeNav: 'search',
    breadcrumbs: [
      { label: 'داشبورد', href: user.role === ROLES.ADMIN ? '../admin/dashboard.html' : './dashboard.html' },
      { label: 'جست‌وجوی پیشرفته' }
    ]
  });

  const qEl = document.getElementById('adv-q');
  const authorEl = document.getElementById('adv-author');
  const catEl = document.getElementById('adv-category');
  const statusEl = document.getElementById('adv-status');
  const yearFromEl = document.getElementById('adv-year-from');
  const yearToEl = document.getElementById('adv-year-to');
  const scopeEl = document.getElementById('adv-scope');
  const hasSumEl = document.getElementById('adv-has-summary');
  const sortEl = document.getElementById('adv-sort');
  const clearBtn = document.getElementById('adv-clear-btn');
  const savePresetBtn = document.getElementById('adv-save-preset-btn');
  const viewToggleEl = document.getElementById('adv-view-toggle');

  const categories = CategoryService.getAll();
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  // Keep quick select clean with ONLY the 23 Major CS/CE/IT Domains
  CategoryService.getRoots({ activeOnly: true }).forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    catEl.appendChild(opt);
  });

  // Restore state from URL query params (preserves search when returning from detail page!)
  const initialCatsParam = (getQueryParam('categories') || '')
    .split(',')
    .map((x) => Number(x.trim()))
    .filter(Boolean);
  const initialSingleCat = getQueryParam('category') || '';
  if (initialSingleCat && !initialCatsParam.includes(Number(initialSingleCat))) {
    initialCatsParam.push(Number(initialSingleCat));
  }

  const state = {
    q: getQueryParam('q') || '',
    author: getQueryParam('author') || '',
    categoryId: initialSingleCat,
    categoryIds: initialCatsParam,
    status: getQueryParam('status') || '',
    yearFrom: getQueryParam('yfrom') || '',
    yearTo: getQueryParam('yto') || '',
    scope: getQueryParam('scope') || 'all',
    hasSummary: getQueryParam('summary') || 'all',
    sort: getQueryParam('sort') || 'newest',
    viewMode: getQueryParam('view') === 'table' ? 'table' : 'grid',
    page: Number(getQueryParam('page')) || 1,
    pageSize: 6
  };

  let advTopicPicker = null;
  const advPickerEl = document.getElementById('adv-topics-tree-picker');
  if (advPickerEl) {
    advTopicPicker = TopicPicker.mount(advPickerEl, {
      mode: 'multi',
      compact: true,
      activeOnly: true,
      selected: state.categoryIds,
      placeholder: 'جست‌وجو و انتخاب هم‌زمان چند موضوع یا زیرشاخه علمی...',
      emptyLabel: 'همه موضوعات علمی (برای فیلتر چندموضوعی کلیک کنید)',
      maxHeight: '220px',
      onChange(ids) {
        state.categoryIds = ids.map(Number);
        state.categoryId = ids.length === 1 ? String(ids[0]) : '';
        const singleObj = state.categoryId ? CategoryService.getById(state.categoryId) : null;
        catEl.value = singleObj && !singleObj.parent_id ? String(singleObj.id) : '';
        state.page = 1;
        renderResults();
      }
    });
  }

  function syncInputsFromState() {
    qEl.value = state.q;
    authorEl.value = state.author;
    const singleObj = state.categoryId ? CategoryService.getById(state.categoryId) : null;
    catEl.value = singleObj && !singleObj.parent_id ? String(singleObj.id) : '';
    if (advTopicPicker) advTopicPicker.setValue(state.categoryIds || (state.categoryId ? [Number(state.categoryId)] : []));
    statusEl.value = state.status;
    yearFromEl.value = state.yearFrom;
    yearToEl.value = state.yearTo;
    scopeEl.value = state.scope;
    hasSumEl.value = state.hasSummary;
    sortEl.value = state.sort;
  }

  function syncUrlFromState() {
    if (typeof history === 'undefined' || !history.replaceState) return;
    const params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.author) params.set('author', state.author);
    if (state.categoryIds && state.categoryIds.length > 0) params.set('categories', state.categoryIds.join(','));
    else if (state.categoryId) params.set('category', state.categoryId);
    if (state.status) params.set('status', state.status);
    if (state.yearFrom) params.set('yfrom', state.yearFrom);
    if (state.yearTo) params.set('yto', state.yearTo);
    if (state.scope !== 'all') params.set('scope', state.scope);
    if (state.hasSummary !== 'all') params.set('summary', state.hasSummary);
    if (state.sort !== 'newest') params.set('sort', state.sort);
    if (state.viewMode !== 'grid') params.set('view', state.viewMode);
    if (state.page > 1) params.set('page', String(state.page));
    const qs = params.toString();
    try {
      history.replaceState(null, '', qs ? `?${qs}` : window.location.pathname);
    } catch {
      // Ignore on file:// if restricted
    }
  }

  function renderViewToggle() {
    viewToggleEl.innerHTML = `
      <button type="button" class="pv-btn pv-btn-sm ${state.viewMode === 'grid' ? 'pv-btn-primary' : 'pv-btn-secondary'}" data-vm="grid" title="نمای کارتی">${pvIcon('grid-four', 15)}</button>
      <button type="button" class="pv-btn pv-btn-sm ${state.viewMode === 'table' ? 'pv-btn-primary' : 'pv-btn-secondary'}" data-vm="table" title="نمای جدولی">${pvIcon('list-bullets', 15)}</button>
    `;
    viewToggleEl.querySelectorAll('[data-vm]').forEach((b) => {
      b.addEventListener('click', () => {
        state.viewMode = b.dataset.vm;
        renderViewToggle();
        renderResults();
      });
    });
  }

  function renderPresets() {
    const bar = document.getElementById('adv-presets-bar');
    const presets = loadPresets();
    if (presets.length === 0) {
      bar.innerHTML = '';
      return;
    }
    bar.innerHTML = `
      <div class="d-flex flex-wrap align-center gap-2">
        <span class="text-xs fw-bold text-muted">فیلترهای ذخیره‌شده:</span>
        ${presets
          .map(
            (pr, i) => `
          <span class="pv-chip-btn">
            <button type="button" class="btn-apply-preset" data-idx="${i}" style="background:none;border:none;color:inherit;cursor:pointer;padding:0;font-weight:600;">${escapeHtml(pr.name)}</button>
            <button type="button" class="btn-del-preset" data-idx="${i}" style="background:none;border:none;color:var(--pv-danger);cursor:pointer;padding:0 2px;" aria-label="حذف">×</button>
          </span>
        `
          )
          .join('')}
      </div>
    `;
    bar.querySelectorAll('.btn-apply-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pr = loadPresets()[Number(btn.dataset.idx)];
        if (!pr) return;
        Object.assign(state, pr.filters, { page: 1 });
        syncInputsFromState();
        renderResults();
        Toast.info(`فیلتر «${pr.name}» اعمال شد.`);
      });
    });
    bar.querySelectorAll('.btn-del-preset').forEach((btn) => {
      btn.addEventListener('click', () => {
        const list = loadPresets();
        list.splice(Number(btn.dataset.idx), 1);
        savePresets(list);
        renderPresets();
      });
    });
  }

  function renderResults() {
    syncUrlFromState();
    const res = runAdvancedSearch(user, state);
    document.getElementById('adv-results-count').textContent = `تعداد نتایج یافت‌شده: ${res.total} مقاله`;
    const container = document.getElementById('adv-results-container');
    const pagEl = document.getElementById('adv-pagination');
    pagEl.innerHTML = '';

    if (res.items.length === 0) {
      container.innerHTML = renderEmptyState({
        icon: 'magnifying-glass',
        title: 'مقاله‌ای با این ترکیب فیلتر یافت نشد',
        description: 'بخش‌هایی از فیلترها را تغییر دهید یا تمام فیلترها را پاک کنید.',
        actionHtml: '<button type="button" id="adv-empty-reset" class="pv-btn pv-btn-secondary pv-btn-sm">پاک کردن فیلترها</button>'
      });
      const rbtn = document.getElementById('adv-empty-reset');
      if (rbtn) rbtn.addEventListener('click', clearAllFilters);
      return;
    }

    if (state.viewMode === 'grid') {
      container.innerHTML = `
        <div class="pv-grid pv-grid-3">
          ${res.items
            .map((p) => {
              const owner = UserService.getUserById(p.owner_id);
              const isFav = FavoriteService.isFavorite(user.id, p.id);
              return `
                <article class="pv-paper-card">
                  <div class="pv-paper-cover">
                    <span class="pv-badge" style="background:rgba(168,213,184,0.18);color:#A8D5B8;">${escapeHtml(catMap.get(p.category_id) || '—')}</span>
                    <div class="d-flex align-center gap-2">
                      <span class="text-xs fw-bold" style="color:#E2F2E8;">${p.publication_year}</span>
                      <button type="button" class="pv-fav-btn ${isFav ? 'active' : ''}" data-fav-id="${p.id}" style="color:${isFav ? '#C8A45D' : '#A8D5B8'};">${pvIcon(isFav ? 'star-fill' : 'star', 16)}</button>
                    </div>
                  </div>
                  <div class="pv-paper-card-body">
                    <a href="./paper-detail.html?id=${p.id}" class="pv-paper-title">${escapeHtml(p.title)}</a>
                    <div class="pv-paper-meta"><span>${escapeHtml(p.authors)}</span></div>
                    ${p.doi ? `<div class="text-xs text-muted ltr-text mono-text">DOI: ${escapeHtml(p.doi)}</div>` : ''}
                    <div class="d-flex flex-wrap gap-1 mt-1">
                      ${renderStatusBadge(p.userStatus)}
                      ${p.hasSummary ? '<span class="pv-badge pv-badge-gold">دارای خلاصه</span>' : ''}
                      <span class="pv-badge pv-badge-muted">${p.isOwner ? 'مالک' : `اشتراکی (${escapeHtml(owner?.full_name || '—')})`}</span>
                    </div>
                    <div class="d-flex justify-between align-center mt-auto pt-2" style="border-top:1px solid var(--pv-border);">
                      <span class="text-xs text-muted">${pvIcon('share-network', 12)} ${p.shareCount} • ${pvIcon('chat-circle-dots', 12)} ${p.commentCount}</span>
                      <a href="./paper-detail.html?id=${p.id}" class="pv-btn pv-btn-primary pv-btn-sm">باز کردن</a>
                    </div>
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="pv-table-wrap">
          <table class="pv-table">
            <thead>
              <tr>
                <th>عنوان مقاله</th>
                <th>نویسندگان</th>
                <th>دسته‌بندی</th>
                <th>سال</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              ${res.items
                .map(
                  (p) => `
                <tr>
                  <td data-label="عنوان مقاله">
                    <a href="./paper-detail.html?id=${p.id}" class="fw-bold">${escapeHtml(p.title)}</a>
                    ${p.doi ? `<div class="text-xs text-muted ltr-text mono-text">${escapeHtml(p.doi)}</div>` : ''}
                  </td>
                  <td data-label="نویسندگان" class="text-sm">${escapeHtml(p.authors)}</td>
                  <td data-label="دسته‌بندی"><span class="pv-badge pv-badge-muted">${escapeHtml(catMap.get(p.category_id) || '—')}</span></td>
                  <td data-label="سال" class="fw-bold">${p.publication_year}</td>
                  <td data-label="وضعیت">${renderStatusBadge(p.userStatus)}</td>
                  <td data-label="عملیات"><a href="./paper-detail.html?id=${p.id}" class="pv-btn pv-btn-primary pv-btn-sm">میز کار</a></td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    container.querySelectorAll('[data-fav-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const added = FavoriteService.toggle(user.id, Number(btn.dataset.favId));
        Toast.info(added ? 'مقاله نشان‌گذاری شد.' : 'از علاقه‌مندی‌ها حذف شد.');
        renderResults();
      });
    });

    pagEl.appendChild(
      renderPagination({
        currentPage: state.page,
        totalItems: res.total,
        pageSize: state.pageSize,
        onPageChange: (next) => {
          state.page = next;
          renderResults();
        }
      })
    );
  }

  function clearAllFilters() {
    Object.assign(state, {
      q: '',
      author: '',
      categoryId: '',
      categoryIds: [],
      status: '',
      yearFrom: '',
      yearTo: '',
      scope: 'all',
      hasSummary: 'all',
      sort: 'newest',
      page: 1
    });
    syncInputsFromState();
    renderResults();
  }

  const triggerSearch = debounce(() => {
    state.q = qEl.value;
    state.author = authorEl.value;
    state.yearFrom = yearFromEl.value;
    state.yearTo = yearToEl.value;
    state.page = 1;
    renderResults();
  }, 180);

  [qEl, authorEl, yearFromEl, yearToEl].forEach((el) => el.addEventListener('input', triggerSearch));
  [catEl, statusEl, scopeEl, hasSumEl, sortEl].forEach((el) =>
    el.addEventListener('change', () => {
      if (el === catEl) {
        state.categoryId = catEl.value;
        state.categoryIds = catEl.value ? [Number(catEl.value)] : [];
        if (advTopicPicker) advTopicPicker.setValue(state.categoryIds);
      }
      state.status = statusEl.value;
      state.scope = scopeEl.value;
      state.hasSummary = hasSumEl.value;
      state.sort = sortEl.value;
      state.page = 1;
      renderResults();
    })
  );

  clearBtn.addEventListener('click', clearAllFilters);
  savePresetBtn.addEventListener('click', () => {
    Modal.open({
      title: 'ذخیره فیلتر جست‌وجوی پرکاربرد',
      bodyHtml: `
        <div class="pv-form-group mb-0">
          <label for="preset-name-input" class="pv-label">نام فیلتر <span class="req">*</span></label>
          <input type="text" id="preset-name-input" class="pv-input" placeholder="مثلاً: مقالات NLP تکمیل‌نشده">
        </div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="pr-cancel">انصراف</button>
        <button type="button" class="pv-btn pv-btn-primary" id="pr-save">ذخیره</button>
      `,
      onMount(overlay) {
        overlay.querySelector('#pr-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#pr-save').addEventListener('click', () => {
          const name = overlay.querySelector('#preset-name-input').value.trim();
          if (name.length < 2) {
            Toast.error('لطفاً یک نام معتبر برای فیلتر وارد کنید.');
            return;
          }
          const list = loadPresets();
          list.unshift({
            name,
            filters: {
              q: state.q,
              author: state.author,
              categoryId: state.categoryId,
              status: state.status,
              yearFrom: state.yearFrom,
              yearTo: state.yearTo,
              scope: state.scope,
              hasSummary: state.hasSummary,
              sort: state.sort
            }
          });
          savePresets(list.slice(0, 8));
          Modal.close();
          renderPresets();
          Toast.success(`فیلتر «${name}» ذخیره شد.`);
        });
      }
    });
  });

  syncInputsFromState();
  renderViewToggle();
  renderPresets();
  renderResults();
})();
