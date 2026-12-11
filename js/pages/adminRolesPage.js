/**
 * Controller for PG-13: Admin Roles & Permissions Management (RBAC)
 * Supports role CRUD, categorized granular permission matrix with search & group select,
 * user role filtering & assignment with confirmation, effective permissions viewer, and Audit Log.
 */

import { StorageService, DataRepository } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { RbacService } from '../services/rbacService.js';
import { AvatarService } from '../components/avatars.js';
import { renderAppShell, renderEmptyState, Modal, Toast } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { escapeHtml, formatPersianDateTime, normalizeText } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const admin = AccessControl.requireAuth(ROLES.ADMIN);
  if (!admin) return;

  if (!RbacService.hasPermission(admin, 'roles.view')) {
    return AccessControl.denyWith403();
  }

  renderAppShell({
    user: admin,
    activeNav: 'admin-roles',
    breadcrumbs: [
      { label: 'پنل مدیریت', href: './dashboard.html' },
      { label: 'نقش‌ها و سطح دسترسی' }
    ]
  });

  let selectedRoleId = 1;
  const userSearchEl = document.getElementById('rbac-user-search');
  const userRoleFilterEl = document.getElementById('rbac-user-role-filter');
  const createBtn = document.getElementById('btn-create-role');

  if (createBtn && !RbacService.hasPermission(admin, 'roles.create')) {
    createBtn.disabled = true;
    createBtn.title = 'شما مجوز ایجاد نقش جدید ندارید';
  }

  function renderKpis() {
    const roles = RbacService.getAllRoles();
    const users = DataRepository.getAll('users');
    const activeUsers = users.filter((u) => u.is_active).length;
    const adminUsers = users.filter((u) => {
      const r = RbacService.getUserRole(u.id);
      return r && r.base_role === ROLES.ADMIN;
    }).length;

    document.getElementById('rbac-kpis').innerHTML = `
      <div class="pv-stat-card">
        <div class="pv-stat-icon primary">${pvIcon('shield-check', 24)}</div>
        <div>
          <div class="pv-stat-value">${roles.length}</div>
          <div class="pv-stat-label">کل نقش‌های تعریف‌شده</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon completed">${pvIcon('users', 24)}</div>
        <div>
          <div class="pv-stat-value">${users.length}</div>
          <div class="pv-stat-label">کل کاربران سامانه</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon gold">${pvIcon('user-circle', 24)}</div>
        <div>
          <div class="pv-stat-value">${adminUsers}</div>
          <div class="pv-stat-label">اعضای نقش‌های مدیریتی</div>
        </div>
      </div>
      <div class="pv-stat-card">
        <div class="pv-stat-icon queued">${pvIcon('check-circle', 24)}</div>
        <div>
          <div class="pv-stat-value">${activeUsers}</div>
          <div class="pv-stat-label">کاربران فعال سامانه</div>
        </div>
      </div>
    `;
  }

  function populateRoleFilter() {
    if (!userRoleFilterEl) return;
    const prev = userRoleFilterEl.value;
    const roles = RbacService.getAllRoles();
    userRoleFilterEl.innerHTML =
      '<option value="">همه نقش‌ها</option>' +
      roles.map((r) => `<option value="${r.id}">${escapeHtml(r.name)} (${r.memberCount})</option>`).join('');
    userRoleFilterEl.value = prev;
  }

  function openRoleFormModal(existingRole = null) {
    const isEdit = Boolean(existingRole);
    const domains = RbacService.getPermissionDomains();
    const currentSet = new Set(existingRole ? existingRole.permissions : ['papers.view', 'categories.view']);

    const renderMatrixHtml = (filterQuery = '') => {
      const q = normalizeText(filterQuery);
      return domains
        .map((dom) => {
          const filteredPerms = dom.permissions.filter(
            (p) => !q || normalizeText(`${dom.label} ${p.label} ${p.desc} ${p.key}`).includes(q)
          );
          if (filteredPerms.length === 0) return '';
          return `
            <div class="pv-perm-group" data-domain="${dom.key}">
              <div class="pv-perm-group-header">
                <strong class="text-sm">${escapeHtml(dom.label)}</strong>
                <div class="d-flex gap-1">
                  <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm btn-dom-all" data-dom="${dom.key}">انتخاب همه</button>
                  <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm btn-dom-none" data-dom="${dom.key}">لغو همه</button>
                </div>
              </div>
              <div class="pv-perm-grid">
                ${filteredPerms
                  .map(
                    (p) => `
                  <label class="pv-perm-item">
                    <input type="checkbox" class="rbac-perm-cb" data-dom="${dom.key}" value="${p.key}" ${currentSet.has(p.key) ? 'checked' : ''}>
                    <span>
                      <div class="fw-bold">${escapeHtml(p.label)}</div>
                      <div class="text-xs text-muted">${escapeHtml(p.desc)}</div>
                    </span>
                  </label>
                `
                  )
                  .join('')}
              </div>
            </div>
          `;
        })
        .join('');
    };

    Modal.open({
      title: isEdit ? `ویرایش نقش: ${existingRole.name}` : 'تعریف نقش جدید و ماتریس مجوزها',
      bodyHtml: `
        <div class="pv-form-group">
          <label for="rf-name" class="pv-label">نام نقش <span class="req">*</span></label>
          <input type="text" id="rf-name" class="pv-input" value="${escapeHtml(existingRole ? existingRole.name : '')}" placeholder="مثلاً: داور علمی یا ناظر محتوا">
        </div>
        <div class="pv-form-group">
          <label for="rf-desc" class="pv-label">توضیحات نقش</label>
          <textarea id="rf-desc" class="pv-textarea" style="min-height:66px;" placeholder="مسئولیت‌ها و محدوده دسترسی این نقش...">${escapeHtml(existingRole ? existingRole.description : '')}</textarea>
        </div>
        ${
          !isEdit
            ? `
          <div class="pv-form-group">
            <label for="rf-base" class="pv-label">گروه پایه سامانه (سازگار با فاز ۱)</label>
            <select id="rf-base" class="pv-select">
              <option value="USER">پژوهشگر / کاربر (USER)</option>
              <option value="ADMIN">مدیریتی (ADMIN)</option>
            </select>
          </div>
        `
            : ''
        }
        <div class="pv-form-group">
          <label for="rf-perm-search" class="pv-label">جست‌وجو در مجوزهای عملیاتی</label>
          <input type="search" id="rf-perm-search" class="pv-input" placeholder="جست‌وجوی مجوز (مثلاً گزارش، حذف، کاربران...)">
        </div>
        <div id="rf-matrix-wrap" style="max-height:320px;overflow-y:auto;">${renderMatrixHtml()}</div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="rf-cancel">انصراف</button>
        <button type="button" class="pv-btn pv-btn-primary" id="rf-save">${isEdit ? 'ذخیره تغییرات نقش' : 'ایجاد نقش'}</button>
      `,
      onMount(overlay) {
        const matrixWrap = overlay.querySelector('#rf-matrix-wrap');
        const bindMatrixEvents = () => {
          matrixWrap.querySelectorAll('.rbac-perm-cb').forEach((cb) => {
            cb.addEventListener('change', () => {
              if (cb.checked) currentSet.add(cb.value);
              else currentSet.delete(cb.value);
            });
          });
          matrixWrap.querySelectorAll('.btn-dom-all').forEach((btn) => {
            btn.addEventListener('click', () => {
              matrixWrap.querySelectorAll(`.rbac-perm-cb[data-dom="${btn.dataset.dom}"]`).forEach((cb) => {
                cb.checked = true;
                currentSet.add(cb.value);
              });
            });
          });
          matrixWrap.querySelectorAll('.btn-dom-none').forEach((btn) => {
            btn.addEventListener('click', () => {
              matrixWrap.querySelectorAll(`.rbac-perm-cb[data-dom="${btn.dataset.dom}"]`).forEach((cb) => {
                cb.checked = false;
                currentSet.delete(cb.value);
              });
            });
          });
        };
        bindMatrixEvents();

        overlay.querySelector('#rf-perm-search').addEventListener('input', (e) => {
          matrixWrap.innerHTML = renderMatrixHtml(e.target.value);
          bindMatrixEvents();
        });

        overlay.querySelector('#rf-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#rf-save').addEventListener('click', () => {
          const payload = {
            name: overlay.querySelector('#rf-name').value,
            description: overlay.querySelector('#rf-desc').value,
            permissions: [...currentSet],
            base_role: overlay.querySelector('#rf-base') ? overlay.querySelector('#rf-base').value : undefined
          };
          const res = isEdit
            ? RbacService.updateRole(admin, existingRole.id, payload)
            : RbacService.createRole(admin, payload);
          if (!res.ok) {
            Toast.error(res.error);
            return;
          }
          selectedRoleId = res.role.id;
          Toast.success(isEdit ? 'نقش و مجوزهای آن به‌روزرسانی شد.' : 'نقش جدید با موفقیت ایجاد شد.');
          Modal.close();
          renderAll();
        });
      }
    });
  }

  function renderRolesTable() {
    const roles = RbacService.getAllRoles();
    document.getElementById('roles-count-badge').textContent = `${roles.length} نقش`;
    const wrap = document.getElementById('rbac-roles-table');

    wrap.innerHTML = `
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead>
            <tr>
              <th>عنوان نقش</th>
              <th>تعداد اعضا</th>
              <th>تعداد مجوز</th>
              <th>عملیات</th>
            </tr>
          </thead>
          <tbody>
            ${roles
              .map(
                (r) => `
              <tr style="${r.id === selectedRoleId ? 'background:var(--pv-primary-soft);' : ''}">
                <td>
                  <div class="fw-bold">${escapeHtml(r.name)}</div>
                  <div class="text-xs text-muted">${r.is_system ? 'نقش پایه سیستمی' : 'نقش سفارشی'}</div>
                </td>
                <td><span class="pv-badge pv-badge-primary">${r.memberCount} عضو</span></td>
                <td><span class="pv-badge pv-badge-muted">${r.permissions.length} مجوز</span></td>
                <td>
                  <div class="d-flex flex-wrap gap-1">
                    <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-view-role" data-id="${r.id}">جزئیات</button>
                    <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-edit-role" data-id="${r.id}">ویرایش</button>
                    ${
                      !r.is_system
                        ? `<button type="button" class="pv-btn pv-btn-danger-outline pv-btn-sm btn-del-role" data-id="${r.id}" data-name="${escapeHtml(r.name)}">حذف</button>`
                        : ''
                    }
                  </div>
                </td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    wrap.querySelectorAll('.btn-view-role').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedRoleId = Number(btn.dataset.id);
        renderRolesTable();
        renderRoleDetail();
      });
    });

    wrap.querySelectorAll('.btn-edit-role').forEach((btn) => {
      btn.addEventListener('click', () => {
        const role = RbacService.getRoleById(Number(btn.dataset.id));
        if (role) openRoleFormModal(role);
      });
    });

    wrap.querySelectorAll('.btn-del-role').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await Modal.confirm({
          title: 'حذف نقش سفارشی',
          message: `آیا از حذف نقش «${btn.dataset.name}» مطمئن هستید؟ این عمل در Audit Log ثبت می‌شود.`,
          confirmText: 'حذف نقش',
          danger: true
        });
        if (!ok) return;
        const res = RbacService.deleteRole(admin, Number(btn.dataset.id));
        if (!res.ok) {
          Toast.error(res.error);
          return;
        }
        selectedRoleId = 1;
        Toast.success('نقش سفارشی با موفقیت حذف شد.');
        renderAll();
      });
    });
  }

  function renderRoleDetail() {
    const role = RbacService.getRoleById(selectedRoleId) || RbacService.getAllRoles()[0];
    const detailEl = document.getElementById('rbac-role-detail');
    const titleEl = document.getElementById('role-detail-title');
    if (!role) {
      detailEl.innerHTML = renderEmptyState({ icon: 'shield-check', title: 'نقشی انتخاب نشده است' });
      return;
    }

    titleEl.textContent = `جزئیات نقش: ${role.name}`;
    const members = RbacService.getUsersInRole(role.id);
    const permSet = new Set(role.permissions);
    const domains = RbacService.getPermissionDomains();

    detailEl.innerHTML = `
      <p class="text-sm text-muted mb-3">${escapeHtml(role.description || 'بدون توضیح')}</p>
      <div class="mb-3">
        <div class="text-xs fw-bold mb-2" style="color:var(--pv-primary);">اعضای دارای این نقش (${members.length})</div>
        ${
          members.length === 0
            ? '<div class="text-xs text-muted">هیچ کاربری به این نقش اختصاص داده نشده است.</div>'
            : `<div class="d-flex flex-wrap gap-2">
                ${members
                  .map(
                    (u) => `
                  <span class="d-inline-flex align-center gap-1" style="padding:0.25rem 0.55rem;border-radius:var(--pv-radius-pill);background:var(--pv-surface-muted);border:1px solid var(--pv-border);font-size:0.78rem;">
                    ${AvatarService.renderAvatar(u, 22)}
                    <span>${escapeHtml(u.full_name)}</span>
                  </span>
                `
                  )
                  .join('')}
              </div>`
        }
      </div>
      <div>
        <div class="text-xs fw-bold mb-2" style="color:var(--pv-primary);">مجوزهای فعال این نقش (${role.permissions.length})</div>
        <div style="max-height:220px;overflow-y:auto;">
          ${domains
            .map((d) => {
              const activeInDom = d.permissions.filter((p) => permSet.has(p.key));
              if (activeInDom.length === 0) return '';
              return `
                <div class="mb-2">
                  <div class="text-xs fw-bold mb-1">${escapeHtml(d.label)}</div>
                  <div class="d-flex flex-wrap gap-1">
                    ${activeInDom.map((p) => `<span class="pv-badge pv-badge-completed">${escapeHtml(p.label)}</span>`).join('')}
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  function renderUsersTable() {
    const q = normalizeText(userSearchEl ? userSearchEl.value : '');
    const roleFilter = userRoleFilterEl ? Number(userRoleFilterEl.value) : 0;
    const allRoles = RbacService.getAllRoles();
    const users = DataRepository.getAll('users').filter((u) => {
      const uRole = RbacService.getUserRole(u.id);
      if (roleFilter && (!uRole || uRole.id !== roleFilter)) return false;
      if (q && !normalizeText(`${u.full_name} ${u.email}`).includes(q)) return false;
      return true;
    });

    const wrap = document.getElementById('rbac-users-table');
    if (users.length === 0) {
      wrap.innerHTML = renderEmptyState({ icon: 'users', title: 'کاربری با این فیلتر یافت نشد' });
      return;
    }

    wrap.innerHTML = `
      <div class="pv-table-wrap">
        <table class="pv-table">
          <thead>
            <tr>
              <th>کاربر</th>
              <th>نقش فعلی</th>
              <th>وضعیت</th>
              <th>تغییر نقش</th>
              <th>مجوزهای مؤثر</th>
            </tr>
          </thead>
          <tbody>
            ${users
              .map((u) => {
                const uRole = RbacService.getUserRole(u.id);
                const effPerms = RbacService.getUserEffectivePermissions(u.id);
                return `
                  <tr>
                    <td data-label="کاربر">
                      <div class="d-flex align-center gap-2">
                        ${AvatarService.renderAvatar(u, 34)}
                        <div>
                          <div class="fw-bold text-sm">${escapeHtml(u.full_name)}</div>
                          <div class="text-xs text-muted ltr-text">${escapeHtml(u.email)}</div>
                        </div>
                      </div>
                    </td>
                    <td data-label="نقش فعلی">
                      <span class="pv-badge ${uRole?.slug === 'super_admin' ? 'pv-badge-gold' : 'pv-badge-primary'}">${escapeHtml(uRole ? uRole.name : '—')}</span>
                    </td>
                    <td data-label="وضعیت">
                      <span class="pv-badge ${u.is_active ? 'pv-badge-completed' : 'pv-badge-danger'}">${u.is_active ? 'فعال' : 'غیرفعال'}</span>
                    </td>
                    <td data-label="تغییر نقش">
                      <div class="d-flex gap-1 align-center">
                        <select class="pv-select rbac-assign-select" data-user-id="${u.id}" style="min-width:170px;padding:0.32rem 0.5rem;font-size:0.8rem;">
                          ${allRoles
                            .map((r) => `<option value="${r.id}" ${uRole && uRole.id === r.id ? 'selected' : ''}>${escapeHtml(r.name)}</option>`)
                            .join('')}
                        </select>
                        <button type="button" class="pv-btn pv-btn-primary pv-btn-sm btn-apply-role" data-user-id="${u.id}" data-user-name="${escapeHtml(u.full_name)}">اعمال</button>
                      </div>
                    </td>
                    <td data-label="مجوزهای مؤثر">
                      <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-eff-perms" data-user-id="${u.id}" data-user-name="${escapeHtml(u.full_name)}">
                        ${effPerms.length} مجوز
                      </button>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `;

    wrap.querySelectorAll('.btn-apply-role').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const uid = Number(btn.dataset.userId);
        const sel = wrap.querySelector(`.rbac-assign-select[data-user-id="${uid}"]`);
        const newRoleId = Number(sel.value);
        const targetRole = RbacService.getRoleById(newRoleId);
        const ok = await Modal.confirm({
          title: 'تأیید تغییر نقش کاربر',
          message: `آیا از تغییر نقش «${btn.dataset.userName}» به «${targetRole ? targetRole.name : ''}» مطمئن هستید؟ این تغییر در تاریخچه Audit Log ثبت خواهد شد.`,
          confirmText: 'تأیید تغییر نقش',
          danger: true
        });
        if (!ok) return;
        const res = RbacService.assignRoleToUser(admin, uid, newRoleId);
        if (!res.ok) {
          Toast.error(res.error);
          renderUsersTable();
          return;
        }
        Toast.success(`نقش «${btn.dataset.userName}» با موفقیت به‌روزرسانی شد.`);
        renderAll();
      });
    });

    wrap.querySelectorAll('.btn-eff-perms').forEach((btn) => {
      btn.addEventListener('click', () => {
        const uid = Number(btn.dataset.userId);
        const uRole = RbacService.getUserRole(uid);
        const perms = new Set(RbacService.getUserEffectivePermissions(uid));
        const domains = RbacService.getPermissionDomains();
        Modal.open({
          title: `مجوزهای مؤثر: ${btn.dataset.userName}`,
          bodyHtml: `
            <p class="text-sm mb-3">نقش فعلی: <strong>${escapeHtml(uRole ? uRole.name : '—')}</strong> (${perms.size} مجوز فعال)</p>
            <div style="max-height:300px;overflow-y:auto;">
              ${domains
                .map((d) => {
                  const list = d.permissions.filter((p) => perms.has(p.key));
                  if (list.length === 0) return '';
                  return `
                    <div class="mb-2">
                      <div class="text-xs fw-bold mb-1">${escapeHtml(d.label)}</div>
                      <div class="d-flex flex-wrap gap-1">${list.map((p) => `<span class="pv-badge pv-badge-completed">${escapeHtml(p.label)}</span>`).join('')}</div>
                    </div>
                  `;
                })
                .join('') || '<p class="text-sm text-muted">این کاربر غیرفعال است و مجوز فعالی ندارد.</p>'}
            </div>
            <div class="pv-alert pv-alert-info text-xs mt-3 mb-0">یادداشت‌های شخصی سایر کاربران (BR-04) در هیچ نقشی قابل دسترسی نیستند.</div>
          `
        });
      });
    });
  }

  function renderAuditLogs() {
    const logs = RbacService.getAuditLogs();
    const userMap = new Map(DataRepository.getAll('users').map((u) => [u.id, u]));
    const wrap = document.getElementById('rbac-audit-list');
    if (logs.length === 0) {
      wrap.innerHTML = renderEmptyState({ icon: 'clock', title: 'تغییری ثبت نشده است' });
      return;
    }
    wrap.innerHTML = logs
      .slice(0, 15)
      .map((l) => {
        const actor = userMap.get(l.actor_id);
        return `
          <div class="d-flex justify-between align-center flex-wrap gap-2" style="padding:0.65rem 0;border-bottom:1px solid var(--pv-border);">
            <div class="d-flex align-center gap-2">
              ${actor ? AvatarService.renderAvatar(actor, 30) : ''}
              <div>
                <div class="text-sm fw-bold">${escapeHtml(l.summary)}</div>
                <div class="text-xs text-muted">توسط: ${escapeHtml(actor ? actor.full_name : 'سیستم')} • <span class="mono-text">${escapeHtml(l.action)}</span></div>
              </div>
            </div>
            <span class="text-xs text-muted">${escapeHtml(formatPersianDateTime(l.created_at))}</span>
          </div>
        `;
      })
      .join('');
  }

  function renderAll() {
    renderKpis();
    populateRoleFilter();
    renderRolesTable();
    renderRoleDetail();
    renderUsersTable();
    renderAuditLogs();
  }

  if (createBtn) createBtn.addEventListener('click', () => openRoleFormModal(null));
  if (userSearchEl) userSearchEl.addEventListener('input', renderUsersTable);
  if (userRoleFilterEl) userRoleFilterEl.addEventListener('change', renderUsersTable);

  renderAll();
})();
