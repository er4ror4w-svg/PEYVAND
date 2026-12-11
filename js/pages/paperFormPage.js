/**
 * Controller for PG-05: Add & Edit Paper (FR-03, FR-10, BR-02, BR-14)
 */

import { StorageService } from '../core/storage.js';
import { AccessControl, PermissionService } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { renderAppShell, Toast } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { getQueryParam, escapeHtml, formatFileSize } from '../utils/helpers.js';
import { clearFormErrors, showFieldError, validatePaperFile } from '../utils/validation.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth(ROLES.USER);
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
      // BR-05: Share recipient cannot edit original paper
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
  const authorsEl = document.getElementById('paper-authors');
  const yearEl = document.getElementById('paper-year');
  const catEl = document.getElementById('paper-category');
  const doiEl = document.getElementById('paper-doi');
  const urlEl = document.getElementById('paper-url');
  const pdfInput = document.getElementById('paper-pdf');
  const dropzone = document.getElementById('pdf-dropzone');
  const pdfInfoEl = document.getElementById('selected-pdf-info');
  const alertBox = document.getElementById('paper-form-alert');

  // Populate active categories (plus existing paper's category if it was later deactivated)
  const categories = CategoryService.getAll();
  categories.forEach((c) => {
    if (c.is_active || (editingPaper && editingPaper.category_id === c.id)) {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = c.is_active ? c.name : `${c.name} (غیرفعال)`;
      catEl.appendChild(opt);
    }
  });

  const previewEl = document.getElementById('paper-live-preview');
  const catMap = new Map(categories.map((c) => [String(c.id), c.name]));

  function renderLivePreview() {
    if (!previewEl) return;
    const t = titleEl.value.trim() || 'عنوان مقاله علمی شما در اینجا نمایش داده می‌شود';
    const a = authorsEl.value.trim() || 'نام نویسندگان مقاله';
    const y = yearEl.value.trim() || '2025';
    const catName = catMap.get(String(catEl.value)) || 'دسته‌بندی انتخاب‌نشده';
    const doi = doiEl.value.trim();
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
          ${doi ? `<div class="text-xs text-muted ltr-text mono-text">DOI: ${escapeHtml(doi)}</div>` : ''}
          <div class="d-flex flex-wrap gap-1 mt-2">
            <span class="pv-badge pv-badge-queued">${pvIcon('clock', 13)} در صف مطالعه</span>
            <span class="pv-badge ${hasSource ? 'pv-badge-completed' : 'pv-badge-muted'}">
              ${pvIcon(hasSource ? 'check-circle' : 'info', 13)} ${hasSource ? 'منبع معتبر (BR-14)' : 'نیازمند لینک یا PDF'}
            </span>
          </div>
        </div>
      </article>
      <p class="text-xs text-muted mt-3 mb-0">این کارت به صورت زنده هنگام تکمیل فرم به‌روزرسانی می‌شود و نمای مقاله در کتابخانه را نشان می‌دهد.</p>
    `;
  }

  [titleEl, authorsEl, yearEl, catEl, doiEl, urlEl].forEach((el) => {
    if (el) el.addEventListener('input', renderLivePreview);
    if (el) el.addEventListener('change', renderLivePreview);
  });

  let selectedFile = null;
  let removeExistingFile = false;

  function renderFileChip() {
    if (selectedFile) {
      pdfInfoEl.innerHTML = `
        <div class="pv-file-chip">
          <span>${pvIcon('file-pdf', 15)} ${escapeHtml(selectedFile.name)} (${formatFileSize(selectedFile.size / 1024)})</span>
          <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm" id="clear-pdf-btn" style="padding:0 0.35rem;">✕</button>
        </div>
      `;
      document.getElementById('clear-pdf-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        selectedFile = null;
        pdfInput.value = '';
        renderFileChip();
      });
    } else if (editingPaper && editingPaper.file_name && !removeExistingFile) {
      pdfInfoEl.innerHTML = `
        <div class="pv-file-chip">
          <span>${pvIcon('file-pdf', 15)} فایل فعلی: ${escapeHtml(editingPaper.file_name)} (${formatFileSize(editingPaper.file_size_kb)})</span>
          <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm" id="remove-existing-pdf-btn" style="padding:0 0.35rem;">حذف فایل</button>
        </div>
      `;
      document.getElementById('remove-existing-pdf-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        removeExistingFile = true;
        renderFileChip();
      });
    } else {
      pdfInfoEl.innerHTML = '';
    }
  }

  if (editingPaper) {
    document.getElementById('form-page-title').textContent = 'ویرایش مشخصات مقاله';
    document.getElementById('paper-submit-btn').textContent = 'ذخیره تغییرات مقاله';
    titleEl.value = editingPaper.title;
    authorsEl.value = editingPaper.authors;
    yearEl.value = editingPaper.publication_year;
    catEl.value = editingPaper.category_id;
    doiEl.value = editingPaper.doi || '';
    urlEl.value = editingPaper.paper_url || '';
    renderFileChip();
  }
  renderLivePreview();

  dropzone.addEventListener('click', () => pdfInput.click());
  pdfInput.addEventListener('change', () => {
    const file = pdfInput.files[0];
    if (!file) return;
    const check = validatePaperFile(file);
    if (!check.valid) {
      Toast.error(check.message);
      pdfInput.value = '';
      return;
    }
    selectedFile = file;
    removeExistingFile = false;
    renderFileChip();
    renderLivePreview();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormErrors(form);
    alertBox.className = 'hidden';
    alertBox.innerHTML = '';

    const payload = {
      title: titleEl.value,
      authors: authorsEl.value,
      publication_year: yearEl.value,
      category_id: catEl.value,
      doi: doiEl.value,
      paper_url: urlEl.value,
      remove_file: removeExistingFile
    };

    const res = editingPaper
      ? await PaperService.updatePaper(user, editingPaper.id, payload, selectedFile)
      : await PaperService.createPaper(user, payload, selectedFile);

    if (!res.ok) {
      const map = {
        title: titleEl,
        authors: authorsEl,
        publication_year: yearEl,
        category_id: catEl,
        doi: doiEl,
        paper_url: urlEl
      };
      if (res.field && map[res.field]) showFieldError(map[res.field], res.error);
      alertBox.className = 'pv-alert pv-alert-danger';
      alertBox.innerHTML = `
        <div>
          <div>${escapeHtml(res.error)}</div>
          ${
            res.duplicatePaperId
              ? `<a href="./paper-detail.html?id=${res.duplicatePaperId}" class="fw-bold" style="text-decoration:underline;">مشاهده مقاله قبلی ثبت‌شده در کتابخانه شما ←</a>`
              : ''
          }
        </div>
      `;
      Toast.error(res.error);
      return;
    }

    if (res.previewNotice) {
      Toast.warning(res.previewNotice);
    }
    Toast.success(editingPaper ? 'مشخصات مقاله با موفقیت ویرایش شد.' : 'مقاله جدید با موفقیت در کتابخانه ثبت شد.');
    setTimeout(() => {
      window.location.href = `./paper-detail.html?id=${res.paper.id}`;
    }, 450);
  });
})();
