/**
 * PG-15: Admin Scientific Topics & Categories Management Controller
 * Hierarchical multi-level taxonomy CRUD, icon selector, paper-count tracking,
 * dependency-guarded deletion, search/filter, and instant propagation across the app.
 */

import { ROLES, resolvePath } from '../config/constants.js';
import { StorageService } from '../core/storage.js';
import { AccessControl, PermissionService } from '../core/permissions.js';
import { CategoryService, TOPIC_ICON_OPTIONS } from '../services/paperService.js';
import { renderAppShell, Toast, Modal, renderEmptyState } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { escapeHtml, formatPersianDate } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth(ROLES.ADMIN, 'categories.view');
  if (!user) return;

  renderAppShell({
    user,
    activeNav: 'admin-categories',
    breadcrumbs: [
      { label: 'پنل مدیریت', href: resolvePath('pages/admin/dashboard.html') },
      { label: 'مدیریت موضوعات و دسته‌بندی‌ها' }
    ]
  });

  const canCreate = PermissionService.hasRbacPermission(user, 'categories.create') || PermissionService.isAdmin(user);
  const canEdit = PermissionService.hasRbacPermission(user, 'categories.edit') || PermissionService.isAdmin(user);
  const canDelete = PermissionService.hasRbacPermission(user, 'categories.delete') || PermissionService.isAdmin(user);

  const newBtn = document.getElementById('btn-new-topic');
  if (newBtn) {
    newBtn.innerHTML = `${pvIcon('plus', 16)} <span>ایجاد موضوع جدید</span>`;
    if (!canCreate) newBtn.classList.add('hidden');
  }

  let viewMode = 'tree'; // 'tree' | 'table'
  const searchInput = document.getElementById('cat-search-input');
  const filterSelect = document.getElementById('cat-filter-select');
  const btnTree = document.getElementById('btn-view-tree');
  const btnTable = document.getElementById('btn-view-table');

  function openTopicModal({ mode = 'create', topic = null, defaultParentId = null } = {}) {
    const isEdit = mode === 'edit' && topic;
    const allOpts = CategoryService.getFlattenedOptions({ activeOnly: false }).filter(
      (opt) => !isEdit || !CategoryService.getDescendantIds(topic.id).includes(Number(opt.id))
    );
    const selectedParent = isEdit ? topic.parent_id : defaultParentId;
    const selectedIcon = (isEdit ? topic.icon : null) || (selectedParent ? 'tag' : 'sparkle');

    Modal.open({
      title: isEdit ? `ویرایش موضوع «${topic.name}»` : defaultParentId ? 'ایجاد زیرموضوع جدید' : 'ایجاد موضوع علمی جدید',
      bodyHtml: `
        <form id="topic-modal-form" novalidate>
          <div class="row g-3">
            <div class="col-md-6">
              <label class="pv-label" for="tm-name">نام فارسی موضوع <span class="req">*</span></label>
              <input type="text" id="tm-name" class="pv-input" value="${escapeHtml(isEdit ? topic.name : '')}" placeholder="مثال: یادگیری تقویتی عمیق" required>
            </div>
            <div class="col-md-6">
              <label class="pv-label" for="tm-name-en">نام انگلیسی موضوع</label>
              <input type="text" id="tm-name-en" class="pv-input" dir="ltr" value="${escapeHtml(isEdit ? topic.name_en || '' : '')}" placeholder="Deep Reinforcement Learning">
            </div>
            <div class="col-12">
              <label class="pv-label" for="tm-parent">موضوع والد (برای ساختار سلسله‌مراتبی — اختیاری)</label>
              <select id="tm-parent" class="pv-select">
                <option value="">بدون والد (حوزه علمی اصلی)</option>
                ${allOpts
                  .map(
                    (o) =>
                      `<option value="${o.id}" ${Number(selectedParent) === Number(o.id) ? 'selected' : ''}>${escapeHtml(o.indentedLabel)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="col-12">
              <label class="pv-label" for="tm-desc">توضیحات حوزه علمی</label>
              <textarea id="tm-desc" class="pv-textarea" rows="3" placeholder="شرح کوتاه محدوده پژوهشی و زیرشاخه‌های این موضوع...">${escapeHtml(isEdit ? topic.description || '' : '')}</textarea>
            </div>
            <div class="col-12">
              <label class="pv-label">انتخاب آیکون / نماد موضوع</label>
              <div class="d-flex flex-wrap gap-2" id="tm-icon-picker">
                ${TOPIC_ICON_OPTIONS.map(
                  (ic) => `
                  <button type="button" class="pv-btn pv-btn-sm ${ic.key === selectedIcon ? 'pv-btn-primary' : 'pv-btn-secondary'}" data-pick-icon="${ic.key}" title="${escapeHtml(ic.label)}">
                    ${pvIcon(ic.key, 16)}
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
            parent_id: overlay.querySelector('#tm-parent').value || null,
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
          Toast.success(isEdit ? `موضوع «${res.category.name}» با موفقیت به‌روزرسانی شد.` : `موضوع «${res.category.name}» ایجاد شد و در تمام بخش‌های سامانه در دسترس است.`);
          render();
        });
      }
    });
  }

  function renderKpis(stats) {
    const kpiGrid = document.getElementById('cat-kpi-grid');
    if (!kpiGrid) return;
    kpiGrid.innerHTML = `
      <div class="pv-stat-card">
        <div class="pv-stat-icon">${pvIcon('tag', 22)}</div>
        <div><div class="pv-stat-value">${stats.totalTopics}</div><div class="pv-stat-label">کل موضوعات علمی</div></div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon">${pvIcon('squares-four', 22)}</div>
        <div><div class="pv-stat-value">${stats.rootTopics}</div><div class="pv-stat-label">حوزه‌های علمی اصلی</div></div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon">${pvIcon('list', 22)}</div>
        <div><div class="pv-stat-value">${stats.subtopics}</div><div class="pv-stat-label">زیرموضوع‌های تخصصی</div></div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon">${pvIcon('info', 22)}</div>
        <div><div class="pv-stat-value">${stats.unusedTopics.length}</div><div class="pv-stat-label">موضوعات بدون مقاله</div></div>
      </div>
    `;
  }

  function renderActions(cat) {
    return `
      <div class="d-flex align-center gap-1 flex-wrap">
        ${canCreate ? `<button type="button" class="pv-btn pv-btn-ghost pv-btn-sm" data-add-sub="${cat.id}" title="افزودن زیرموضوع">${pvIcon('plus', 14)} زیرموضوع</button>` : ''}
        ${canEdit ? `<button type="button" class="pv-btn pv-btn-secondary pv-btn-sm" data-edit-cat="${cat.id}">${pvIcon('pencil', 14)} ویرایش</button>` : ''}
        ${canEdit ? `<button type="button" class="pv-btn pv-btn-secondary pv-btn-sm" data-toggle-cat="${cat.id}">${cat.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}</button>` : ''}
        ${canDelete ? `<button type="button" class="pv-btn pv-btn-ghost pv-btn-sm text-danger" data-del-cat="${cat.id}" title="حذف با بررسی وابستگی">${pvIcon('trash', 14)}</button>` : ''}
      </div>
    `;
  }

  function renderTreeNodes(nodes, depth = 0) {
    return nodes
      .map((node) => {
        const directCount = CategoryService.getPaperCount(node.id, { includeDescendants: false });
        const totalCount = CategoryService.getPaperCount(node.id, { includeDescendants: true });
        return `
          <div style="margin-right:${depth * 22}px;margin-bottom:0.55rem;">
            <div class="d-flex justify-between align-center flex-wrap gap-2 p-2 px-3" style="background:var(--pv-surface-2);border:1px solid var(--pv-border);border-radius:var(--pv-radius-md);${depth > 0 ? 'border-right:3px solid var(--pv-primary);' : ''}">
              <div class="d-flex align-center gap-2" style="min-width:0;">
                <span style="color:var(--pv-primary);display:inline-flex;">${pvIcon(node.icon || 'tag', 18)}</span>
                <div>
                  <div class="d-flex align-center gap-2 flex-wrap">
                    <strong class="text-sm">${escapeHtml(node.name)}</strong>
                    ${node.name_en ? `<span class="text-xs text-muted" dir="ltr">${escapeHtml(node.name_en)}</span>` : ''}
                    <span class="pv-badge ${node.is_active ? 'pv-badge-success' : 'pv-badge-neutral'}">${node.is_active ? 'فعال' : 'غیرفعال'}</span>
                    <span class="pv-badge pv-badge-primary">${totalCount} مقاله${totalCount !== directCount ? ` (${directCount} مستقیم)` : ''}</span>
                  </div>
                  ${node.description ? `<div class="text-xs text-muted mt-1">${escapeHtml(node.description)}</div>` : ''}
                </div>
              </div>
              ${renderActions(node)}
            </div>
            ${node.children && node.children.length > 0 ? `<div class="mt-2">${renderTreeNodes(node.children, depth + 1)}</div>` : ''}
          </div>
        `;
      })
      .join('');
  }

  function render() {
    const stats = CategoryService.getStats();
    renderKpis(stats);

    const q = searchInput ? searchInput.value.trim() : '';
    const filter = filterSelect ? filterSelect.value : 'all';

    let list = CategoryService.getAll({ search: q });
    if (filter === 'roots') list = list.filter((c) => !c.parent_id);
    else if (filter === 'subtopics') list = list.filter((c) => Boolean(c.parent_id));
    else if (filter === 'active') list = list.filter((c) => c.is_active);
    else if (filter === 'inactive') list = list.filter((c) => !c.is_active);
    else if (filter === 'unused') list = list.filter((c) => CategoryService.getPaperCount(c.id, { includeDescendants: true }) === 0);

    const countBadge = document.getElementById('cat-result-count');
    if (countBadge) countBadge.textContent = `${list.length} موضوع`;

    const bodyEl = document.getElementById('cat-list-body');
    const titleEl = document.getElementById('cat-list-title');
    if (!bodyEl) return;

    if (list.length === 0) {
      bodyEl.innerHTML = renderEmptyState({
        icon: 'tag',
        title: 'موضوعی با این فیلتر یافت نشد',
        description: 'عبارت جست‌وجو یا فیلتر را تغییر دهید یا یک موضوع علمی جدید تعریف کنید.'
      });
      return;
    }

    const useTree = viewMode === 'tree' && !q && filter === 'all';
    if (titleEl) {
      titleEl.textContent = useTree ? 'درخت سلسله‌مراتبی موضوعات علمی سامانه' : 'فهرست موضوعات علمی (نمای جدولی)';
    }

    if (useTree) {
      const tree = CategoryService.getTree({ activeOnly: false });
      bodyEl.innerHTML = renderTreeNodes(tree, 0);
    } else {
      bodyEl.innerHTML = `
        <div class="pv-table-wrap">
          <table class="pv-table">
            <thead>
              <tr>
                <th>موضوع علمی</th>
                <th>مسیر سلسله‌مراتبی</th>
                <th>مقالات</th>
                <th>وضعیت</th>
                <th>آخرین ویرایش</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              ${list
                .map((c) => {
                  const path = CategoryService.getPath(c.id).map((p) => p.name).join(' ← ');
                  const totalCount = CategoryService.getPaperCount(c.id, { includeDescendants: true });
                  return `
                    <tr>
                      <td>
                        <div class="d-flex align-center gap-2">
                          <span style="color:var(--pv-primary);">${pvIcon(c.icon || 'tag', 17)}</span>
                          <div>
                            <div class="fw-bold text-sm">${escapeHtml(c.name)}</div>
                            ${c.name_en ? `<div class="text-xs text-muted" dir="ltr" style="text-align:right;">${escapeHtml(c.name_en)}</div>` : ''}
                          </div>
                        </div>
                      </td>
                      <td class="text-xs text-muted">${escapeHtml(path)}</td>
                      <td><span class="pv-badge pv-badge-primary">${totalCount}</span></td>
                      <td><span class="pv-badge ${c.is_active ? 'pv-badge-success' : 'pv-badge-neutral'}">${c.is_active ? 'فعال' : 'غیرفعال'}</span></td>
                      <td class="text-xs text-muted">${escapeHtml(formatPersianDate(c.updated_at || c.created_at))}</td>
                      <td>${renderActions(c)}</td>
                    </tr>
                  `;
                })
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    }

    // Bind row actions
    bodyEl.querySelectorAll('[data-add-sub]').forEach((btn) => {
      btn.addEventListener('click', () => openTopicModal({ mode: 'create', defaultParentId: Number(btn.dataset.addSub) }));
    });
    bodyEl.querySelectorAll('[data-edit-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = CategoryService.getById(Number(btn.dataset.editCat));
        if (cat) openTopicModal({ mode: 'edit', topic: cat });
      });
    });
    bodyEl.querySelectorAll('[data-toggle-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = CategoryService.toggleStatus(user, Number(btn.dataset.toggleCat));
        if (!res.ok) return Toast.error(res.error);
        Toast.success(res.is_active ? 'موضوع فعال شد.' : 'موضوع غیرفعال شد.');
        render();
      });
    });
    bodyEl.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = Number(btn.dataset.delCat);
        const cat = CategoryService.getById(id);
        if (!cat) return;
        const ok = await Modal.confirm({
          title: 'حذف موضوع علمی',
          message: `آیا از حذف موضوع «${cat.name}» اطمینان دارید؟ در صورت وجود مقاله یا زیرموضوع وابسته، سامانه از حذف آن جلوگیری خواهد کرد.`,
          confirmText: 'تأیید حذف',
          danger: true
        });
        if (!ok) return;
        const res = CategoryService.deleteCategory(user, id);
        if (!res.ok) return Toast.error(res.error);
        Toast.success(`موضوع «${cat.name}» با موفقیت حذف شد.`);
        render();
      });
    });
  }

  if (newBtn) newBtn.addEventListener('click', () => openTopicModal({ mode: 'create' }));
  if (searchInput) searchInput.addEventListener('input', render);
  if (filterSelect) filterSelect.addEventListener('change', render);
  if (btnTree) {
    btnTree.addEventListener('click', () => {
      viewMode = 'tree';
      btnTree.className = 'pv-btn pv-btn-primary pv-btn-sm';
      if (btnTable) btnTable.className = 'pv-btn pv-btn-secondary pv-btn-sm';
      render();
    });
  }
  if (btnTable) {
    btnTable.addEventListener('click', () => {
      viewMode = 'table';
      btnTable.className = 'pv-btn pv-btn-primary pv-btn-sm';
      if (btnTree) btnTree.className = 'pv-btn pv-btn-secondary pv-btn-sm';
      render();
    });
  }

  render();
})();
