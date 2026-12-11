/**
 * Controller for Admin Page: مدیریت آیات و احادیث (چراغ راه دانش)
 * Supports adding Quran verses & Hadiths, editing Arabic/Persian text & exact source fields,
 * verification workflow (PENDING / APPROVED / REJECTED), activation toggle, ordering,
 * and selecting the featured Hero entry.
 */

import { StorageService } from '../core/storage.js';
import { AccessControl } from '../core/permissions.js';
import { ROLES } from '../config/constants.js';
import { WisdomService, WISDOM_STATUS } from '../services/wisdomService.js';
import { renderAppShell, renderEmptyState, Modal, Toast } from '../components/ui.js';
import { pvIcon } from '../components/icons.js';
import { escapeHtml, debounce } from '../utils/helpers.js';

(async function init() {
  await StorageService.init();
  const admin = AccessControl.requireAuth(ROLES.ADMIN);
  if (!admin) return;

  renderAppShell({
    user: admin,
    activeNav: 'admin-wisdom',
    breadcrumbs: [
      { label: 'پنل مدیریت', href: './dashboard.html' },
      { label: 'مدیریت آیات و احادیث' }
    ]
  });

  const searchEl = document.getElementById('wisdom-search');
  const typeEl = document.getElementById('wisdom-type-filter');
  const statusEl = document.getElementById('wisdom-status-filter');
  const statsEl = document.getElementById('wisdom-stats');
  const listEl = document.getElementById('wisdom-list-container');

  const state = { search: '', type: '', status: '' };

  function statusBadge(st) {
    if (st === WISDOM_STATUS.APPROVED) return '<span class="pv-badge pv-badge-completed">تأییدشده</span>';
    if (st === WISDOM_STATUS.REJECTED) return '<span class="pv-badge pv-badge-danger">ردشده</span>';
    return '<span class="pv-badge pv-badge-queued">در انتظار بررسی</span>';
  }

  function renderHeroPreviewMarkup(q) {
    const isH = q.type === 'HADITH';
    return `
      <div class="pv-wisdom-card" style="padding:1.1rem 1.25rem;">
        <div class="pv-wisdom-header" style="margin-bottom:0.65rem;padding-bottom:0.5rem;">
          <div class="pv-wisdom-title-group">
            <span style="color:#E6C987;display:inline-flex;">${pvIcon('sparkle', 16)}</span>
            <strong class="pv-wisdom-heading">پیش‌نمایش کارت «چراغ راه دانش»</strong>
            <span class="pv-wisdom-type-pill">${isH ? 'حدیث علمی' : escapeHtml(`آیه قرآن کریم • ${q.title || 'بدون عنوان'}`)}</span>
          </div>
        </div>
        <div class="pv-wisdom-arabic" lang="ar" dir="rtl" style="font-size:1.25rem;">«${escapeHtml(q.arabic_text || '—')}»</div>
        ${!isH && q.translation_fa ? `<div class="pv-wisdom-translation" style="font-size:0.88rem;">«${escapeHtml(q.translation_fa)}»</div>` : ''}
        <div class="pv-wisdom-footer">
          <div class="pv-wisdom-source">منبع: ${escapeHtml(q.source_citation || '— (منبع وارد نشده)')}</div>
        </div>
      </div>
    `;
  }

  function openPreviewModal(q) {
    Modal.open({
      title: `پیش‌نمایش قبل از انتشار — ${q.title || 'محتوای علمی'}`,
      bodyHtml: renderHeroPreviewMarkup(q),
      footerHtml: '<button type="button" class="pv-btn pv-btn-primary" id="wq-prev-close">بستن پیش‌نمایش</button>',
      onMount(overlay) {
        overlay.querySelector('#wq-prev-close').addEventListener('click', () => Modal.close());
      }
    });
  }

  function openQuoteModal(existing = null, defaultType = 'QURAN') {
    const isEdit = Boolean(existing);
    const q = existing || {
      type: defaultType,
      title: '',
      arabic_text: '',
      translation_fa: '',
      source_type: defaultType === 'QURAN' ? 'قرآن کریم' : 'کتاب روایی',
      book_name: defaultType === 'QURAN' ? 'قرآن کریم' : '',
      author: '',
      volume: '',
      page_or_number: '',
      source_citation: '',
      narrator_note: '',
      verification_status: WISDOM_STATUS.PENDING,
      is_active: false,
      is_featured: false,
      display_order: WisdomService.getAll().length + 1
    };

    Modal.open({
      title: isEdit ? `ویرایش «${q.title}»` : defaultType === 'QURAN' ? 'افزودن آیه قرآن کریم' : 'افزودن حدیث معتبر علمی',
      bodyHtml: `
        <div class="row g-2">
          <div class="col-md-4">
            <div class="pv-form-group">
              <label class="pv-label" for="wq-type">نوع محتوا</label>
              <select id="wq-type" class="pv-select">
                <option value="QURAN" ${q.type === 'QURAN' ? 'selected' : ''}>آیه قرآن کریم</option>
                <option value="HADITH" ${q.type === 'HADITH' ? 'selected' : ''}>حدیث علمی</option>
              </select>
            </div>
          </div>
          <div class="col-md-5">
            <div class="pv-form-group">
              <label class="pv-label" for="wq-title">عنوان کوتاه <span class="req">*</span></label>
              <input type="text" id="wq-title" class="pv-input" value="${escapeHtml(q.title)}" placeholder="مثال: درخواست افزایش دانش">
            </div>
          </div>
          <div class="col-md-3">
            <div class="pv-form-group">
              <label class="pv-label" for="wq-order">ترتیب نمایش</label>
              <input type="number" id="wq-order" class="pv-input ltr-text" min="1" value="${q.display_order || 1}">
            </div>
          </div>
        </div>

        <div class="pv-form-group">
          <label class="pv-label" for="wq-arabic">متن عربی دقیق (بدون تحریف) <span class="req">*</span></label>
          <textarea id="wq-arabic" class="pv-textarea" rows="2" lang="ar" dir="rtl" style="font-family:'Amiri','Vazirmatn',serif;font-size:1.15rem;" placeholder="وَقُل رَّبِّ زِدْنِي عِلْمًا">${escapeHtml(q.arabic_text)}</textarea>
        </div>

        <div class="pv-form-group" id="wq-trans-group">
          <label class="pv-label" for="wq-trans">ترجمه فارسی روان (برای آیات قرآن الزامی؛ برای حدیث نمایش داده نمی‌شود)</label>
          <textarea id="wq-trans" class="pv-textarea" rows="2" placeholder="ترجمه دقیق فارسی آیه...">${escapeHtml(q.translation_fa || '')}</textarea>
        </div>

        <div class="row g-2">
          <div class="col-md-4">
            <div class="pv-form-group">
              <label class="pv-label" for="wq-surah">نام سوره (آیات قرآن)</label>
              <input type="text" id="wq-surah" class="pv-input" value="${escapeHtml(q.surah_name || '')}" placeholder="مثال: طه">
            </div>
          </div>
          <div class="col-md-4">
            <div class="pv-form-group">
              <label class="pv-label" for="wq-ayah">شماره / بازه آیه</label>
              <input type="text" id="wq-ayah" class="pv-input" value="${escapeHtml(q.ayah_range || '')}" placeholder="مثال: ۱۱۴ یا ۱–۵">
            </div>
          </div>
          <div class="col-md-4">
            <div class="pv-form-group">
              <label class="pv-label" for="wq-trans-src">مرجع ترجمه</label>
              <input type="text" id="wq-trans-src" class="pv-input" value="${escapeHtml(q.translation_source || '')}" placeholder="ترجمه فارسی معیار">
            </div>
          </div>
        </div>

        <div class="row g-2">
          <div class="col-md-4">
            <div class="pv-form-group">
              <label class="pv-label" for="wq-src-type">نوع منبع</label>
              <input type="text" id="wq-src-type" class="pv-input" value="${escapeHtml(q.source_type || '')}" placeholder="قرآن کریم / کتاب روایی">
            </div>
          </div>
          <div class="col-md-4">
            <div class="pv-form-group">
              <label class="pv-label" for="wq-book">نام کتاب / مرجع <span class="req">*</span></label>
              <input type="text" id="wq-book" class="pv-input" value="${escapeHtml(q.book_name || '')}" placeholder="قرآن کریم یا الکافی">
            </div>
          </div>
          <div class="col-md-4">
            <div class="pv-form-group">
              <label class="pv-label" for="wq-author">نام مؤلف / گردآورنده</label>
              <input type="text" id="wq-author" class="pv-input" value="${escapeHtml(q.author || '')}" placeholder="مثال: شیخ کلینی">
            </div>
          </div>
        </div>

        <div class="row g-2">
          <div class="col-md-4">
            <div class="pv-form-group">
              <label class="pv-label" for="wq-volume">جلد</label>
              <input type="text" id="wq-volume" class="pv-input" value="${escapeHtml(q.volume || '')}" placeholder="مثال: جلد ۱">
            </div>
          </div>
          <div class="col-md-8">
            <div class="pv-form-group">
              <label class="pv-label" for="wq-page">سوره و آیه / صفحه و شماره حدیث</label>
              <input type="text" id="wq-page" class="pv-input" value="${escapeHtml(q.page_or_number || '')}" placeholder="مثال: صفحه ۳۴، کتاب فضل العلم، روایت اول">
            </div>
          </div>
        </div>

        <div class="pv-form-group">
          <label class="pv-label" for="wq-citation">متن کامل منبع نمایشی <span class="req">*</span></label>
          <input type="text" id="wq-citation" class="pv-input" value="${escapeHtml(q.source_citation || '')}" placeholder="مثال: قرآن کریم، سوره طه، آیه ۱۱۴">
        </div>

        <div class="pv-form-group">
          <label class="pv-label" for="wq-note">یادداشت توضیحی / استنادی (اختیاری)</label>
          <input type="text" id="wq-note" class="pv-input" value="${escapeHtml(q.narrator_note || '')}" placeholder="مثلاً: بخشی از روایت طولانی‌تر بدون برچسب‌گذاری سندی غیرمستند">
        </div>

        <div class="row g-2 align-center">
          <div class="col-md-5">
            <div class="pv-form-group mb-0">
              <label class="pv-label" for="wq-status">وضعیت بررسی و تأیید</label>
              <select id="wq-status" class="pv-select">
                <option value="PENDING" ${q.verification_status === 'PENDING' ? 'selected' : ''}>در انتظار بررسی</option>
                <option value="APPROVED" ${q.verification_status === 'APPROVED' ? 'selected' : ''}>تأییدشده (قابل انتشار)</option>
                <option value="REJECTED" ${q.verification_status === 'REJECTED' ? 'selected' : ''}>ردشده</option>
              </select>
            </div>
          </div>
          <div class="col-md-7 d-flex flex-wrap gap-3 pt-3">
            <label class="d-flex align-center gap-2 text-xs mb-0" style="cursor:pointer;">
              <input type="checkbox" id="wq-active" ${q.is_active ? 'checked' : ''} style="accent-color:var(--pv-primary);width:15px;height:15px;">
              <span>فعال در نمایش عمومی</span>
            </label>
            <label class="d-flex align-center gap-2 text-xs mb-0" style="cursor:pointer;">
              <input type="checkbox" id="wq-featured" ${q.is_featured ? 'checked' : ''} style="accent-color:var(--pv-primary);width:15px;height:15px;">
              <span>محتوای ویژه سربرگ اصلی</span>
            </label>
          </div>
        </div>
        <div id="wq-live-preview-slot" class="mt-3 hidden"></div>
      `,
      footerHtml: `
        <button type="button" class="pv-btn pv-btn-outline" id="wq-preview-btn">${pvIcon('eye', 15)} پیش‌نمایش قبل از انتشار</button>
        <button type="button" class="pv-btn pv-btn-secondary" id="wq-cancel">انصراف</button>
        <button type="button" class="pv-btn pv-btn-primary" id="wq-save">${isEdit ? 'ذخیره تغییرات' : 'ثبت محتوا'}</button>
      `,
      onMount(overlay) {
        const readFormPayload = () => ({
          type: overlay.querySelector('#wq-type').value,
          title: overlay.querySelector('#wq-title').value,
          display_order: Number(overlay.querySelector('#wq-order').value) || 1,
          arabic_text: overlay.querySelector('#wq-arabic').value,
          translation_fa: overlay.querySelector('#wq-trans').value,
          surah_name: overlay.querySelector('#wq-surah').value,
          ayah_range: overlay.querySelector('#wq-ayah').value,
          translation_source: overlay.querySelector('#wq-trans-src').value,
          source_type: overlay.querySelector('#wq-src-type').value,
          book_name: overlay.querySelector('#wq-book').value,
          author: overlay.querySelector('#wq-author').value,
          volume: overlay.querySelector('#wq-volume').value,
          page_or_number: overlay.querySelector('#wq-page').value,
          source_citation: overlay.querySelector('#wq-citation').value,
          narrator_note: overlay.querySelector('#wq-note').value,
          verification_status: overlay.querySelector('#wq-status').value,
          is_active: overlay.querySelector('#wq-active').checked,
          is_featured: overlay.querySelector('#wq-featured').checked
        });
        overlay.querySelector('#wq-preview-btn').addEventListener('click', () => {
          const slot = overlay.querySelector('#wq-live-preview-slot');
          slot.innerHTML = renderHeroPreviewMarkup(readFormPayload());
          slot.classList.remove('hidden');
        });
        overlay.querySelector('#wq-cancel').addEventListener('click', () => Modal.close());
        overlay.querySelector('#wq-save').addEventListener('click', () => {
          const payload = readFormPayload();
          const res = isEdit
            ? WisdomService.update(admin, q.id, payload)
            : WisdomService.create(admin, payload);
          if (!res.ok) {
            Toast.error(res.error);
            return;
          }
          Modal.close();
          Toast.success(isEdit ? 'محتوا با موفقیت به‌روزرسانی شد.' : 'محتوای جدید با موفقیت ثبت شد.');
          render();
        });
      }
    });
  }

  function render() {
    const all = WisdomService.getAll();
    const publicList = WisdomService.getPublicQuotes();
    const pendingCount = all.filter((q) => q.verification_status === WISDOM_STATUS.PENDING).length;
    const featured = all.find((q) => q.is_featured && q.is_active);

    statsEl.innerHTML = `
      <div class="pv-stat-card"><div class="pv-stat-icon primary">${pvIcon('book-open', 22)}</div><div><div class="pv-stat-value">${all.length}</div><div class="pv-stat-label">کل رکوردهای ثبت‌شده</div></div></div>
      <div class="pv-stat-card"><div class="pv-stat-icon completed">${pvIcon('check-circle', 22)}</div><div><div class="pv-stat-value">${publicList.length}</div><div class="pv-stat-label">تأییدشده و فعال در صفحه اصلی</div></div></div>
      <div class="pv-stat-card"><div class="pv-stat-icon queued">${pvIcon('clock', 22)}</div><div><div class="pv-stat-value">${pendingCount}</div><div class="pv-stat-label">در انتظار بررسی سند</div></div></div>
      <div class="pv-stat-card"><div class="pv-stat-icon gold">${pvIcon('star-fill', 22)}</div><div><div class="pv-stat-value text-sm" style="font-size:0.95rem;">${escapeHtml(featured ? featured.title : 'انتخاب نشده')}</div><div class="pv-stat-label">محتوای ویژه سربرگ اصلی</div></div></div>
    `;

    const filtered = WisdomService.getAll(state);
    if (filtered.length === 0) {
      listEl.innerHTML = renderEmptyState({
        icon: 'book-open',
        title: 'محتوایی با این فیلتر یافت نشد',
        description: 'فیلترها را پاک کنید یا آیه/حدیث معتبر جدید اضافه نمایید.'
      });
      return;
    }

    listEl.innerHTML = `
      <div class="d-flex flex-column gap-3">
        ${filtered
          .map(
            (q) => `
          <article class="pv-card" style="border-right:4px solid ${q.is_featured ? '#C8A45D' : q.type === 'QURAN' ? 'var(--pv-primary)' : 'var(--pv-info)'};">
            <div class="pv-card-body">
              <div class="d-flex justify-between align-center flex-wrap gap-2 mb-2">
                <div class="d-flex align-center flex-wrap gap-2">
                  <span class="pv-badge ${q.type === 'QURAN' ? 'pv-badge-primary' : 'pv-badge-gold'}">${q.type === 'QURAN' ? 'آیه قرآن کریم' : 'حدیث علمی'}</span>
                  <strong class="text-sm">${escapeHtml(q.title)}</strong>
                  ${statusBadge(q.verification_status)}
                  ${q.is_active ? '<span class="pv-badge pv-badge-completed">فعال</span>' : '<span class="pv-badge pv-badge-muted">غیرفعال</span>'}
                  ${q.is_featured ? '<span class="pv-badge pv-badge-gold">★ ویژه سربرگ اصلی</span>' : ''}
                  <span class="text-xs text-muted">ترتیب: ${q.display_order}</span>
                </div>
                <div class="d-flex flex-wrap gap-1">
                  ${
                    q.verification_status !== WISDOM_STATUS.APPROVED
                      ? `<button type="button" class="pv-btn pv-btn-primary pv-btn-sm btn-wq-approve" data-id="${q.id}">تأیید و انتشار</button>`
                      : ''
                  }
                  ${
                    q.verification_status === WISDOM_STATUS.APPROVED && q.is_active && !q.is_featured
                      ? `<button type="button" class="pv-btn pv-btn-gold pv-btn-sm btn-wq-feature" data-id="${q.id}">ویژه سربرگ</button>`
                      : ''
                  }
                  <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-wq-toggle" data-id="${q.id}">${q.is_active ? 'غیرفعال‌سازی' : 'فعال‌سازی'}</button>
                  <button type="button" class="pv-btn pv-btn-outline pv-btn-sm btn-wq-preview" data-id="${q.id}">پیش‌نمایش</button>
                  <button type="button" class="pv-btn pv-btn-secondary pv-btn-sm btn-wq-edit" data-id="${q.id}">ویرایش</button>
                  <button type="button" class="pv-btn pv-btn-danger pv-btn-sm btn-wq-del" data-id="${q.id}">حذف</button>
                </div>
              </div>
              <div lang="ar" dir="rtl" style="font-family:'Amiri','Vazirmatn',serif;font-size:1.25rem;line-height:2;color:var(--pv-heading-color);margin-bottom:0.35rem;">
                «${escapeHtml(q.arabic_text)}»
              </div>
              ${q.type === 'QURAN' && q.translation_fa ? `<p class="text-sm mb-2">${escapeHtml(q.translation_fa)}</p>` : ''}
              <div class="text-xs text-muted">
                <strong>منبع:</strong> ${escapeHtml(q.source_citation || '— (منبع ثبت نشده؛ غیرقابل انتشار)')}
                ${q.narrator_note ? `<div class="mt-1">${escapeHtml(q.narrator_note)}</div>` : ''}
              </div>
            </div>
          </article>
        `
          )
          .join('')}
      </div>
    `;

    listEl.querySelectorAll('.btn-wq-preview').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = WisdomService.getById(Number(btn.dataset.id));
        if (item) openPreviewModal(item);
      });
    });

    listEl.querySelectorAll('.btn-wq-edit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = WisdomService.getById(Number(btn.dataset.id));
        if (item) openQuoteModal(item, item.type);
      });
    });

    listEl.querySelectorAll('.btn-wq-approve').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = WisdomService.setVerificationStatus(admin, Number(btn.dataset.id), WISDOM_STATUS.APPROVED);
        if (!res.ok) return Toast.error(res.error);
        Toast.success('محتوا پس از بررسی منبع تأیید و فعال شد.');
        render();
      });
    });

    listEl.querySelectorAll('.btn-wq-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = WisdomService.toggleActive(admin, Number(btn.dataset.id));
        if (!res.ok) return Toast.error(res.error);
        Toast.info(res.quote.is_active ? 'محتوا فعال شد.' : 'محتوا غیرفعال شد.');
        render();
      });
    });

    listEl.querySelectorAll('.btn-wq-feature').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = WisdomService.setFeatured(admin, Number(btn.dataset.id));
        if (!res.ok) return Toast.error(res.error);
        Toast.success('به‌عنوان محتوای ویژه سربرگ صفحه اصلی انتخاب شد.');
        render();
      });
    });

    listEl.querySelectorAll('.btn-wq-del').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const ok = await Modal.confirm({
          title: 'حذف محتوا',
          message: 'آیا از حذف این آیه/حدیث مطمئن هستید؟',
          confirmText: 'حذف',
          danger: true
        });
        if (!ok) return;
        const res = WisdomService.delete(admin, Number(btn.dataset.id));
        if (!res.ok) return Toast.error(res.error);
        Toast.success('محتوا حذف شد.');
        render();
      });
    });
  }

  document.getElementById('btn-add-quran').addEventListener('click', () => openQuoteModal(null, 'QURAN'));
  document.getElementById('btn-add-hadith').addEventListener('click', () => openQuoteModal(null, 'HADITH'));

  searchEl.addEventListener(
    'input',
    debounce((e) => {
      state.search = e.target.value;
      render();
    }, 180)
  );
  typeEl.addEventListener('change', (e) => {
    state.type = e.target.value;
    render();
  });
  statusEl.addEventListener('change', (e) => {
    state.status = e.target.value;
    render();
  });

  render();
})();
