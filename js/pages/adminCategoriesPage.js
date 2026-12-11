/**
 * PG-15: Admin Scientific Domains Management Controller («مدیریت حوزه‌های علمی»)
 * Full CS/CE/IT hierarchical taxonomy management:
 * - Expandable/collapsible unlimited-depth tree + paginated table
 * - Create root/subtopic, Edit FA/EN/description/icon, Move to another parent, Merge duplicate topics
 * - Deactivate & Restore, Dependency-guarded permanent delete
 * - Researcher Topic Suggestions review queue (Approve / Reject)
 * - Complete Topic Change History log
 */

import { ROLES, resolvePath } from '../config/constants.js';
import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl, PermissionService } from '../core/permissions.js';
import { CategoryService, TOPIC_ICON_OPTIONS } from '../services/paperService.js';
import { renderAppShell, Toast, Modal, renderEmptyState, renderPagination } from '../components/ui.js';
import { TopicPicker } from '../components/topicPicker.js';
import { pvIcon } from '../components/icons.js';
import { escapeHtml, formatPersianDate, formatPersianDateTime } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth(ROLES.ADMIN, 'categories.view');
  if (!user) return;

  renderAppShell({
    user,
    activeNav: 'admin-categories',
    breadcrumbs: [
      { label: 'پنل مدیریت', href: resolvePath('pages/admin/dashboard.html') },
      { label: 'مدیریت حوزه‌های علمی' }
    ]
  });

  const canCreate = PermissionService.hasRbacPermission(user, 'categories.create') || PermissionService.isAdmin(user);
  const canEdit = PermissionService.hasRbacPermission(user, 'categories.edit') || PermissionService.isAdmin(user);
  const canDelete = PermissionService.hasRbacPermission(user, 'categories.delete') || PermissionService.isAdmin(user);

  const newBtn = document.getElementById('btn-new-topic');
  const mergeBtn = document.getElementById('btn-merge-topics');
  if (newBtn) {
    newBtn.innerHTML = `${pvIcon('plus', 16)} <span>افزودن حوزه / موضوع جدید</span>`;
    if (!canCreate) newBtn.classList.add('hidden');
  }
  if (mergeBtn && !canEdit) mergeBtn.classList.add('hidden');

  let activeTab = 'tree';
  let viewMode = 'tree'; // 'tree' | 'table'
  let tablePage = 1;
  const TABLE_PAGE_SIZE = 20;
  const expandedTreeIds = new Set();

  const searchInput = document.getElementById('cat-search-input');
  const filterSelect = document.getElementById('cat-filter-select');
  const sortSelect = document.getElementById('cat-sort-select');
  const btnTree = document.getElementById('btn-view-tree');
  const btnTable = document.getElementById('btn-view-table');
  const sugStatusFilter = document.getElementById('sug-status-filter');

  function openTopicModal({ mode = 'create', topic = null, defaultParentId = null } = {}) {
    const isEdit = mode === 'edit' && topic;
    const selectedParent = isEdit ? topic.parent_id : defaultParentId;
    const selectedIcon = (isEdit ? topic.icon : null) || (selectedParent ? 'tag' : 'sparkle');
    let parentPickerApi = null;

    Modal.open({
      title: isEdit ? `ویرایش حوزه علمی «${topic.name}»` : defaultParentId ? 'افزودن زیرموضوع تخصصی' : 'افزودن حوزه علمی جدید',
      bodyHtml: `
        <form id="topic-modal-form" novalidate>
          <div class="row g-3">
            <div class="col-md-6">
              <label class="pv-label" for="tm-name">نام فارسی موضوع <span class="req">*</span></label>
              <input type="text" id="tm-name" class="pv-input" value="${escapeHtml(isEdit ? topic.name : '')}" placeholder="مثال: یادگیری فدرال" required>
            </div>
            <div class="col-md-6">
              <label class="pv-label" for="tm-name-en">نام انگلیسی موضوع</label>
              <input type="text" id="tm-name-en" class="pv-input" dir="ltr" value="${escapeHtml(isEdit ? topic.name_en || '' : '')}" placeholder="Federated Learning">
            </div>
            <div class="col-12">
              <label class="pv-label">موضوع والد (خالی = حوزه اصلی؛ جست‌وجو و انتخاب از درخت)</label>
              <div id="tm-parent-picker"></div>
            </div>
            <div class="col-12">
              <label class="pv-label" for="tm-desc">توضیحات حوزه علمی</label>
              <textarea id="tm-desc" class="pv-textarea" rows="2" placeholder="شرح کوتاه محدوده تخصصی...">${escapeHtml(isEdit ? topic.description || '' : '')}</textarea>
            </div>
            <div class="col-12">
              <label class="pv-label">آیکون موضوع</label>
              <div class="d-flex flex-wrap gap-1" id="tm-icon-picker">
                ${TOPIC_ICON_OPTIONS.map(
                  (ic) => `
                  <button type="button" class="pv-btn pv-btn-sm ${ic.key === selectedIcon ? 'pv-btn-primary' : 'pv-btn-secondary'}" data-pick-icon="${ic.key}" title="${escapeHtml(ic.label)}">
                    ${pvIcon(ic.key, 15)}
                  </button>
                `
                ).join('')}
              </div>
              <input type="hidden" id="tm-icon-val" value="${escapeHtml(selectedIcon)}">
            </div>
          </div>
          <div id="tm-error" class="pv-alert pv-alert-danger mt-3 hidden"></div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="tm-cancel">انصراف</button>
        <button type="button" class="pv-btn pv-btn-primary" id="tm-save">${isEdit ? 'ذخیره تغییرات' : 'ثبت موضوع'}</button>
      `,
      onMount(overlay) {
        parentPickerApi = TopicPicker.mount(overlay.querySelector('#tm-parent-picker'), {
          mode: 'single',
          selected: selectedParent,
          activeOnly: false,
          excludeIds: isEdit ? CategoryService.getDescendantIds(topic.id) : [],
          emptyLabel: 'بدون والد (حوزه علمی اصلی)',
          compact: true,
          maxHeight: '180px'
        });

        const iconInput = overlay.querySelector('#tm-icon-val');
        overlay.querySelectorAll('[data-pick-icon]').forEach((btn) => {
          btn.addEventListener('click', () => {
            iconInput.value = btn.dataset.pickIcon;
            overlay.querySelectorAll('[data-pick-icon]').forEach((b) => {
              b.classList.toggle('pv-btn-primary', b === btn);
              b.classList.toggle('pv-btn-secondary', b !== btn);
            });
          });
        });

        overlay.querySelector('#tm-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#tm-save').addEventListener('click', () => {
          const payload = {
            name: overlay.querySelector('#tm-name').value,
            name_en: overlay.querySelector('#tm-name-en').value,
            parent_id: parentPickerApi ? parentPickerApi.getValue() : null,
            description: overlay.querySelector('#tm-desc').value,
            icon: iconInput.value
          };
          const res = isEdit
            ? CategoryService.updateCategory(user, topic.id, payload)
            : CategoryService.createCategory(user, payload);
          if (!res.ok) {
            const errEl = overlay.querySelector('#tm-error');
            errEl.textContent = res.error;
            errEl.classList.remove('hidden');
            return;
          }
          Modal.close();
          Toast.success(isEdit ? `موضوع «${res.category.name}» به‌روزرسانی شد.` : `موضوع «${res.category.name}» ثبت شد و در کل سامانه قابل استفاده است.`);
          renderAll();
        });
      }
    });
  }

  function openMoveModal(topic) {
    let destPicker = null;
    Modal.open({
      title: `انتقال موضوع «${topic.name}» به والد دیگر`,
      bodyHtml: `
        <p class="text-xs text-muted mb-2">موضوع والد جدید را از درخت زیر انتخاب کنید (یا بدون انتخاب بگذارید تا به سطح حوزه اصلی منتقل شود).</p>
        <div id="move-parent-picker"></div>
        <div id="move-err" class="pv-alert pv-alert-danger mt-2 hidden"></div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="mv-cancel">انصراف</button>
        <button type="button" class="pv-btn pv-btn-primary" id="mv-save">انتقال موضوع</button>
      `,
      onMount(overlay) {
        destPicker = TopicPicker.mount(overlay.querySelector('#move-parent-picker'), {
          mode: 'single',
          selected: topic.parent_id,
          activeOnly: false,
          excludeIds: CategoryService.getDescendantIds(topic.id),
          emptyLabel: 'انتقال به سطح ریشه (حوزه اصلی)',
          maxHeight: '220px'
        });
        overlay.querySelector('#mv-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#mv-save').addEventListener('click', () => {
          const res = CategoryService.moveCategory(user, topic.id, destPicker.getValue());
          if (!res.ok) {
            const errEl = overlay.querySelector('#move-err');
            errEl.textContent = res.error;
            errEl.classList.remove('hidden');
            return;
          }
          Modal.close();
          Toast.success(`موضوع «${topic.name}» با موفقیت منتقل شد.`);
          renderAll();
        });
      }
    });
  }

  function openMergeModal(preselectSourceId = null) {
    let srcPicker = null;
    let dstPicker = null;
    Modal.open({
      title: 'ادغام موضوعات تکراری یا همپوشان',
      bodyHtml: `
        <div class="pv-alert pv-alert-info text-xs mb-3">
          تمامی مقالات، زیرموضوع‌ها و علایق پژوهشی متصل به «موضوع مبدأ» به‌صورت خودکار به «موضوع مقصد» منتقل شده و سپس موضوع مبدأ حذف می‌شود.
        </div>
        <div class="pv-form-group">
          <label class="pv-label">۱. موضوع مبدأ (حذف و ادغام خواهد شد) <span class="req">*</span></label>
          <div id="merge-src-picker"></div>
        </div>
        <div class="pv-form-group mb-0">
          <label class="pv-label">۲. موضوع مقصد (باقی می‌ماند) <span class="req">*</span></label>
          <div id="merge-dst-picker"></div>
        </div>
        <div id="merge-err" class="pv-alert pv-alert-danger mt-2 hidden"></div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="mg-cancel">انصراف</button>
        <button type="button" class="pv-btn pv-btn-danger" id="mg-confirm">تأیید و ادغام</button>
      `,
      onMount(overlay) {
        srcPicker = TopicPicker.mount(overlay.querySelector('#merge-src-picker'), {
          mode: 'single',
          selected: preselectSourceId,
          activeOnly: false,
          compact: true,
          emptyLabel: 'انتخاب موضوع مبدأ...',
          maxHeight: '170px'
        });
        dstPicker = TopicPicker.mount(overlay.querySelector('#merge-dst-picker'), {
          mode: 'single',
          selected: null,
          activeOnly: false,
          compact: true,
          emptyLabel: 'انتخاب موضوع مقصد...',
          maxHeight: '170px'
        });
        overlay.querySelector('#mg-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#mg-confirm').addEventListener('click', () => {
          const res = CategoryService.mergeCategories(user, srcPicker.getValue(), dstPicker.getValue());
          if (!res.ok) {
            const errEl = overlay.querySelector('#merge-err');
            errEl.textContent = res.error;
            errEl.classList.remove('hidden');
            return;
          }
          Modal.close();
          Toast.success(`ادغام با موفقیت انجام شد (${res.movedPapers} مقاله و ${res.movedChildren} زیرموضوع منتقل گردید).`);
          renderAll();
        });
      }
    });
  }

  function renderKpis(stats) {
    const kpiGrid = document.getElementById('cat-kpi-grid');
    if (!kpiGrid) return;
    const pendingCount = CategoryService.getSuggestions({ status: 'PENDING' }).length;
    const badge = document.getElementById('pending-sug-badge');
    if (badge) badge.textContent = String(pendingCount);

    kpiGrid.innerHTML = `
      <div class="pv-stat-card">
        <div class="pv-stat-icon">${pvIcon('squares-four', 22)}</div>
        <div><div class="pv-stat-value">${stats.rootTopics}</div><div class="pv-stat-label">حوزه‌های اصلی CS/CE/IT</div></div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon">${pvIcon('tag', 22)}</div>
        <div><div class="pv-stat-value">${stats.subtopics}</div><div class="pv-stat-label">زیرموضوع‌های تخصصی</div></div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon">${pvIcon('books', 22)}</div>
        <div><div class="pv-stat-value">${stats.totalTopics}</div><div class="pv-stat-label">کل گره‌های دسته‌بندی</div></div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon">${pvIcon('sparkle', 22)}</div>
        <div><div class="pv-stat-value">${pendingCount}</div><div class="pv-stat-label">پیشنهاد در انتظار بررسی</div></div>
      </div>
    `;
  }

  function renderActions(cat) {
    return `
      <div class="d-flex align-center gap-1 flex-wrap">
        ${canCreate ? `<button type="button" class="pv-btn pv-btn-ghost pv-btn-sm" data-add-sub="${cat.id}" title="افزودن زیرموضوع">${pvIcon('plus', 14)}</button>` : ''}
        ${canEdit ? `<button type="button" class="pv-btn pv-btn-secondary pv-btn-sm" data-edit-cat="${cat.id}" title="ویرایش">${pvIcon('pencil', 14)}</button>` : ''}
        ${canEdit ? `<button type="button" class="pv-btn pv-btn-ghost pv-btn-sm" data-move-cat="${cat.id}" title="انتقال به والد دیگر">انتقال</button>` : ''}
        ${canEdit ? `<button type="button" class="pv-btn pv-btn-ghost pv-btn-sm" data-merge-cat="${cat.id}" title="ادغام با موضوع دیگر">ادغام</button>` : ''}
        ${canEdit ? `<button type="button" class="pv-btn pv-btn-secondary pv-btn-sm" data-toggle-cat="${cat.id}">${cat.is_active ? 'غیرفعال' : 'بازیابی'}</button>` : ''}
        ${canDelete ? `<button type="button" class="pv-btn pv-btn-ghost pv-btn-sm text-danger" data-del-cat="${cat.id}" title="حذف با بررسی وابستگی">${pvIcon('trash', 14)}</button>` : ''}
      </div>
    `;
  }

  function renderTreeNodes(nodes, depth = 0) {
    return nodes
      .map((node) => {
        const hasChildren = node.children && node.children.length > 0;
        const isOpen = expandedTreeIds.has(Number(node.id));
        const totalPapers = CategoryService.getPaperCount(node.id, { includeDescendants: true });
        return `
          <div style="margin-right:${depth * 20}px;margin-bottom:0.45rem;">
            <div class="d-flex justify-between align-center flex-wrap gap-2 p-2 px-3" style="background:var(--pv-surface-2);border:1px solid var(--pv-border);border-radius:var(--pv-radius-md);${depth > 0 ? 'border-right:3px solid var(--pv-primary);' : ''}">
              <div class="d-flex align-center gap-2" style="min-width:0;">
                ${
                  hasChildren
                    ? `<button type="button" class="pv-btn pv-btn-ghost pv-btn-sm" data-tree-expand="${node.id}" style="width:26px;height:26px;padding:0;">${isOpen ? '▾' : '▸'}</button>`
                    : `<span style="width:26px;display:inline-block;"></span>`
                }
                <span style="color:var(--pv-primary);display:inline-flex;">${pvIcon(node.icon || 'tag', 17)}</span>
                <div>
                  <div class="d-flex align-center gap-2 flex-wrap">
                    <strong class="text-sm">${escapeHtml(node.name)}</strong>
                    ${node.name_en ? `<span class="text-xs text-muted" dir="ltr">${escapeHtml(node.name_en)}</span>` : ''}
                    <span class="pv-badge ${node.is_active ? 'pv-badge-success' : 'pv-badge-neutral'}">${node.is_active ? 'فعال' : 'غیرفعال'}</span>
                    ${hasChildren ? `<span class="pv-badge pv-badge-neutral">${node.children.length} زیرموضوع</span>` : ''}
                    <span class="pv-badge pv-badge-primary">${totalPapers} مقاله</span>
                  </div>
                </div>
              </div>
              ${renderActions(node)}
            </div>
            ${hasChildren && isOpen ? `<div class="mt-2">${renderTreeNodes(node.children, depth + 1)}</div>` : ''}
          </div>
        `;
      })
      .join('');
  }

  function bindRowActions(container) {
    container.querySelectorAll('[data-tree-expand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.treeExpand);
        if (expandedTreeIds.has(id)) expandedTreeIds.delete(id);
        else expandedTreeIds.add(id);
        renderTaxonomyTab();
      });
    });
    container.querySelectorAll('[data-add-sub]').forEach((btn) => {
      btn.addEventListener('click', () => openTopicModal({ mode: 'create', defaultParentId: Number(btn.dataset.addSub) }));
    });
    container.querySelectorAll('[data-edit-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = CategoryService.getById(Number(btn.dataset.editCat));
        if (cat) openTopicModal({ mode: 'edit', topic: cat });
      });
    });
    container.querySelectorAll('[data-move-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = CategoryService.getById(Number(btn.dataset.moveCat));
        if (cat) openMoveModal(cat);
      });
    });
    container.querySelectorAll('[data-merge-cat]').forEach((btn) => {
      btn.addEventListener('click', () => openMergeModal(Number(btn.dataset.mergeCat)));
    });
    container.querySelectorAll('[data-toggle-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = CategoryService.toggleStatus(user, Number(btn.dataset.toggleCat));
        if (!res.ok) return Toast.error(res.error);
        Toast.success(res.is_active ? 'موضوع بازیابی و فعال شد.' : 'موضوع غیرفعال شد (برای مقالات قدیمی محفوظ می‌ماند).');
        renderAll();
      });
    });
    container.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.delCat);
        const cat = CategoryService.getById(id);
        if (!cat) return;
        const ok = await Modal.confirm({
          title: 'حذف موضوع علمی',
          message: `آیا از حذف موضوع «${cat.name}» اطمینان دارید؟ در صورت وجود مقاله یا زیرموضوع وابسته، حذف مسدود می‌شود (می‌توانید آن را غیرفعال یا ادغام کنید).`,
          confirmText: 'تأیید حذف',
          danger: true
        });
        if (!ok) return;
        const res = CategoryService.deleteCategory(user, id);
        if (!res.ok) return Toast.error(res.error);
        Toast.success(`موضوع «${cat.name}» حذف شد.`);
        renderAll();
      });
    });
  }

  function renderTaxonomyTab() {
    const q = searchInput ? searchInput.value.trim() : '';
    const filter = filterSelect ? filterSelect.value : 'all';
    const sortBy = sortSelect ? sortSelect.value : 'default';

    let list = CategoryService.getAll({ search: q });
    if (filter === 'roots') list = list.filter((c) => !c.parent_id);
    else if (filter === 'subtopics') list = list.filter((c) => Boolean(c.parent_id));
    else if (filter === 'active') list = list.filter((c) => c.is_active);
    else if (filter === 'inactive') list = list.filter((c) => !c.is_active);
    else if (filter === 'unused') list = list.filter((c) => CategoryService.getPaperCount(c.id, { includeDescendants: true }) === 0);

    if (sortBy === 'papers_desc') {
      list.sort((a, b) => CategoryService.getPaperCount(b.id, { includeDescendants: true }) - CategoryService.getPaperCount(a.id, { includeDescendants: true }));
    } else if (sortBy === 'children_desc') {
      const allCats = CategoryService.getAll();
      const chCount = (id) => allCats.filter((x) => Number(x.parent_id) === Number(id)).length;
      list.sort((a, b) => chCount(b.id) - chCount(a.id));
    } else if (sortBy === 'name_asc') {
      list.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    } else if (sortBy === 'newest') {
      list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    const countBadge = document.getElementById('cat-result-count');
    if (countBadge) countBadge.textContent = `${list.length} موضوع`;

    const bodyEl = document.getElementById('cat-list-body');
    const titleEl = document.getElementById('cat-list-title');
    if (!bodyEl) return;

    if (list.length === 0) {
      bodyEl.innerHTML = renderEmptyState({
        icon: 'tag',
        title: 'موضوعی با این فیلتر یافت نشد',
        description: 'عبارت جست‌وجو یا فیلتر را تغییر دهید یا موضوع جدیدی تعریف کنید.'
      });
      return;
    }

    const useTree = viewMode === 'tree' && !q && filter === 'all' && sortBy === 'default';
    if (titleEl) {
      titleEl.textContent = useTree
        ? 'درخت سلسله‌مراتبی ۲۳ حوزه اصلی (برای مشاهده زیرموضوع‌ها روی ▸ کلیک کنید)'
        : 'فهرست حوزه‌های علمی و زیرموضوع‌ها';
    }

    if (useTree) {
      const tree = CategoryService.getTree({ activeOnly: false });
      bodyEl.innerHTML = renderTreeNodes(tree, 0);
      bindRowActions(bodyEl);
    } else {
      const total = list.length;
      const totalPages = Math.max(1, Math.ceil(total / TABLE_PAGE_SIZE));
      if (tablePage > totalPages) tablePage = 1;
      const pageItems = list.slice((tablePage - 1) * TABLE_PAGE_SIZE, tablePage * TABLE_PAGE_SIZE);
      const allCats = CategoryService.getAll();

      bodyEl.innerHTML = `
        <div class="pv-table-wrap">
          <table class="pv-table">
            <thead>
              <tr>
                <th>موضوع علمی</th>
                <th>مسیر سلسله‌مراتبی</th>
                <th>زیرموضوع</th>
                <th>مقالات</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              ${pageItems
                .map((c) => {
                  const path = CategoryService.getPath(c.id).map((p) => p.name).join(' ← ');
                  const subsCount = allCats.filter((x) => Number(x.parent_id) === Number(c.id)).length;
                  const totalCount = CategoryService.getPaperCount(c.id, { includeDescendants: true });
                  return `
                    <tr>
                      <td>
                        <div class="d-flex align-center gap-2">
                          <span style="color:var(--pv-primary);">${pvIcon(c.icon || 'tag', 16)}</span>
                          <div>
                            <div class="fw-bold text-sm">${escapeHtml(c.name)}</div>
                            ${c.name_en ? `<div class="text-xs text-muted" dir="ltr" style="text-align:right;">${escapeHtml(c.name_en)}</div>` : ''}
                          </div>
                        </div>
                      </td>
                      <td class="text-xs text-muted">${escapeHtml(path)}</td>
                      <td><span class="pv-badge pv-badge-neutral">${subsCount}</span></td>
                      <td><span class="pv-badge pv-badge-primary">${totalCount}</span></td>
                      <td><span class="pv-badge ${c.is_active ? 'pv-badge-success' : 'pv-badge-neutral'}">${c.is_active ? 'فعال' : 'غیرفعال'}</span></td>
                      <td>${renderActions(c)}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
        <div id="cat-table-pagination" class="mt-3"></div>
      `;
      const pagMount = bodyEl.querySelector('#cat-table-pagination');
      if (pagMount && total > TABLE_PAGE_SIZE) {
        pagMount.appendChild(
          renderPagination({
            currentPage: tablePage,
            totalItems: total,
            pageSize: TABLE_PAGE_SIZE,
            onPageChange: (p) => {
              tablePage = p;
              renderTaxonomyTab();
            }
          })
        );
      }
      bindRowActions(bodyEl);
    }
  }

  function renderSuggestionsTab() {
    const bodyEl = document.getElementById('cat-suggestions-body');
    if (!bodyEl) return;
    const statusVal = sugStatusFilter ? sugStatusFilter.value : '';
    const list = CategoryService.getSuggestions({ status: statusVal });

    if (list.length === 0) {
      bodyEl.innerHTML = renderEmptyState({
        icon: 'sparkle',
        title: 'پیشنهادی با این وضعیت وجود ندارد',
        description: 'پیشنهادهای ارسال‌شده از سوی پژوهشگران در فرم ثبت مقاله در این بخش نمایش داده می‌شوند.'
      });
      return;
    }

    const statusMeta = {
      PENDING: { label: 'در انتظار بررسی', cls: 'pv-badge-warning' },
      APPROVED: { label: 'تأییدشده', cls: 'pv-badge-success' },
      REJECTED: { label: 'ردشده', cls: 'pv-badge-danger' }
    };

    bodyEl.innerHTML = list
      .map((s) => {
        const submitter = DataRepository.getById('users', s.submitted_by);
        const parent = s.suggested_parent_id ? CategoryService.getById(s.suggested_parent_id) : null;
        const sm = statusMeta[s.status] || statusMeta.PENDING;
        return `
          <div class="p-3 mb-3" style="background:var(--pv-surface-2);border:1px solid var(--pv-border);border-radius:var(--pv-radius-md);">
            <div class="d-flex justify-between align-start flex-wrap gap-2">
              <div>
                <div class="d-flex align-center gap-2 flex-wrap">
                  <strong class="text-sm">${escapeHtml(s.name)}</strong>
                  ${s.name_en ? `<span class="text-xs text-muted" dir="ltr">${escapeHtml(s.name_en)}</span>` : ''}
                  <span class="pv-badge ${sm.cls}">${sm.label}</span>
                </div>
                <div class="text-xs text-muted mt-1">
                  پیشنهاددهنده: <strong>${escapeHtml(submitter?.full_name || 'پژوهشگر')}</strong> ·
                  والد پیشنهادی: <strong>${escapeHtml(parent ? parent.name : 'حوزه اصلی')}</strong> ·
                  ${escapeHtml(formatPersianDate(s.created_at))}
                </div>
                ${s.description ? `<div class="text-xs mt-2"><strong>توضیحات:</strong> ${escapeHtml(s.description)}</div>` : ''}
                <div class="text-xs mt-1"><strong>دلیل پیشنهاد:</strong> ${escapeHtml(s.reason)}</div>
                ${s.review_note ? `<div class="text-xs text-muted mt-1"><strong>یادداشت مدیر:</strong> ${escapeHtml(s.review_note)}</div>` : ''}
              </div>
              ${
                s.status === 'PENDING' && canCreate
                  ? `<div class="d-flex gap-2">
                      <button type="button" class="pv-btn pv-btn-primary pv-btn-sm" data-approve-sug="${s.id}">تأیید و افزودن به سامانه</button>
                      <button type="button" class="pv-btn pv-btn-outline pv-btn-sm text-danger" data-reject-sug="${s.id}">رد پیشنهاد</button>
                    </div>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    bodyEl.querySelectorAll('[data-approve-sug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = CategoryService.approveSuggestion(user, Number(btn.dataset.approveSug));
        if (!res.ok) return Toast.error(res.error);
        Toast.success(`پیشنهاد تأیید شد و موضوع «${res.category.name}» در کل سامانه فعال گردید.`);
        renderAll();
      });
    });

    bodyEl.querySelectorAll('[data-reject-sug]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.rejectSug);
        const ok = await Modal.confirm({
          title: 'رد پیشنهاد موضوع',
          message: 'آیا مطمئن هستید که می‌خواهید این پیشنهاد را رد کنید؟',
          confirmText: 'رد پیشنهاد',
          danger: true
        });
        if (!ok) return;
        const res = CategoryService.rejectSuggestion(user, id);
        if (!res.ok) return Toast.error(res.error);
        Toast.info('پیشنهاد رد شد و در تاریخچه ثبت گردید.');
        renderAll();
      });
    });
  }

  function renderHistoryTab() {
    const bodyEl = document.getElementById('cat-history-body');
    if (!bodyEl) return;
    const hist = CategoryService.getHistory();
    if (hist.length === 0) {
      bodyEl.innerHTML = renderEmptyState({ icon: 'clock', title: 'تاریخچه‌ای ثبت نشده است' });
      return;
    }
    bodyEl.innerHTML = `
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead>
            <tr>
              <th>عملیات</th>
              <th>موضوع</th>
              <th>جزئیات</th>
              <th>انجام‌دهنده</th>
              <th>زمان</th>
            </tr>
          </thead>
          <tbody>
            ${hist
              .slice(0, 60)
              .map((h) => {
                const actor = DataRepository.getById('users', h.actor_id);
                return `
                  <tr>
                    <td><span class="pv-badge pv-badge-neutral">${escapeHtml(h.action)}</span></td>
                    <td class="fw-bold text-sm">${escapeHtml(h.topic_name)}</td>
                    <td class="text-xs text-muted">${escapeHtml(h.details)}</td>
                    <td class="text-xs">${escapeHtml(actor?.full_name || 'مدیر')}</td>
                    <td class="text-xs text-muted">${escapeHtml(formatPersianDateTime(h.created_at))}</td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderAll() {
    const stats = CategoryService.getStats();
    renderKpis(stats);
    renderTaxonomyTab();
    renderSuggestionsTab();
    renderHistoryTab();
  }

  // Tab switching
  document.querySelectorAll('[data-cat-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.catTab;
      document.querySelectorAll('[data-cat-tab]').forEach((b) => b.classList.toggle('active', b === btn));
      document.getElementById('tab-panel-tree').classList.toggle('hidden', activeTab !== 'tree');
      const sugPanel = document.getElementById('tab-panel-suggestions'); if (sugPanel) sugPanel.classList.toggle('hidden', activeTab !== 'suggestions');
      document.getElementById('tab-panel-history').classList.toggle('hidden', activeTab !== 'history');
    });
  });

  if (newBtn) newBtn.addEventListener('click', () => openTopicModal({ mode: 'create' }));
  if (mergeBtn) mergeBtn.addEventListener('click', () => openMergeModal());
  if (searchInput) searchInput.addEventListener('input', () => { tablePage = 1; renderTaxonomyTab(); });
  if (filterSelect) filterSelect.addEventListener('change', () => { tablePage = 1; renderTaxonomyTab(); });
  if (sortSelect) sortSelect.addEventListener('change', () => { tablePage = 1; renderTaxonomyTab(); });
  if (sugStatusFilter) sugStatusFilter.addEventListener('change', renderSuggestionsTab);

  if (btnTree) {
    btnTree.addEventListener('click', () => {
      viewMode = 'tree';
      btnTree.className = 'pv-btn pv-btn-primary pv-btn-sm';
      if (btnTable) btnTable.className = 'pv-btn pv-btn-secondary pv-btn-sm';
      renderTaxonomyTab();
    });
  }
  if (btnTable) {
    btnTable.addEventListener('click', () => {
      viewMode = 'table';
      btnTable.className = 'pv-btn pv-btn-primary pv-btn-sm';
      if (btnTree) btnTree.className = 'pv-btn pv-btn-secondary pv-btn-sm';
      renderTaxonomyTab();
    });
  }

  renderAll();
})();
