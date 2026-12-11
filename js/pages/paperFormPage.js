/**
 * Controller for PG-05: Add & Edit Paper (FR-03, FR-10, BR-02, BR-14)
 * Uses Searchable Hierarchical Tree TopicPicker (single Primary Topic + multi Related Topics),
 * strictly separates Paper Title, Scientific Topics, and Free Keywords,
 * and allows Researchers to submit PENDING Topic Suggestions right from the form.
 */

import { StorageService } from '../core/storage.js';
import { AccessControl, PermissionService } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { renderAppShell, Toast, Modal } from '../components/ui.js';
import { TopicPicker } from '../components/topicPicker.js';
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
  const catHiddenEl = document.getElementById('paper-category');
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

  // Initial topic values (if editing, preserve even if archived)
  const initialPrimaryId = editingPaper ? (editingPaper.subtopic_id || editingPaper.category_id) : null;
  const initialRelatedIds = editingPaper ? (editingPaper.related_category_ids || []).map(Number) : [];
  if (catHiddenEl && initialPrimaryId) catHiddenEl.value = String(initialPrimaryId);

  let relatedPicker = null;
  const primaryPicker = TopicPicker.mount(document.getElementById('paper-primary-topic-picker'), {
    mode: 'single',
    selected: initialPrimaryId,
    activeOnly: true,
    includeIds: editingPaper ? [editingPaper.category_id, editingPaper.subtopic_id].filter(Boolean) : [],
    emptyLabel: 'موضوع علمی اصلی را جست‌وجو یا از درخت انتخاب کنید...',
    maxHeight: '230px',
    onChange(nextId) {
      if (catHiddenEl) catHiddenEl.value = nextId ? String(nextId) : '';
      if (relatedPicker) relatedPicker.setExcludeIds(nextId ? [nextId] : []);
      renderLivePreview();
    }
  });

  relatedPicker = TopicPicker.mount(document.getElementById('paper-related-topics-picker'), {
    mode: 'multi',
    selected: initialRelatedIds,
    activeOnly: true,
    excludeIds: initialPrimaryId ? [initialPrimaryId] : [],
    compact: true,
    emptyLabel: 'بدون موضوع مرتبط اضافی (اختیاری)',
    maxHeight: '200px',
    onChange() {
      renderLivePreview();
    }
  });

  // Researcher "پیشنهاد موضوع جدید" button (available to ALL authenticated researchers)
  const suggestBtn = document.getElementById('btn-suggest-topic');
  if (suggestBtn) {
    suggestBtn.addEventListener('click', () => {
      let sugParentPicker = null;
      Modal.open({
        title: 'پیشنهاد موضوع جدید در حوزه‌های علوم و مهندسی کامپیوتر',
        bodyHtml: `
          <div class="pv-alert pv-alert-info text-xs mb-3">
            پیشنهاد شما ابتدا در وضعیت <strong>«در انتظار بررسی»</strong> ثبت می‌شود و پس از تأیید مدیر سامانه، به‌صورت خودکار در تمام بخش‌های سامانه قابل انتخاب خواهد بود.
          </div>
          <div class="row g-2">
            <div class="col-md-6">
              <div class="pv-form-group">
                <label class="pv-label" for="sug-name">نام فارسی موضوع پیشنهادی <span class="req">*</span></label>
                <input type="text" id="sug-name" class="pv-input" placeholder="مثال: یادگیری فدرال">
              </div>
            </div>
            <div class="col-md-6">
              <div class="pv-form-group">
                <label class="pv-label" for="sug-en">نام انگلیسی موضوع</label>
                <input type="text" id="sug-en" class="pv-input" dir="ltr" placeholder="Federated Learning">
              </div>
            </div>
          </div>
          <div class="pv-form-group">
            <label class="pv-label">موضوع والد پیشنهادی (از درخت حوزه‌های علمی)</label>
            <div id="sug-parent-picker"></div>
          </div>
          <div class="pv-form-group">
            <label class="pv-label" for="sug-desc">توضیحات کوتاه موضوع</label>
            <textarea id="sug-desc" class="pv-textarea" rows="2" placeholder="محدوده علمی و کاربرد این موضوع..."></textarea>
          </div>
          <div class="pv-form-group mb-0">
            <label class="pv-label" for="sug-reason">دلیل پیشنهاد <span class="req">*</span></label>
            <textarea id="sug-reason" class="pv-textarea" rows="2" placeholder="چرا افزودن این موضوع برای مقالات پژوهشی ضروری است؟"></textarea>
          </div>
          <div id="sug-err" class="pv-alert pv-alert-danger mt-2 hidden"></div>
        `,
        footerHtml: `
          <button type="button" class="pv-btn pv-btn-secondary" id="sug-cancel">انصراف</button>
          <button type="button" class="pv-btn pv-btn-primary" id="sug-submit">ارسال پیشنهاد برای بررسی مدیر</button>
        `,
        onMount(overlay) {
          sugParentPicker = TopicPicker.mount(overlay.querySelector('#sug-parent-picker'), {
            mode: 'single',
            selected: primaryPicker ? primaryPicker.getValue() : null,
            activeOnly: true,
            compact: true,
            emptyLabel: 'حوزه اصلی جدید (بدون والد)',
            maxHeight: '160px'
          });
          overlay.querySelector('#sug-cancel').addEventListener('click', () => Modal.close());
          overlay.querySelector('#sug-submit').addEventListener('click', () => {
            const res = CategoryService.submitSuggestion(user, {
              name: overlay.querySelector('#sug-name').value,
              name_en: overlay.querySelector('#sug-en').value,
              description: overlay.querySelector('#sug-desc').value,
              suggested_parent_id: sugParentPicker ? sugParentPicker.getValue() : null,
              reason: overlay.querySelector('#sug-reason').value
            });
            if (!res.ok) {
              const errEl = overlay.querySelector('#sug-err');
              errEl.textContent = res.error;
              errEl.classList.remove('hidden');
              return;
            }
            Modal.close();
            Toast.success(`پیشنهاد موضوع «${res.suggestion.name}» با وضعیت «در انتظار بررسی» برای مدیر سامانه ارسال شد.`);
          });
        }
      });
    });
  }

  // Inline direct topic creation ONLY for users with categories.create permission
  const inlineNewBtn = document.getElementById('btn-inline-new-topic');
  if (inlineNewBtn && CategoryService.canManageCategories(user, 'categories.create')) {
    inlineNewBtn.classList.remove('hidden');
    inlineNewBtn.addEventListener('click', () => {
      let quickParentPicker = null;
      Modal.open({
        title: 'ایجاد مستقیم موضوع علمی جدید',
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
            <label class="pv-label">موضوع والد (اختیاری)</label>
            <div id="qc-parent-picker"></div>
          </div>
        `,
        footerHtml: `
          <button type="button" class="pv-btn pv-btn-secondary" id="qc-cancel">انصراف</button>
          <button type="button" class="pv-btn pv-btn-primary" id="qc-save">ثبت و انتخاب موضوع</button>
        `,
        onMount(overlay) {
          quickParentPicker = TopicPicker.mount(overlay.querySelector('#qc-parent-picker'), {
            mode: 'single',
            selected: primaryPicker ? primaryPicker.getValue() : null,
            activeOnly: true,
            compact: true,
            emptyLabel: 'حوزه اصلی جدید',
            maxHeight: '160px'
          });
          overlay.querySelector('#qc-cancel').addEventListener('click', () => Modal.close());
          overlay.querySelector('#qc-save').addEventListener('click', () => {
            const res = CategoryService.createCategory(user, {
              name: overlay.querySelector('#quick-cat-name').value,
              name_en: overlay.querySelector('#quick-cat-en').value,
              parent_id: quickParentPicker ? quickParentPicker.getValue() : null
            });
            if (!res.ok) return Toast.error(res.error);
            Modal.close();
            Toast.success(`موضوع «${res.category.name}» ایجاد و انتخاب شد.`);
            if (primaryPicker) {
              primaryPicker.setValue(res.category.id);
              if (catHiddenEl) catHiddenEl.value = String(res.category.id);
            }
            if (relatedPicker) relatedPicker.refresh();
            renderLivePreview();
          });
        }
      });
    });
  }

  function renderLivePreview() {
    if (!previewEl) return;
    const t = titleEl.value.trim() || 'عنوان مقاله علمی شما در اینجا نمایش داده می‌شود';
    const a = authorsEl.value.trim() || 'نام نویسندگان مقاله';
    const y = yearEl.value.trim() || '2025';
    const selId = primaryPicker ? primaryPicker.getValue() : null;
    const path = selId ? CategoryService.getPath(selId).map((c) => c.name).join(' ← ') : 'موضوع انتخاب‌نشده';
    const relIds = relatedPicker ? relatedPicker.getValue() : [];
    const doi = doiEl.value.trim();
    const venue = venueEl?.value.trim() || '';
    const pType = typeEl?.value || 'پژوهشی';
    const hasSource = Boolean(urlEl.value.trim() || selectedFile || (editingPaper && editingPaper.file_name && !removeExistingFile));

    previewEl.innerHTML = `
      <article class="pv-paper-card">
        <div class="pv-paper-cover">
          <span class="pv-badge" style="background:rgba(168,213,184,0.18);color:#A8D5B8;border:1px solid rgba(168,213,184,0.28);">${escapeHtml(path)}</span>
          <span class="text-xs fw-bold" style="color:#E2F2E8;">${escapeHtml(y)}</span>
        </div>
        <div class="pv-paper-card-body">
          <div class="pv-paper-title">${escapeHtml(t)}</div>
          <div class="pv-paper-meta"><span>${escapeHtml(a)}</span></div>
          <div class="d-flex flex-wrap gap-1 mt-2">
            <span class="pv-badge pv-badge-neutral">${escapeHtml(pType)}</span>
            ${venue ? `<span class="pv-badge pv-badge-neutral">${escapeHtml(venue)}</span>` : ''}
            ${relIds.length > 0 ? `<span class="pv-badge pv-badge-primary">+${relIds.length} موضوع مرتبط</span>` : ''}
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

  renderPdfInfo();
  renderLivePreview();

  const DRAFT_KEY = `peyvand_paper_draft_v1_${user.id}`;
  const abstractCountEl = document.getElementById('abstract-char-count');
  const draftBanner = document.getElementById('paper-draft-banner');
  const saveDraftBtn = document.getElementById('btn-save-draft');
  let isDirty = false;
  let isSubmitting = false;

  const updateAbstractCounter = () => {
    if (abstractCountEl && abstractEl) {
      const len = abstractEl.value.length;
      abstractCountEl.textContent = `${len} / 2500 کاراکتر`;
    }
  };
  updateAbstractCounter();

  const saveDraftToStorage = (silent = true) => {
    if (editingPaper) return;
    try {
      const draft = {
        title: titleEl.value,
        title_en: titleEnEl?.value || '',
        authors: authorsEl.value,
        year: yearEl.value,
        doi: doiEl.value,
        url: urlEl.value,
        venue: venueEl?.value || '',
        keywords: keywordsEl?.value || '',
        abstract: abstractEl?.value || '',
        additional: additionalEl?.value || '',
        saved_at: new Date().toISOString()
      };
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      if (!silent) Toast.success('پیش‌نویس مقاله در مرورگر ذخیره شد.');
    } catch {
      // ignore storage quota error
    }
  };

  if (!editingPaper && draftBanner) {
    try {
      const rawDraft = localStorage.getItem(DRAFT_KEY);
      if (rawDraft) {
        const parsed = JSON.parse(rawDraft);
        if (parsed && (parsed.title || parsed.authors || parsed.abstract)) {
          draftBanner.classList.remove('hidden');
          const restoreBtn = document.getElementById('btn-restore-draft');
          const discardBtn = document.getElementById('btn-discard-draft');
          if (restoreBtn) {
            restoreBtn.addEventListener('click', () => {
              titleEl.value = parsed.title || '';
              if (titleEnEl) titleEnEl.value = parsed.title_en || '';
              authorsEl.value = parsed.authors || '';
              yearEl.value = parsed.year || '';
              doiEl.value = parsed.doi || '';
              urlEl.value = parsed.url || '';
              if (venueEl) venueEl.value = parsed.venue || '';
              if (keywordsEl) keywordsEl.value = parsed.keywords || '';
              if (abstractEl) abstractEl.value = parsed.abstract || '';
              if (additionalEl) additionalEl.value = parsed.additional || '';
              draftBanner.classList.add('hidden');
              updateAbstractCounter();
              renderLivePreview();
              Toast.info('پیش‌نویس ذخیره شده بازیابی شد.');
            });
          }
          if (discardBtn) {
            discardBtn.addEventListener('click', () => {
              localStorage.removeItem(DRAFT_KEY);
              draftBanner.classList.add('hidden');
              Toast.info('پیش‌نویس حذف شد.');
            });
          }
        }
      }
    } catch {
      // ignore
    }
  }

  if (saveDraftBtn) {
    if (editingPaper) saveDraftBtn.classList.add('hidden');
    saveDraftBtn.addEventListener('click', () => saveDraftToStorage(false));
  }

  [titleEl, titleEnEl, authorsEl, yearEl, doiEl, typeEl, venueEl, urlEl, keywordsEl, abstractEl, additionalEl].forEach((el) => {
    if (!el) return;
    const onInput = () => {
      isDirty = true;
      updateAbstractCounter();
      renderLivePreview();
      if (!editingPaper) saveDraftToStorage(true);
    };
    el.addEventListener('input', onInput);
    el.addEventListener('change', onInput);
  });

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('beforeunload', (ev) => {
      if (isDirty && !isSubmitting) {
        ev.preventDefault();
        ev.returnValue = '';
      }
    });
  }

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

    const chosenTopicId = primaryPicker ? primaryPicker.getValue() : null;
    // Resolve root domain + subtopic cleanly while preserving exact chosen node ID
    const trail = chosenTopicId ? CategoryService.getPath(chosenTopicId) : [];
    const rootDomainId = trail.length > 0 ? trail[0].id : chosenTopicId;
    const subtopicId = trail.length > 1 ? chosenTopicId : null;

    const payload = {
      title: titleEl.value,
      title_en: titleEnEl?.value || '',
      authors: authorsEl.value,
      publication_year: yearEl.value,
      category_id: rootDomainId || '',
      subtopic_id: subtopicId,
      related_category_ids: relatedPicker ? relatedPicker.getValue() : [],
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
        doi: 'paper-doi',
        paper_url: 'paper-url'
      };
      if (res.field && fieldMap[res.field]) showFieldError(fieldMap[res.field], res.error);
      alertBox.className = 'pv-alert pv-alert-danger mb-3';
      alertBox.textContent = res.error;
      Toast.error(res.error);
      return;
    }

    isSubmitting = true;
    isDirty = false;
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
    if (res.previewNotice) Toast.warning(res.previewNotice);
    Toast.success(editingPaper ? 'تغییرات مقاله با موفقیت ذخیره شد.' : 'مقاله جدید با موفقیت ثبت شد.');
    setTimeout(() => {
      window.location.href = `./paper-detail.html?id=${res.paper.id}`;
    }, 300);
  });
})();
