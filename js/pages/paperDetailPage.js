/**
 * Controller for PG-06: Paper Workspace
 * Covers FR-07 (independent status), FR-08 (summary), FR-09 (private notes), FR-10 (attachments),
 * BR-03, BR-04, BR-05, BR-07, BR-08, BR-13, BR-14.
 */

import { StorageService } from '../core/storage.js';
import { AccessControl, PermissionService } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { PaperService, CategoryService } from '../services/paperService.js';
import { UserService } from '../services/authService.js';
import { FavoriteService } from '../services/favoriteService.js';
import { RecentViewService } from '../services/recentViewService.js';
import { pvIcon } from '../components/icons.js';
import {
  ReadingProgressService,
  SummaryService,
  PrivateNoteService
} from '../services/studyService.js';
import {
  renderAppShell,
  renderStatusBadge,
  renderEmptyState,
  Modal,
  Toast
} from '../components/ui.js';
import {
  getQueryParam,
  escapeHtml,
  formatPersianDateTime,
  formatFileSize
} from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const user = AccessControl.requireAuth([ROLES.USER, ROLES.ADMIN]);
  if (!user) return;

  const paperId = Number(getQueryParam('id'));
  if (!paperId) {
    window.location.href = '../public/404.html';
    return;
  }

  const lookup = PaperService.getPaperById(user, paperId);
  if (!lookup.ok) {
    if (lookup.code === 403) return AccessControl.denyWith403();
    window.location.href = '../public/404.html';
    return;
  }

  const paper = lookup.paper;
  const isOwner = PermissionService.isPaperOwner(user, paper);
  const canEditSummary = PermissionService.canManageSummary(user, paper);
  const category = CategoryService.getById(paper.category_id);
  const owner = UserService.getUserById(paper.owner_id);
  RecentViewService.record(user.id, paper.id);

  renderAppShell({
    user,
    activeNav: user.role === ROLES.ADMIN ? 'admin-moderation' : 'papers',
    breadcrumbs: [
      { label: user.role === ROLES.ADMIN ? 'پنل مدیریت' : 'داشبورد', href: user.role === ROLES.ADMIN ? '../admin/dashboard.html' : './dashboard.html' },
      { label: user.role === ROLES.ADMIN ? 'نظارت محتوا' : 'کتابخانه مقالات', href: user.role === ROLES.ADMIN ? '../admin/moderation.html' : './papers.html' },
      { label: 'میز کار مقاله' }
    ]
  });

  function renderHeader() {
    const myStatus = ReadingProgressService.getStatus(user.id, paper.id);
    const pdfPreview = StorageService.getFilePreview(`paper_pdf_${paper.id}`);
    const headerEl = document.getElementById('paper-header-card');

    headerEl.innerHTML = `
      <div class="pv-card-body">
        <div class="d-flex justify-between align-center flex-wrap gap-2 mb-2">
          <div class="d-flex flex-wrap gap-2 align-center">
            <span class="pv-badge pv-badge-primary">${escapeHtml(PermissionService.getPaperRoleLabel(user, paper))}</span>
            <a href="./papers.html?category=${paper.category_id}" class="pv-badge pv-badge-primary" style="text-decoration:none;">${escapeHtml(CategoryService.getPath(paper.category_id).map((c) => c.name).join(' ← ') || 'بدون دسته')}</a>
            ${paper.subtopic_id && CategoryService.getById(paper.subtopic_id) ? `<a href="./papers.html?category=${paper.subtopic_id}" class="pv-badge pv-badge-neutral" style="text-decoration:none;">زیرموضوع: ${escapeHtml(CategoryService.getById(paper.subtopic_id).name)}</a>` : ''}
            ${paper.paper_type ? `<span class="pv-badge pv-badge-neutral">${escapeHtml(paper.paper_type)}</span>` : ''}
            <span class="pv-badge pv-badge-gold">سال ${paper.publication_year}</span>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <a href="./papers.html" id="btn-back-to-results" class="pv-btn pv-btn-ghost pv-btn-sm">بازگشت به نتایج جست‌وجو</a>
            ${
              user.role === ROLES.USER
                ? `<button type="button" id="btn-toggle-fav" class="pv-btn pv-btn-secondary pv-btn-sm">${pvIcon(FavoriteService.isFavorite(user.id, paper.id) ? 'star-fill' : 'star', 15)} <span>${FavoriteService.isFavorite(user.id, paper.id) ? 'نشان‌شده' : 'نشان‌گذاری'}</span></button>
                   <a href="./collaboration.html?paperId=${paper.id}" class="pv-btn pv-btn-gold pv-btn-sm">${pvIcon('share-network', 15)} اشتراک‌گذاری و نظرات</a>`
                : ''
            }
            ${
              isOwner
                ? `<a href="./paper-form.html?id=${paper.id}" class="pv-btn pv-btn-secondary pv-btn-sm">${pvIcon('note-pencil', 15)} ویرایش مقاله</a>`
                : ''
            }
          </div>
        </div>

        <h1 class="pv-page-title mb-1">${escapeHtml(paper.title)}</h1>
        <p class="text-sm text-muted mb-3">
          <strong>نویسندگان:</strong> ${escapeHtml(paper.authors)} &nbsp;|&nbsp;
          <strong>ثبت‌کننده (مالک):</strong> ${escapeHtml(owner?.full_name || '—')}
          ${paper.doi ? `&nbsp;|&nbsp; <strong>DOI:</strong> <span class="ltr-text mono-text">${escapeHtml(paper.doi)}</span> <button type="button" id="btn-copy-doi" class="pv-btn pv-btn-ghost pv-btn-sm" style="padding:0.1rem 0.45rem;font-size:0.74rem;" title="کپی شناسه DOI">کپی DOI</button>` : ''}
        </p>

        <div class="d-flex justify-between align-center flex-wrap gap-3" style="padding-top:0.85rem;border-top:1px solid var(--pv-border);">
          <div class="d-flex flex-wrap gap-2 align-center">
            ${
              paper.paper_url
                ? `<a href="${escapeHtml(paper.paper_url)}" target="_blank" rel="noopener noreferrer" class="pv-btn pv-btn-secondary pv-btn-sm">${pvIcon('link', 15)} لینک اصلی مقاله</a>`
                : ''
            }
            ${
              paper.file_name
                ? `<button type="button" class="pv-btn pv-btn-secondary pv-btn-sm" id="btn-view-pdf">${pvIcon('file-pdf', 15)} فایل PDF: ${escapeHtml(paper.file_name)} (${formatFileSize(paper.file_size_kb)})</button>`
                : '<span class="text-xs text-muted">فایل PDF بارگذاری نشده است</span>'
            }
          </div>

          ${
            user.role === ROLES.USER
              ? `
                <div class="d-flex align-center gap-2">
                  <label for="detail-status-select" class="text-sm fw-bold">وضعیت مطالعه شما:</label>
                  <select id="detail-status-select" class="pv-select" style="width:auto;min-width:155px;">
                    <option value="QUEUED" ${myStatus === 'QUEUED' ? 'selected' : ''}>در صف مطالعه</option>
                    <option value="READING" ${myStatus === 'READING' ? 'selected' : ''}>در حال مطالعه</option>
                    <option value="COMPLETED" ${myStatus === 'COMPLETED' ? 'selected' : ''}>تمام‌شده</option>
                  </select>
                  ${renderStatusBadge(myStatus)}
                </div>
              `
              : ''
          }
        </div>
      </div>
    `;

    const backBtn = document.getElementById('btn-back-to-results');
    if (backBtn) {
      const ref = typeof document !== 'undefined' ? (document.referrer || '') : '';
      if (ref && (ref.includes('papers.html') || ref.includes('search.html'))) {
        backBtn.setAttribute('href', ref);
      } else if (user.role === ROLES.ADMIN) {
        backBtn.setAttribute('href', '../admin/moderation.html');
      }
    }

    const copyDoiBtn = document.getElementById('btn-copy-doi');
    if (copyDoiBtn && paper.doi) {
      copyDoiBtn.addEventListener('click', async () => {
        try {
          if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(paper.doi);
          }
          copyDoiBtn.textContent = 'کپی شد ✓';
          Toast.success(`شناسه DOI (${paper.doi}) کپی شد.`);
          setTimeout(() => { copyDoiBtn.textContent = 'کپی DOI'; }, 1800);
        } catch {
          Toast.info(`شناسه DOI: ${paper.doi}`);
        }
      });
    }

    const favBtn = document.getElementById('btn-toggle-fav');
    if (favBtn) {
      favBtn.addEventListener('click', () => {
        const added = FavoriteService.toggle(user.id, paper.id);
        Toast.info(added ? 'مقاله به علاقه‌مندی‌ها اضافه شد.' : 'مقاله از علاقه‌مندی‌ها حذف شد.');
        renderHeader();
      });
    }

    const statusSel = document.getElementById('detail-status-select');
    if (statusSel) {
      statusSel.addEventListener('change', (e) => {
        const res = ReadingProgressService.updateStatus(user, paper.id, e.target.value);
        if (res.ok) {
          Toast.success('وضعیت مطالعه مستقل شما ذخیره شد (قانون BR-07).');
          renderHeader();
        } else {
          Toast.error(res.error);
        }
      });
    }

    const pdfBtn = document.getElementById('btn-view-pdf');
    if (pdfBtn) {
      pdfBtn.addEventListener('click', () => {
        if (pdfPreview && pdfPreview.dataUrl) {
          Modal.open({
            title: `پیش‌نمایش PDF — ${paper.file_name}`,
            bodyHtml: `<iframe src="${pdfPreview.dataUrl}" title="پیش‌نمایش فایل PDF" style="width:100%;height:62vh;border:1px solid var(--pv-border);border-radius:8px;"></iframe>`
          });
        } else {
          Modal.open({
            title: 'اطلاعات فایل PDF مقاله (داده‌های نمونه)',
            bodyHtml: `
              <p class="text-sm"><strong>نام فایل:</strong> <span class="ltr-text mono-text">${escapeHtml(paper.file_name)}</span></p>
              <p class="text-sm"><strong>حجم:</strong> ${formatFileSize(paper.file_size_kb)}</p>
              <p class="text-sm"><strong>مسیر شبیه‌سازی‌شده:</strong> <span class="ltr-text mono-text">${escapeHtml(paper.file_path)}</span></p>
              <div class="pv-alert pv-alert-info text-xs mb-0">
                <span>در فاز دوم (Frontend)، فایل‌های Seed صرفاً دارای فراداده هستند. اگر فایل PDF جدیدی (زیر ۱.۲ مگابایت) در فرم ویرایش یا ثبت بارگذاری کنید، پیش‌نمایش واقعی آن در همین پنجره نمایش داده می‌شود.</span>
              </div>
            `
          });
        }
      });
    }
  }

  function renderTopicsAndRelatedPapers() {
    const host = document.getElementById('paper-header-card');
    if (!host) return;
    let extra = document.getElementById('pv-paper-topics-related');
    if (!extra) {
      extra = document.createElement('div');
      extra.id = 'pv-paper-topics-related';
      extra.className = 'mt-3 pt-3';
      extra.style.borderTop = '1px solid var(--pv-border)';
      const cardBody = host.querySelector('.pv-card-body') || host;
      cardBody.appendChild(extra);
    }
    const relCats = (paper.related_category_ids || []).map((id) => CategoryService.getById(id)).filter(Boolean);
    const kws = Array.isArray(paper.keywords) ? paper.keywords : [];
    const relPapers = PaperService.getRelatedPapers(user, paper.id, 4);

    extra.innerHTML = `
      ${paper.abstract ? `<p class="text-sm text-muted mb-2"><strong>چکیده:</strong> ${escapeHtml(paper.abstract)}</p>` : ''}
      ${paper.venue ? `<div class="text-xs text-muted mb-2"><strong>منبع / نشریه:</strong> ${escapeHtml(paper.venue)}</div>` : ''}
      ${
        relCats.length > 0 || kws.length > 0
          ? `<div class="d-flex flex-wrap align-center gap-1 mb-3">
              ${relCats.map((c) => `<a href="./papers.html?category=${c.id}" class="pv-badge pv-badge-primary" style="text-decoration:none;">${escapeHtml(c.name)}</a>`).join('')}
              ${kws.map((kw) => `<a href="./search.html?q=${encodeURIComponent(kw)}" class="pv-badge pv-badge-neutral" style="text-decoration:none;">#${escapeHtml(kw)}</a>`).join('')}
            </div>`
          : ''
      }
      ${
        relPapers.length > 0
          ? `<div class="mt-2">
              <div class="text-xs fw-bold text-muted mb-2">مقالات مرتبط در همین حوزه علمی:</div>
              <div class="d-flex flex-wrap gap-2">
                ${relPapers
                  .map(
                    (rp) => `
                  <a href="./paper-detail.html?id=${rp.id}" class="pv-btn pv-btn-secondary pv-btn-sm" style="max-width:100%;">
                    ${pvIcon('book-open', 14)}
                    <span class="text-truncate" style="max-width:260px;">${escapeHtml(rp.title)}</span>
                  </a>
                `
                  )
                  .join('')}
              </div>
            </div>`
          : ''
      }
    `;
  }

  function renderSummary() {
    const summary = SummaryService.getByPaperId(paper.id);
    const metaEl = document.getElementById('summary-meta-line');
    const badgeEl = document.getElementById('summary-perm-badge');
    const bodyEl = document.getElementById('summary-section-body');

    badgeEl.textContent = canEditSummary ? 'قابل ویرایش (صاحب مقاله)' : 'فقط خواندنی (BR-05)';
    metaEl.textContent = summary
      ? `آخرین ویرایش: ${formatPersianDateTime(summary.updated_at)}`
      : 'هنوز خلاصه‌ای برای این مقاله ثبت نشده است.';

    if (canEditSummary) {
      bodyEl.innerHTML = `
        <form id="summary-form" novalidate>
          <div class="pv-form-group">
            <label for="summary-text" class="pv-label">متن خلاصه تحلیلی مقاله <span class="req">*</span></label>
            <textarea id="summary-text" class="pv-textarea" style="min-height:150px;" placeholder="مسئله، روش‌شناسی و جمع‌بندی علمی مقاله را بنویسید...">${escapeHtml(summary?.summary_text || '')}</textarea>
          </div>
          <div class="pv-form-group">
            <label for="summary-findings" class="pv-label">یافته‌های کلیدی (Key Findings)</label>
            <textarea id="summary-findings" class="pv-textarea" style="min-height:85px;" placeholder="نکات و نتایج برجسته مقاله...">${escapeHtml(summary?.key_findings || '')}</textarea>
          </div>
          <div class="d-flex justify-end">
            <button type="submit" class="pv-btn pv-btn-primary">${summary ? 'به‌روزرسانی خلاصه رسمی' : 'ثبت خلاصه رسمی'}</button>
          </div>
        </form>
      `;
      document.getElementById('summary-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const res = SummaryService.saveSummary(user, paper.id, {
          summaryText: document.getElementById('summary-text').value,
          keyFindings: document.getElementById('summary-findings').value
        });
        if (!res.ok) {
          Toast.error(res.error);
          return;
        }
        Toast.success(res.isNew ? 'خلاصه رسمی مقاله ثبت شد.' : 'خلاصه رسمی مقاله به‌روزرسانی شد.');
        renderSummary();
      });
    } else if (!summary) {
      bodyEl.innerHTML = renderEmptyState({
        icon: 'file-text',
        title: 'خلاصه‌ای ثبت نشده است',
        description: 'صاحب مقاله هنوز خلاصه رسمی این مقاله را وارد نکرده است.'
      });
    } else {
      bodyEl.innerHTML = `
        <div class="mb-3">
          <h3 class="text-sm fw-bold text-primary mb-1">متن خلاصه:</h3>
          <p style="white-space:pre-line;line-height:1.85;">${escapeHtml(summary.summary_text)}</p>
        </div>
        ${
          summary.key_findings
            ? `<div style="background:var(--pv-primary-soft);padding:0.9rem 1rem;border-radius:var(--pv-radius-md);">
                <h3 class="text-sm fw-bold text-primary mb-1">یافته‌های کلیدی:</h3>
                <p class="mb-0 text-sm" style="white-space:pre-line;">${escapeHtml(summary.key_findings)}</p>
              </div>`
            : ''
        }
      `;
    }
  }

  function renderAttachments() {
    const atts = SummaryService.getAttachmentsByPaperId(paper.id);
    const bodyEl = document.getElementById('attachments-section-body');

    const uploadHtml = canEditSummary
      ? `
        <div class="d-flex flex-wrap gap-2 align-center mb-3" style="padding-bottom:0.85rem;border-bottom:1px solid var(--pv-border);">
          <input type="file" id="att-file-input" accept=".pdf,.docx,.pptx,.png,.jpg,.jpeg" class="pv-input" style="max-width:320px;">
          <button type="button" id="att-upload-btn" class="pv-btn pv-btn-secondary pv-btn-sm">＋ بارگذاری ضمیمه (حداکثر ۱۰MB)</button>
        </div>
      `
      : '';

    const listHtml =
      atts.length === 0
        ? '<p class="text-sm text-muted mb-0">فایل ضمیمه‌ای برای این مقاله ثبت نشده است.</p>'
        : atts
            .map(
              (a) => `
              <div class="d-flex justify-between align-center flex-wrap gap-2" style="padding:0.65rem 0;border-bottom:1px solid var(--pv-border);">
                <div>
                  <div class="fw-bold text-sm ltr-text">${escapeHtml(a.file_name)}</div>
                  <div class="text-xs text-muted">${formatFileSize(a.file_size_kb)} • ثبت‌شده در ${formatPersianDateTime(a.uploaded_at)}</div>
                </div>
                <div class="d-flex gap-1">
                  <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-preview-att" data-id="${a.id}" data-name="${escapeHtml(a.file_name)}">مشاهده</button>
                  ${
                    canEditSummary
                      ? `<button type="button" class="pv-btn pv-btn-danger-outline pv-btn-sm btn-del-att" data-id="${a.id}">حذف</button>`
                      : ''
                  }
                </div>
              </div>
            `
            )
            .join('');

    bodyEl.innerHTML = uploadHtml + listHtml;

    const upBtn = document.getElementById('att-upload-btn');
    if (upBtn) {
      upBtn.addEventListener('click', async () => {
        const input = document.getElementById('att-file-input');
        const file = input.files[0];
        const res = await SummaryService.addAttachment(user, paper.id, file);
        if (!res.ok) {
          Toast.error(res.error);
          return;
        }
        if (res.previewNotice) Toast.warning(res.previewNotice);
        Toast.success('فایل ضمیمه با موفقیت بارگذاری شد.');
        renderAttachments();
      });
    }

    bodyEl.querySelectorAll('.btn-preview-att').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prev = StorageService.getFilePreview(`att_${btn.dataset.id}`);
        if (prev && prev.dataUrl && prev.type.startsWith('image/')) {
          Modal.open({
            title: btn.dataset.name,
            bodyHtml: `<img src="${prev.dataUrl}" alt="${escapeHtml(btn.dataset.name)}" style="max-height:60vh;margin:0 auto;">`
          });
        } else if (prev && prev.dataUrl) {
          Modal.open({
            title: btn.dataset.name,
            bodyHtml: `<p class="text-sm mb-3">فایل در حافظه مرورگر آماده دانلود است.</p><a href="${prev.dataUrl}" download="${escapeHtml(btn.dataset.name)}" class="pv-btn pv-btn-primary">دانلود فایل</a>`
          });
        } else {
          Toast.info(`فایل ضمیمه «${btn.dataset.name}» از داده‌های نمونه (Seed) است؛ در فاز ۳ لینک دانلود واقعی از سرور ارائه می‌شود.`);
        }
      });
    });

    bodyEl.querySelectorAll('.btn-del-att').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await Modal.confirm({
          title: 'حذف فایل ضمیمه',
          message: 'آیا از حذف این فایل ضمیمه مطمئن هستید؟',
          confirmText: 'حذف ضمیمه'
        });
        if (!ok) return;
        const res = SummaryService.deleteAttachment(user, Number(btn.dataset.id));
        if (res.ok) {
          Toast.success('فایل ضمیمه حذف شد.');
          renderAttachments();
        } else {
          Toast.error(res.error);
        }
      });
    });
  }

  function renderNotes() {
    const notesListEl = document.getElementById('private-notes-list');
    // BR-04 & BR-12: Admin does NOT see researchers' private notes
    if (user.role === ROLES.ADMIN) {
      document.getElementById('note-form').classList.add('hidden');
      notesListEl.innerHTML = `
        <div class="pv-alert pv-alert-info text-xs mb-0">
          <span>مطابق قوانین BR-04 و BR-12، مدیر سامانه به یادداشت‌های شخصی کاربران دسترسی ندارد.</span>
        </div>
      `;
      return;
    }

    const myNotes = PrivateNoteService.getMyNotesForPaper(user, paper.id);
    if (myNotes.length === 0) {
      notesListEl.innerHTML = renderEmptyState({
        icon: 'note-pencil',
        title: 'یادداشت شخصی ثبت نکرده‌اید',
        description: 'یادداشت‌های شما روی این مقاله فقط برای خودتان نمایش داده می‌شود.'
      });
      return;
    }

    notesListEl.innerHTML = myNotes
      .map(
        (n) => `
        <div class="pv-private-box mb-2">
          <div class="d-flex justify-between align-center mb-1">
            ${n.page_ref ? `<span class="pv-badge pv-badge-gold">${escapeHtml(n.page_ref)}</span>` : '<span class="text-xs text-muted">یادداشت عمومی صفحه</span>'}
            <span class="text-xs text-muted">${formatPersianDateTime(n.updated_at)}</span>
          </div>
          <p class="text-sm mb-2" style="white-space:pre-line;">${escapeHtml(n.note_body)}</p>
          <div class="d-flex justify-end gap-1">
            <button type="button" class="pv-btn pv-btn-ghost pv-btn-sm btn-edit-note" data-id="${n.id}">ویرایش</button>
            <button type="button" class="pv-btn pv-btn-danger-outline pv-btn-sm btn-del-note" data-id="${n.id}">حذف</button>
          </div>
        </div>
      `
      )
      .join('');

    notesListEl.querySelectorAll('.btn-edit-note').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = myNotes.find((x) => x.id === Number(btn.dataset.id));
        if (!target) return;
        Modal.open({
          title: 'ویرایش یادداشت شخصی',
          bodyHtml: `
            <div class="pv-form-group">
              <label for="edit-note-body" class="pv-label">متن یادداشت</label>
              <textarea id="edit-note-body" class="pv-textarea">${escapeHtml(target.note_body)}</textarea>
            </div>
            <div class="pv-form-group mb-0">
              <label for="edit-note-page" class="pv-label">شماره صفحه (اختیاری)</label>
              <input type="text" id="edit-note-page" class="pv-input" value="${escapeHtml(target.page_ref || '')}">
            </div>
          `,
          footerHtml: `
            <button type="button" class="pv-btn pv-btn-secondary" id="edit-note-cancel">انصراف</button>
            <button type="button" class="pv-btn pv-btn-primary" id="edit-note-save">ذخیره تغییرات</button>
          `,
          onMount(overlay) {
            overlay.querySelector('#edit-note-cancel').addEventListener('click', () => Modal.close());
            overlay.querySelector('#edit-note-save').addEventListener('click', () => {
              const res = PrivateNoteService.updateNote(user, target.id, {
                noteBody: overlay.querySelector('#edit-note-body').value,
                pageRef: overlay.querySelector('#edit-note-page').value
              });
              if (res.ok) {
                Toast.success('یادداشت شخصی ویرایش شد.');
                Modal.close();
                renderNotes();
              } else {
                Toast.error(res.error);
              }
            });
          }
        });
      });
    });

    notesListEl.querySelectorAll('.btn-del-note').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await Modal.confirm({
          title: 'حذف یادداشت شخصی',
          message: 'آیا از حذف این یادداشت شخصی مطمئن هستید؟',
          confirmText: 'حذف یادداشت'
        });
        if (!ok) return;
        const res = PrivateNoteService.deleteNote(user, Number(btn.dataset.id));
        if (res.ok) {
          Toast.success('یادداشت شخصی حذف شد.');
          renderNotes();
        } else {
          Toast.error(res.error);
        }
      });
    });
  }

  document.getElementById('note-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const bodyInput = document.getElementById('note-body');
    const pageInput = document.getElementById('note-page-ref');
    const res = PrivateNoteService.createNote(user, paper.id, {
      noteBody: bodyInput.value,
      pageRef: pageInput.value
    });
    if (!res.ok) {
      Toast.error(res.error);
      return;
    }
    bodyInput.value = '';
    pageInput.value = '';
    Toast.success('یادداشت خصوصی شما با موفقیت ذخیره شد.');
    renderNotes();
  });

  renderHeader();
  renderTopicsAndRelatedPapers();
  renderSummary();
  renderAttachments();
  renderNotes();
})();
