/**
 * Controller for PG-05: Add & Edit Paper (FR-03, FR-10, BR-02, BR-14)
 * Supports hierarchical Primary Topic, dynamic Subtopic, multi-select Related Topics,
 * permission-guarded inline topic creation, and full required/optional scientific metadata.
 */

import { StorageService } from '../core/storage.js';
import { AccessControl, PermissionService } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { renderAppShell, Toast, Modal } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { getQueryParam, escapeHtml, formatFileSize } from '../utils/helpers.js';
import { clearFormErrors, showFieldError, validatePaperFile } from '../utils/validation.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth([ROLES.USER, ROLES.ADMIN]);
  if (!user) return;

  const editId = getQueryParam('id');
  let editingPaper = null;

  if (editId) {
    const res = PaperService.getPaperById(user, editId);
    if (!res.ok) {
      if (res.code === 403) return AccessControl.denyWith403();
      Toast.error(res.error);
      window.location.href = './papers.html';
      return;
    }
    if (!PermissionService.canEditPaper(user, res.paper)) {
      return AccessControl.denyWith403();
    }
    editingPaper = res.paper;
  }

  renderAppShell({
    user,
    activeNav: 'paper-form',
    breadcrumbs: [
      { label: 'داشبورد', href: './dashboard.html' },
      { label: 'کتابخانه مقالات', href: './papers.html' },
      { label: editingPaper ? 'ویرایش مقاله' : 'ثبت مقاله جدید' }
    ]
  });

  const form = document.getElementById('paper-form');
  const titleEl = document.getElementById('paper-title');
  const titleEnEl = document.getElementById('paper-title-en');
  const authorsEl = document.getElementById('paper-authors');
  const yearEl = document.getElementById('paper-year');
  const catEl = document.getElementById('paper-category');
  const subEl = document.getElementById('paper-subtopic');
  const relatedWrap = document.getElementById('paper-related-topics');
  const doiEl = document.getElementById('paper-doi');
  const typeEl = document.getElementById('paper-type');
  const venueEl = document.getElementById('paper-venue');
  const accessEl = document.getElementById('paper-access');
  const keywordsEl = document.getElementById('paper-keywords');
  const abstractEl = document.getElementById('paper-abstract');
  const additionalEl = document.getElementById('paper-additional');
  const urlEl = document.getElementById('paper-url');
  const pdfInput = document.getElementById('paper-pdf');
  const dropzone = document.getElementById('pdf-dropzone');
  const pdfInfoEl = document.getElementById('selected-pdf-info');
  const alertBox = document.getElementById('paper-form-alert');
  const previewEl = document.getElementById('paper-live-preview');

  let selectedFile = null;
  let removeExistingFile = false;
  let selectedRelatedIds = new Set((editingPaper?.related_category_ids || []).map(Number));

  // Show inline "+ موضوع جدید" button ONLY if user has categories.create permission
  const inlineNewBtn = document.getElementById('btn-inline-new-topic');
  if (inlineNewBtn && CategoryService.canManageCategories(user, 'categories.create')) {
    inlineNewBtn.classList.remove('hidden');
    inlineNewBtn.addEventListener('click', () => {
      Modal.open({
        title: 'ایجاد موضوع علمی جدید',
        bodyHtml: `
          <div class="pv-form-group">
            <label class="pv-label" for="quick-cat-name">نام فارسی موضوع <span class="req">*</span></label>
            <input type="text" id="quick-cat-name" class="pv-input" placeholder="مثال: یادگیری فدرال">
          </div>
          <div class="pv-form-group">
            <label class="pv-label" for="quick-cat-en">نام انگلیسی</label>
            <input type="text" id="quick-cat-en" class="pv-input" dir="ltr" placeholder="Federated Learning">
          </div>
          <div class="pv-form-group mb-0">
            <label class="pv-label" for="quick-cat-parent">موضوع والد (اختیاری)</label>
            <select id="quick-cat-parent" class="pv-select">
              <option value="">حوزه اصلی</option>
              ${CategoryService.getFlattenedOptions({ activeOnly: true })
                .map((o) => `<option value="${o.id}">${escapeHtml(o.indentedLabel)}</option>`)
                .join('')}
            </select>
          </div>
        `,
        footerHtml: `
          <button type="button" class="pv-btn pv-btn-secondary" id="qc-cancel">انصراف</button>
          <button type="button" class="pv-btn pv-btn-primary" id="qc-save">ثبت موضوع</button>
        `,
        onMount(overlay) {
          overlay.querySelector('#qc-cancel').addEventListener('click', () => Modal.close());
          overlay.querySelector('#qc-save').addEventListener('click', () => {
            const res = CategoryService.createCategory(user, {
              name: overlay.querySelector('#quick-cat-name').value,
              name_en: overlay.querySelector('#quick-cat-en').value,
              parent_id: overlay.querySelector('#quick-cat-parent').value || null
            });
            if (!res.ok) return Toast.error(res.error);
            Modal.close();
            Toast.success(`موضوع «${res.category.name}» اضافه شد.`);
            populateTopicSelectors(res.category.id);
          });
        }
      });
    });
  }

  function populateSubtopics(primaryId, preselectSubId = null) {
    if (!subEl) return;
    subEl.innerHTML = '';
    if (!primaryId) {
      subEl.innerHTML = '<option value="">ابتدا موضوع اصلی را انتخاب کنید...</option>';
      return;
    }
    const subs = CategoryService.getSubtopics(Number(primaryId), { activeOnly: true });
    if (subs.length === 0) {
      subEl.innerHTML = '<option value="">زیرموضوعی برای این حوزه ثبت نشده است</option>';
      return;
    }
    const defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = 'بدون زیرموضوع خاص (اختیاری)';
    subEl.appendChild(defOpt);
    subs.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.name;
      if (preselectSubId && Number(preselectSubId) === Number(s.id)) opt.selected = true;
      subEl.appendChild(opt);
    });
  }

  function renderRelatedTopics() {
    if (!relatedWrap) return;
    const primaryId = Number(catEl.value || 0);
    const activeTopics = CategoryService.getAll({ activeOnly: true }).filter((c) => Number(c.id) !== primaryId);
    relatedWrap.innerHTML = activeTopics
      .slice(0, 24)
      .map((c) => {
        const active = selectedRelatedIds.has(Number(c.id));
        return `
          <button type="button" class="pv-btn pv-btn-sm ${active ? 'pv-btn-primary' : 'pv-btn-secondary'}" data-rel-cat="${c.id}" style="border-radius:var(--pv-radius-pill);font-size:0.75rem;">
            ${escapeHtml(c.name)}
          </button>
        `;
      })
      .join('');
    relatedWrap.querySelectorAll('[data-rel-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.relCat);
        if (selectedRelatedIds.has(id)) selectedRelatedIds.delete(id);
        else selectedRelatedIds.add(id);
        renderRelatedTopics();
        renderLivePreview();
      });
    });
  }

  function populateTopicSelectors(selectPrimaryId = null, selectSubId = null) {
    const currentVal = selectPrimaryId || catEl.value || (editingPaper ? String(editingPaper.category_id) : '');
    catEl.innerHTML = '<option value="">انتخاب موضوع فعال...</option>';
    const flat = CategoryService.getFlattenedOptions({ activeOnly: false });
    flat.forEach((c) => {
      if (c.is_active || (editingPaper && Number(editingPaper.category_id) === Number(c.id))) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = c.is_active ? c.indentedLabel : `${c.indentedLabel} (غیرفعال)`;
        if (String(currentVal) === String(c.id)) opt.selected = true;
        catEl.appendChild(opt);
      }
    });
    populateSubtopics(catEl.value, selectSubId ?? editingPaper?.subtopic_id);
    renderRelatedTopics();
  }

  function renderLivePreview() {
    if (!previewEl) return;
    const t = titleEl.value.trim() || 'عنوان مقاله علمی شما در اینجا نمایش داده می‌شود';
    const a = authorsEl.value.trim() || 'نام نویسندگان مقاله';
    const y = yearEl.value.trim() || '2025';
    const cat = CategoryService.getById(Number(catEl.value));
    const sub = subEl?.value ? CategoryService.getById(Number(subEl.value)) : null;
    const catName = cat ? cat.name : 'موضوع انتخاب‌نشده';
    const doi = doiEl.value.trim();
    const venue = venueEl?.value.trim() || '';
    const pType = typeEl?.value || 'پژوهشی';
    const hasSource = Boolean(urlEl.value.trim() || selectedFile || (editingPaper && editingPaper.file_name && !removeExistingFile));

    previewEl.innerHTML = `
      <article class="pv-paper-card">
        <div class="pv-paper-cover">
          <span class="pv-badge" style="background:rgba(168,213,184,0.18);color:#A8D5B8;border:1px solid rgba(168,213,184,0.28);">${escapeHtml(catName)}</span>
          <span class="text-xs fw-bold" style="color:#E2F2E8;">${escapeHtml(y)}</span>
        </div>
        <div class="pv-paper-card-body">
          <div class="pv-paper-title">${escapeHtml(t)}</div>
          <div class="pv-paper-meta"><span>${escapeHtml(a)}</span></div>
          ${sub ? `<div class="text-xs mt-1" style="color:var(--pv-primary);">زیرموضوع: ${escapeHtml(sub.name)}</div>` : ''}
          <div class="d-flex flex-wrap gap-1 mt-2">
            <span class="pv-badge pv-badge-neutral">${escapeHtml(pType)}</span>
            ${venue ? `<span class="pv-badge pv-badge-neutral">${escapeHtml(venue)}</span>` : ''}
          </div>
          ${doi ? `<div class="text-xs mono-text text-muted mt-2">DOI: ${escapeHtml(doi)}</div>` : ''}
          <div class="d-flex align-center gap-2 mt-3 pt-2" style="border-top:1px solid var(--pv-border);">
            <span class="pv-badge ${hasSource ? 'pv-badge-success' : 'pv-badge-warning'}">
              ${pvIcon(hasSource ? 'check-circle' : 'info', 13)} ${hasSource ? 'منبع BR-14 آماده است' : 'لینک یا PDF وارد نشده'}
            </span>
          </div>
        </div>
      </article>
    `;
  }

  function renderPdfInfo() {
    if (!pdfInfoEl) return;
    if (selectedFile) {
      pdfInfoEl.innerHTML = `
        <div class="pv-alert pv-alert-success mt-2 text-xs d-flex justify-between align-center">
          <span>فایل انتخاب‌شده: <strong>${escapeHtml(selectedFile.name)}</strong> (${formatFileSize(Math.round(selectedFile.size / 1024))})</span>
          <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm" id="btn-clear-pdf">حذف</button>
        </div>
      `;
      pdfInfoEl.querySelector('#btn-clear-pdf').addEventListener('click', (e) => {
        e.stopPropagation();
        selectedFile = null;
        pdfInput.value = '';
        renderPdfInfo();
        renderLivePreview();
      });
    } else if (editingPaper && editingPaper.file_name && !removeExistingFile) {
      pdfInfoEl.innerHTML = `
        <div class="pv-alert pv-alert-info mt-2 text-xs d-flex justify-between align-center">
          <span>فایل فعلی: <strong>${escapeHtml(editingPaper.file_name)}</strong> (${formatFileSize(editingPaper.file_size_kb)})</span>
          <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm text-danger" id="btn-remove-existing-pdf">حذف فایل فعلی</button>
        </div>
      `;
      pdfInfoEl.querySelector('#btn-remove-existing-pdf').addEventListener('click', (e) => {
        e.stopPropagation();
        removeExistingFile = true;
        renderPdfInfo();
        renderLivePreview();
      });
    } else {
      pdfInfoEl.innerHTML = '';
    }
  }

  // Prefill if editing
  if (editingPaper) {
    document.getElementById('form-page-title').textContent = 'ویرایش مشخصات مقاله';
    document.getElementById('paper-submit-btn').textContent = 'ذخیره تغییرات مقاله';
    titleEl.value = editingPaper.title || '';
    if (titleEnEl) titleEnEl.value = editingPaper.title_en || '';
    authorsEl.value = editingPaper.authors || '';
    yearEl.value = editingPaper.publication_year || '';
    doiEl.value = editingPaper.doi || '';
    urlEl.value = editingPaper.paper_url || '';
    if (typeEl && editingPaper.paper_type) typeEl.value = editingPaper.paper_type;
    if (venueEl) venueEl.value = editingPaper.venue || '';
    if (accessEl && editingPaper.access_status) accessEl.value = editingPaper.access_status;
    if (keywordsEl) keywordsEl.value = (editingPaper.keywords || []).join('، ');
    if (abstractEl) abstractEl.value = editingPaper.abstract || '';
    if (additionalEl) additionalEl.value = editingPaper.additional_info || '';
  }

  populateTopicSelectors(editingPaper?.category_id, editingPaper?.subtopic_id);
  renderPdfInfo();
  renderLivePreview();

  catEl.addEventListener('change', () => {
    populateSubtopics(catEl.value);
    renderRelatedTopics();
    renderLivePreview();
  });
  [titleEl, titleEnEl, authorsEl, yearEl, subEl, doiEl, typeEl, venueEl, urlEl].forEach((el) => {
    if (el) el.addEventListener('input', renderLivePreview);
    if (el) el.addEventListener('change', renderLivePreview);
  });

  dropzone.addEventListener('click', () => pdfInput.click());
  pdfInput.addEventListener('change', () => {
    const file = pdfInput.files[0];
    if (!file) return;
    const check = validatePaperFile(file);
    if (!check.ok) {
      Toast.error(check.error);
      pdfInput.value = '';
      return;
    }
    selectedFile = file;
    removeExistingFile = false;
    renderPdfInfo();
    renderLivePreview();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormErrors(form);
    alertBox.className = 'hidden';
    alertBox.innerHTML = '';

    const payload = {
      title: titleEl.value,
      title_en: titleEnEl?.value || '',
      authors: authorsEl.value,
      publication_year: yearEl.value,
      category_id: catEl.value,
      subtopic_id: subEl?.value || null,
      related_category_ids: Array.from(selectedRelatedIds),
      doi: doiEl.value,
      paper_type: typeEl?.value || 'پژوهشی',
      venue: venueEl?.value || '',
      access_status: accessEl?.value || 'PRIVATE',
      keywords: keywordsEl?.value || '',
      abstract: abstractEl?.value || '',
      additional_info: additionalEl?.value || '',
      paper_url: urlEl.value,
      remove_file: removeExistingFile
    };

    const res = editingPaper
      ? await PaperService.updatePaper(user, editingPaper.id, payload, selectedFile)
      : await PaperService.createPaper(user, payload, selectedFile);

    if (!res.ok) {
      const fieldMap = {
        title: 'paper-title',
        authors: 'paper-authors',
        publication_year: 'paper-year',
        category_id: 'paper-category',
        subtopic_id: 'paper-subtopic',
        doi: 'paper-doi',
        paper_url: 'paper-url'
      };
      if (res.field && fieldMap[res.field]) showFieldError(fieldMap[res.field], res.error);
      alertBox.className = 'pv-alert pv-alert-danger mb-3';
      alertBox.textContent = res.error;
      Toast.error(res.error);
      return;
    }

    if (res.previewNotice) Toast.warning(res.previewNotice);
    Toast.success(editingPaper ? 'تغییرات مقاله با موفقیت ذخیره شد.' : 'مقاله جدید با موفقیت ثبت شد.');
    setTimeout(() => {
      window.location.href = `./paper-detail.html?id=${res.paper.id}`;
    }, 300);
  });
})();
