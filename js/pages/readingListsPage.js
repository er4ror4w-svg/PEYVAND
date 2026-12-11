/**
 * Controller for PG-07: My Reading Lists (FR-06, FR-07, BR-07)
 */

import { StorageService } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { PaperService } from '../services/paperService.js';
import { ReadingListService, ReadingProgressService } from '../services/studyService.js';
import {
  renderAppShell,
  renderStatusBadge,
  renderEmptyState,
  Modal,
  Toast
} from '../components/ui.js';
import { escapeHtml, normalizeText } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth(ROLES.USER);
  if (!user) return;

  renderAppShell({
    user,
    activeNav: 'reading-lists',
    breadcrumbs: [
      { label: 'داشبورد', href: './dashboard.html' },
      { label: 'فهرست‌های مطالعه من' }
    ]
  });

  function openListFormModal(editingList = null) {
    Modal.open({
      title: editingList ? 'ویرایش فهرست مطالعه' : 'ایجاد فهرست مطالعه جدید',
      bodyHtml: `
        <div class="pv-form-group">
          <label for="rl-title" class="pv-label">عنوان فهرست <span class="req">*</span></label>
          <input type="text" id="rl-title" class="pv-input" value="${escapeHtml(editingList?.title || '')}" placeholder="مثلاً: مقالات سمینار هوش مصنوعی">
        </div>
        <div class="pv-form-group mb-0">
          <label for="rl-desc" class="pv-label">توضیحات (اختیاری)</label>
          <textarea id="rl-desc" class="pv-textarea" style="min-height:80px;">${escapeHtml(editingList?.description || '')}</textarea>
        </div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="rl-cancel">انصراف</button>
        <button type="button" class="pv-btn pv-btn-primary" id="rl-save">${editingList ? 'ذخیره تغییرات' : 'ایجاد فهرست'}</button>
      `,
      onMount(overlay) {
        overlay.querySelector('#rl-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#rl-save').addEventListener('click', () => {
          const payload = {
            title: overlay.querySelector('#rl-title').value,
            description: overlay.querySelector('#rl-desc').value
          };
          const res = editingList
            ? ReadingListService.updateList(user.id, editingList.id, payload)
            : ReadingListService.createList(user.id, payload);

          if (!res.ok) {
            Toast.error(res.error);
            return;
          }
          Toast.success(editingList ? 'فهرست مطالعه ویرایش شد.' : 'فهرست مطالعه جدید ایجاد شد.');
          Modal.close();
          render();
        });
      }
    });
  }

  function openAddPaperModal(list) {
    const accessible = PaperService.getAccessiblePapers(user);
    if (accessible.length === 0) {
      Toast.warning('مقاله‌ای برای افزودن در دسترس نیست.');
      return;
    }

    Modal.open({
      title: `افزودن مقاله به «${list.title}»`,
      bodyHtml: `
        <div class="pv-form-group mb-0">
          <label for="rl-paper-select" class="pv-label">انتخاب مقاله</label>
          <select id="rl-paper-select" class="pv-select">
            ${accessible.map((p) => `<option value="${p.id}">${escapeHtml(p.title)} (${p.publication_year})</option>`).join('')}
          </select>
        </div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-secondary" id="add-p-cancel">انصراف</button>
        <button type="button" class="pv-btn pv-btn-primary" id="add-p-ok">افزودن</button>
      `,
      onMount(overlay) {
        overlay.querySelector('#add-p-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#add-p-ok').addEventListener('click', () => {
          const paperId = Number(overlay.querySelector('#rl-paper-select').value);
          const res = ReadingListService.addPaperToList(user, list.id, paperId);
          if (!res.ok) {
            Toast.warning(res.error);
            return;
          }
          Toast.success('مقاله با موفقیت به فهرست اضافه شد.');
          Modal.close();
          render();
        });
      }
    });
  }

  let searchQuery = '';

  function render() {
    const container = document.getElementById('reading-lists-container');
    const countEl = document.getElementById('rl-search-count');
    const allLists = ReadingListService.getMyLists(user.id);
    const paperMap = new Map(PaperService.getAccessiblePapers(user).map((p) => [p.id, p]));
    const nq = normalizeText(searchQuery);
    const lists = nq
      ? allLists.filter((list) => {
          const listMatch = normalizeText(`${list.title} ${list.description || ''}`).includes(nq);
          const itemMatch = list.items.some((i) => {
            const p = paperMap.get(i.paper_id);
            return p && normalizeText(`${p.title} ${p.authors}`).includes(nq);
          });
          return listMatch || itemMatch;
        })
      : allLists;
    if (countEl) countEl.textContent = `${lists.length} فهرست مطالعه`;

    if (lists.length === 0) {
      container.innerHTML = renderEmptyState({
        icon: 'bookmark-simple',
        title: 'هنوز فهرست مطالعه‌ای ایجاد نکرده‌اید',
        description: 'با ایجاد فهرست‌های موضوعی، مقالات مرتبط با هر درس یا پروژه را جداگانه پیگیری کنید.'
      });
      return;
    }

    container.innerHTML = lists
      .map((list) => {
        const validItems = list.items.filter((i) => paperMap.has(i.paper_id));
        return `
          <article class="pv-card">
            <div class="pv-card-header">
              <div>
                <h2 class="pv-card-title">
                  ${escapeHtml(list.title)}
                  ${list.is_default ? '<span class="pv-badge pv-badge-gold" style="margin-right:0.35rem;">پیش‌فرض</span>' : ''}
                </h2>
                ${list.description ? `<div class="text-xs text-muted mt-1">${escapeHtml(list.description)}</div>` : ''}
              </div>
              <div class="d-flex gap-1">
                <button type="button" class="pv-btn pv-btn-primary pv-btn-sm btn-add-paper" data-id="${list.id}">＋ مقاله</button>
                <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-edit-list" data-id="${list.id}">ویرایش</button>
                ${
                  !list.is_default
                    ? `<button type="button" class="pv-btn pv-btn-danger-outline pv-btn-sm btn-del-list" data-id="${list.id}" data-title="${escapeHtml(list.title)}">حذف</button>`
                    : ''
                }
              </div>
            </div>
            <div class="pv-card-body">
              ${
                validItems.length === 0
                  ? '<p class="text-sm text-muted mb-0">هنوز مقاله‌ای در این فهرست قرار ندارد.</p>'
                  : validItems
                      .map((item, idx) => {
                        const p = paperMap.get(item.paper_id);
                        const st = ReadingProgressService.getStatus(user.id, p.id);
                        return `
                          <div class="d-flex justify-between align-center flex-wrap gap-2" style="padding:0.65rem 0;border-bottom:1px solid var(--pv-border);">
                            <div style="min-width:0;flex:1;">
                              <a href="./paper-detail.html?id=${p.id}" class="fw-bold text-sm">${escapeHtml(p.title)}</a>
                              <div class="text-xs text-muted">${escapeHtml(p.authors)}</div>
                            </div>
                            <div class="d-flex align-center gap-1">
                              <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm btn-move-up" data-list-id="${list.id}" data-paper-id="${p.id}" ${idx === 0 ? 'disabled' : ''} title="انتقال به بالا" aria-label="انتقال مقاله به بالا">↑</button>
                              <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm btn-move-down" data-list-id="${list.id}" data-paper-id="${p.id}" ${idx === validItems.length - 1 ? 'disabled' : ''} title="انتقال به پایین" aria-label="انتقال مقاله به پایین">↓</button>
                              <select class="pv-select rl-status-sel" data-paper-id="${p.id}" style="padding:0.25rem 0.45rem;font-size:0.78rem;width:auto;" aria-label="تغییر وضعیت مطالعه">
                                <option value="QUEUED" ${st === 'QUEUED' ? 'selected' : ''}>در صف</option>
                                <option value="READING" ${st === 'READING' ? 'selected' : ''}>در حال مطالعه</option>
                                <option value="COMPLETED" ${st === 'COMPLETED' ? 'selected' : ''}>تمام‌شده</option>
                              </select>
                              ${renderStatusBadge(st)}
                              <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm btn-remove-item" data-list-id="${list.id}" data-paper-id="${p.id}" title="حذف از فهرست">✕</button>
                            </div>
                          </div>
                        `;
                      })
                      .join('')
              }
            </div>
          </article>
        `;
      })
      .join('');

    container.querySelectorAll('.btn-add-paper').forEach((btn) => {
      btn.addEventListener('click', () => {
        const list = lists.find((l) => l.id === Number(btn.dataset.id));
        if (list) openAddPaperModal(list);
      });
    });

    container.querySelectorAll('.btn-edit-list').forEach((btn) => {
      btn.addEventListener('click', () => {
        const list = lists.find((l) => l.id === Number(btn.dataset.id));
        if (list) openListFormModal(list);
      });
    });

    container.querySelectorAll('.btn-del-list').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await Modal.confirm({
          title: 'حذف فهرست مطالعه',
          message: `آیا از حذف فهرست «${btn.dataset.title}» مطمئن هستید؟ خود مقالات از کتابخانه حذف نخواهند شد.`,
          confirmText: 'حذف فهرست'
        });
        if (!ok) return;
        const res = ReadingListService.deleteList(user.id, Number(btn.dataset.id));
        if (res.ok) {
          Toast.success('فهرست مطالعه حذف شد.');
          render();
        } else {
          Toast.error(res.error);
        }
      });
    });

    container.querySelectorAll('.btn-remove-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = ReadingListService.removePaperFromList(user.id, Number(btn.dataset.listId), Number(btn.dataset.paperId));
        if (res.ok) {
          Toast.success('مقاله از این فهرست حذف شد.');
          render();
        }
      });
    });

    container.querySelectorAll('.btn-move-up').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = ReadingListService.moveItem(user.id, Number(btn.dataset.listId), Number(btn.dataset.paperId), 'up');
        if (res.ok) render();
      });
    });

    container.querySelectorAll('.btn-move-down').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = ReadingListService.moveItem(user.id, Number(btn.dataset.listId), Number(btn.dataset.paperId), 'down');
        if (res.ok) render();
      });
    });

    container.querySelectorAll('.rl-status-sel').forEach((sel) => {
      sel.addEventListener('change', (e) => {
        const res = ReadingProgressService.updateStatus(user, Number(e.target.dataset.paperId), e.target.value);
        if (res.ok) {
          Toast.success('وضعیت مطالعه شخصی شما به‌روزرسانی شد.');
          render();
        }
      });
    });
  }

  const searchInp = document.getElementById('rl-search-input');
  if (searchInp) {
    searchInp.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      render();
    });
  }
  document.getElementById('btn-new-list').addEventListener('click', () => openListFormModal(null));
  render();
})();
