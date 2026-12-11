/**
 * Controller for PG-10: Admin Overview & Categories Management (FR-04, BR-12)
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { CategoryService } from '../services/paperService.js';
import { renderAppShell, renderEmptyState, Modal, Toast } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { escapeHtml } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const admin = AccessControl.requireAuth(ROLES.ADMIN);
  if (!admin) return;

  renderAppShell({
    user: admin,
    activeNav: 'admin-dashboard',
    breadcrumbs: [{ label: 'پنل مدیریت' }, { label: 'داشبورد و دسته‌بندی‌ها' }]
  });

  const searchInput = document.getElementById('cat-search');
  const statusFilter = document.getElementById('cat-status-filter');

  function openCategoryModal(editing = null) {
    Modal.open({
      title: editing ? 'ویرایش دسته‌بندی علمی' : 'ایجاد دسته‌بندی علمی جدید',
      bodyHtml: `
        <div class="pv-form-group">
          <label for="cat-name" class="pv-label">نام دسته‌بندی <span class="req">*</span></label>
          <input type="text" id="cat-name" class="pv-input" value="${escapeHtml(editing?.name || '')}" placeholder="مثلاً: امنیت شبکه‌های وب">
        </div>
        <div class="pv-form-group mb-0">
          <label for="cat-desc" class="pv-label">توضیحات</label>
          <textarea id="cat-desc" class="pv-textarea" style="min-height:85px;">${escapeHtml(editing?.description || '')}</textarea>
        </div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="cat-cancel">انصراف</button>
        <button type="button" class="pv-btn pv-btn-primary" id="cat-save">${editing ? 'ذخیره تغییرات' : 'ایجاد دسته‌بندی'}</button>
      `,
      onMount(overlay) {
        overlay.querySelector('#cat-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#cat-save').addEventListener('click', () => {
          const payload = {
            name: overlay.querySelector('#cat-name').value,
            description: overlay.querySelector('#cat-desc').value
          };
          const res = editing
            ? CategoryService.updateCategory(admin, editing.id, payload)
            : CategoryService.createCategory(admin, payload);

          if (!res.ok) {
            Toast.error(res.error);
            return;
          }
          Toast.success(editing ? 'دسته‌بندی با موفقیت ویرایش شد.' : 'دسته‌بندی جدید ایجاد شد.');
          Modal.close();
          render();
        });
      }
    });
  }

  function render() {
    const users = DataRepository.getAll('users');
    const papers = DataRepository.getAll('papers');
    const allCats = DataRepository.getAll('categories');
    const activeShares = DataRepository.getAll('shares').filter((s) => !s.is_revoked).length;

    document.getElementById('admin-kpis').innerHTML = `
      <div class="pv-stat-card"><div><div class="pv-stat-label">کل کاربران سامانه</div><div class="pv-stat-value">${users.length}</div></div><div class="pv-stat-icon" style="background:var(--pv-primary-soft);color:var(--pv-primary);">${pvIcon('users', 22)}</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">کل مقالات ثبت‌شده</div><div class="pv-stat-value">${papers.length}</div></div><div class="pv-stat-icon" style="background:var(--pv-gold-soft);color:var(--pv-gold);">${pvIcon('books', 22)}</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">دسته‌بندی‌های فعال</div><div class="pv-stat-value" style="color:var(--pv-status-completed);">${allCats.filter((c) => c.is_active).length} / ${allCats.length}</div></div><div class="pv-stat-icon" style="background:var(--pv-status-completed-bg);color:var(--pv-status-completed);">${pvIcon('tag', 22)}</div></div>
      <div class="pv-stat-card"><div><div class="pv-stat-label">اشتراک‌های فعال</div><div class="pv-stat-value" style="color:var(--pv-status-queued);">${activeShares}</div></div><div class="pv-stat-icon" style="background:var(--pv-status-queued-bg);color:var(--pv-status-queued);">${pvIcon('share-network', 22)}</div></div>
    `;

    let cats = CategoryService.getAll({ search: searchInput.value });
    if (statusFilter.value === 'active') cats = cats.filter((c) => c.is_active);
    if (statusFilter.value === 'inactive') cats = cats.filter((c) => !c.is_active);

    const wrap = document.getElementById('categories-table-wrap');
    if (cats.length === 0) {
      wrap.innerHTML = renderEmptyState({ icon: 'tag', title: 'دسته‌بندی‌ای با این فیلتر یافت نشد' });
      return;
    }

    wrap.innerHTML = `
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead>
            <tr>
              <th>نام دسته‌بندی</th>
              <th>شناسه مسیر (Slug)</th>
              <th>تعداد مقالات</th>
              <th>وضعیت</th>
              <th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            ${cats
              .map((c) => {
                const count = papers.filter((p) => p.category_id === c.id).length;
                return `
                  <tr>
                    <td>
                      <div class="fw-bold">${escapeHtml(c.name)}</div>
                      <div class="text-xs text-muted">${escapeHtml(c.description || '—')}</div>
                    </td>
                    <td class="ltr-text mono-text text-xs">${escapeHtml(c.slug)}</td>
                    <td><strong>${count}</strong> مقاله</td>
                    <td>
                      ${
                        c.is_active
                          ? '<span class="pv-badge pv-badge-completed">فعال</span>'
                          : '<span class="pv-badge pv-badge-neutral">غیرفعال</span>'
                      }
                    </td>
                    <td>
                      <div class="d-flex gap-1">
                        <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-edit-cat" data-id="${c.id}">ویرایش</button>
                        <button type="button" class="pv-btn ${c.is_active ? 'pv-btn-danger-outline' : 'pv-btn-primary'} pv-btn-sm btn-toggle-cat" data-id="${c.id}">
                          ${c.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                        </button>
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

    wrap.querySelectorAll('.btn-edit-cat').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = allCats.find((x) => x.id === Number(btn.dataset.id));
        if (cat) openCategoryModal(cat);
      });
    });

    wrap.querySelectorAll('.btn-toggle-cat').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = CategoryService.toggleStatus(admin, Number(btn.dataset.id));
        if (res.ok) {
          Toast.success(res.is_active ? 'دسته‌بندی فعال شد.' : 'دسته‌بندی غیرفعال شد (در فرم ثبت مقاله جدید نمایش داده نمی‌شود).');
          render();
        } else {
          Toast.error(res.error);
        }
      });
    });
  }

  document.getElementById('btn-new-cat').addEventListener('click', () => openCategoryModal(null));
  
    // Topic Analytics Summary (Top Used & Unused Topics + direct link to PG-10b)
    let topicBox = document.getElementById('admin-topic-analytics');
    if (!topicBox) {
      const mainEl = document.querySelector('main');
      if (mainEl) {
        topicBox = document.createElement('section');
        topicBox.id = 'admin-topic-analytics';
        topicBox.className = 'pv-card mb-4';
        mainEl.appendChild(topicBox);
      }
    }
    if (topicBox) {
      const tStats = CategoryService.getStats();
      topicBox.innerHTML = `
        <div class="pv-card-header flex-wrap gap-2">
          <div>
            <h2 class="pv-card-title">آمار موضوعات علمی و دسته‌بندی‌ها</h2>
            <div class="text-xs text-muted">${tStats.totalTopics} موضوع (${tStats.rootTopics} حوزه اصلی و ${tStats.subtopics} زیرموضوع) — ${tStats.unusedTopics.length} موضوع بدون مقاله</div>
          </div>
          <a href="./categories.html" class="pv-btn pv-btn-primary pv-btn-sm">مدیریت جامع موضوعات و زیرموضوع‌ها</a>
        </div>
        <div class="pv-card-body">
          <div class="row g-3">
            <div class="col-md-6">
              <div class="text-xs fw-bold text-muted mb-2">موضوعات پرکاربرد (بر اساس تعداد مقاله):</div>
              <div class="d-flex flex-wrap gap-1">
                ${tStats.topUsed.slice(0, 6).map((t) => `<span class="pv-badge pv-badge-primary">${escapeHtml(t.name)} (${t.totalPaperCount})</span>`).join('') || '<span class="text-xs text-muted">داده‌ای ثبت نشده</span>'}
              </div>
            </div>
            <div class="col-md-6">
              <div class="text-xs fw-bold text-muted mb-2">نمونه موضوعات بدون مقاله (آماده گسترش):</div>
              <div class="d-flex flex-wrap gap-1">
                ${tStats.unusedTopics.slice(0, 6).map((t) => `<span class="pv-badge pv-badge-neutral">${escapeHtml(t.name)}</span>`).join('') || '<span class="text-xs text-muted">همه موضوعات دارای مقاله هستند</span>'}
              </div>
            </div>
          </div>
        </div>
      `;
    }

  searchInput.addEventListener('input', render);
  statusFilter.addEventListener('change', render);
  render();
})();
