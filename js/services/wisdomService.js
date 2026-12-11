/**
 * PEYVAND WisdomService — Authentic Quranic Verses & Hadiths Management
 * Strict publication rule:
 * - Only APPROVED, active entries with complete Arabic text, Persian translation,
 *   and explicit verified source_citation can ever appear on the public Hero section.
 * - Unapproved, incomplete, or sourceless entries are strictly filtered out.
 */

import { DataRepository } from '../core/storage.js';
import { PermissionService } from '../core/permissions.js';
import { normalizeText } from '../utils/helpers.js';

export const WISDOM_STATUS = Object.freeze({
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED'
});

function buildCitation(data) {
  const explicit = (data.source_citation || '').trim();
  if (explicit) return explicit;
  const parts = [data.book_name, data.author, data.volume, data.page_or_number]
    .map((p) => (p || '').trim())
    .filter(Boolean);
  return parts.join('، ');
}

export const WisdomService = {
  canManage(user) {
    return Boolean(user && PermissionService.canAccessAdminPanel(user));
  },

  /**
   * Public Hero feed — NEVER returns unapproved, inactive, incomplete, or sourceless entries.
   */
  getPublicQuotes() {
    return DataRepository.getAll('wisdomQuotes')
      .filter(
        (q) =>
          q.is_active === true &&
          q.verification_status === WISDOM_STATUS.APPROVED &&
          Boolean((q.arabic_text || '').trim()) &&
          Boolean((q.translation_fa || '').trim()) &&
          Boolean((q.source_citation || '').trim())
      )
      .sort((a, b) => {
        if (Boolean(b.is_featured) !== Boolean(a.is_featured)) {
          return b.is_featured ? 1 : -1;
        }
        return (Number(a.display_order) || 999) - (Number(b.display_order) || 999) || a.id - b.id;
      });
  },

  getAll({ type = '', status = '', search = '' } = {}) {
    let list = DataRepository.getAll('wisdomQuotes');
    if (type) list = list.filter((q) => q.type === type);
    if (status) list = list.filter((q) => q.verification_status === status);
    if (search && search.trim()) {
      const nq = normalizeText(search);
      list = list.filter((q) =>
        normalizeText(
          `${q.title} ${q.arabic_text} ${q.translation_fa} ${q.source_citation} ${q.book_name} ${q.author}`
        ).includes(nq)
      );
    }
    return list.sort((a, b) => (Number(a.display_order) || 999) - (Number(b.display_order) || 999) || a.id - b.id);
  },

  getById(id) {
    return DataRepository.getById('wisdomQuotes', id);
  },

  validatePayload(payload, { requireApprovalReady = false } = {}) {
    const type = payload.type === 'HADITH' ? 'HADITH' : 'QURAN';
    const title = (payload.title || '').trim();
    const arabic = (payload.arabic_text || '').trim();
    const translation = (payload.translation_fa || '').trim();
    const citation = buildCitation(payload);
    const bookName = (payload.book_name || (type === 'QURAN' ? 'قرآن کریم' : '')).trim();

    if (title.length < 2) return { ok: false, error: 'عنوان محتوا باید حداقل ۲ کاراکتر باشد.' };
    if (arabic.length < 4) return { ok: false, error: 'متن عربی معتبر الزامی است.' };
    if (translation.length < 4) return { ok: false, error: 'ترجمه فارسی خوانا الزامی است.' };

    if (requireApprovalReady || payload.verification_status === WISDOM_STATUS.APPROVED || payload.is_active) {
      if (!citation || citation.length < 5) {
        return { ok: false, error: 'انتشار یا تأیید محتوا بدون ذکر منبع دقیق و معتبر مجاز نیست.' };
      }
      if (type === 'HADITH' && !bookName) {
        return { ok: false, error: 'برای حدیث، ثبت نام کتاب منبع (مانند الکافی) پیش از تأیید الزامی است.' };
      }
    }
    return { ok: true, citation, bookName, type };
  },

  create(adminUser, payload = {}) {
    if (!this.canManage(adminUser)) {
      return { ok: false, error: 'فقط مدیر سامانه مجاز به افزودن آیات و احادیث است.' };
    }
    const status = payload.verification_status || WISDOM_STATUS.PENDING;
    const isActive = status === WISDOM_STATUS.APPROVED ? Boolean(payload.is_active !== false) : false;
    const check = this.validatePayload(
      { ...payload, verification_status: status, is_active: isActive },
      { requireApprovalReady: status === WISDOM_STATUS.APPROVED }
    );
    if (!check.ok) return check;

    const now = new Date().toISOString();
    const all = DataRepository.getAll('wisdomQuotes');
    if (payload.is_featured && status === WISDOM_STATUS.APPROVED) {
      all.forEach((q) => {
        if (q.is_featured) DataRepository.update('wisdomQuotes', q.id, { is_featured: false });
      });
    }

    const created = DataRepository.insert('wisdomQuotes', {
      type: check.type,
      title: payload.title.trim(),
      arabic_text: payload.arabic_text.trim(),
      translation_fa: payload.translation_fa.trim(),
      source_type: (payload.source_type || (check.type === 'QURAN' ? 'قرآن کریم' : 'کتاب روایی')).trim(),
      book_name: check.bookName,
      author: (payload.author || '').trim(),
      volume: (payload.volume || '').trim(),
      page_or_number: (payload.page_or_number || '').trim(),
      source_citation: check.citation,
      narrator_note: (payload.narrator_note || '').trim(),
      verification_status: status,
      is_active: isActive,
      is_featured: Boolean(payload.is_featured && status === WISDOM_STATUS.APPROVED),
      display_order: Number(payload.display_order) || all.length + 1,
      created_by: adminUser.id,
      created_at: now,
      updated_at: now
    });

    DataRepository.logActivity(
      adminUser.id,
      'WISDOM_CREATED',
      'WisdomQuote',
      created.id,
      `ثبت ${created.type === 'QURAN' ? 'آیه' : 'حدیث'} «${created.title}» (${created.verification_status})`
    );
    return { ok: true, quote: created };
  },

  update(adminUser, id, payload = {}) {
    if (!this.canManage(adminUser)) {
      return { ok: false, error: 'فقط مدیر سامانه مجاز به ویرایش آیات و احادیث است.' };
    }
    const existing = this.getById(id);
    if (!existing) return { ok: false, error: 'محتوای مورد نظر یافت نشد.' };

    const merged = { ...existing, ...payload };
    const status = merged.verification_status || WISDOM_STATUS.PENDING;
    const isActive = status === WISDOM_STATUS.APPROVED ? Boolean(merged.is_active) : false;

    const check = this.validatePayload(
      { ...merged, verification_status: status, is_active: isActive },
      { requireApprovalReady: status === WISDOM_STATUS.APPROVED }
    );
    if (!check.ok) return check;

    if (merged.is_featured && status === WISDOM_STATUS.APPROVED) {
      DataRepository.getAll('wisdomQuotes').forEach((q) => {
        if (Number(q.id) !== Number(id) && q.is_featured) {
          DataRepository.update('wisdomQuotes', q.id, { is_featured: false });
        }
      });
    }

    const updated = DataRepository.update('wisdomQuotes', id, {
      type: check.type,
      title: merged.title.trim(),
      arabic_text: merged.arabic_text.trim(),
      translation_fa: merged.translation_fa.trim(),
      source_type: (merged.source_type || (check.type === 'QURAN' ? 'قرآن کریم' : 'کتاب روایی')).trim(),
      book_name: check.bookName,
      author: (merged.author || '').trim(),
      volume: (merged.volume || '').trim(),
      page_or_number: (merged.page_or_number || '').trim(),
      source_citation: check.citation,
      narrator_note: (merged.narrator_note || '').trim(),
      verification_status: status,
      is_active: isActive,
      is_featured: Boolean(merged.is_featured && status === WISDOM_STATUS.APPROVED),
      display_order: Number(merged.display_order) || existing.display_order || 1,
      updated_at: new Date().toISOString()
    });

    DataRepository.logActivity(adminUser.id, 'WISDOM_UPDATED', 'WisdomQuote', updated.id, `ویرایش «${updated.title}»`);
    return { ok: true, quote: updated };
  },

  setVerificationStatus(adminUser, id, nextStatus) {
    if (!this.canManage(adminUser)) {
      return { ok: false, error: 'فقط مدیر سامانه مجاز به تغییر وضعیت تأیید است.' };
    }
    const existing = this.getById(id);
    if (!existing) return { ok: false, error: 'محتوای مورد نظر یافت نشد.' };

    if (nextStatus === WISDOM_STATUS.APPROVED) {
      const check = this.validatePayload(existing, { requireApprovalReady: true });
      if (!check.ok) return check;
    }

    const updated = DataRepository.update('wisdomQuotes', id, {
      verification_status: nextStatus,
      is_active: nextStatus === WISDOM_STATUS.APPROVED ? true : false,
      is_featured: nextStatus === WISDOM_STATUS.APPROVED ? existing.is_featured : false,
      updated_at: new Date().toISOString()
    });
    return { ok: true, quote: updated };
  },

  toggleActive(adminUser, id) {
    if (!this.canManage(adminUser)) {
      return { ok: false, error: 'فقط مدیر سامانه مجاز به تغییر وضعیت نمایش است.' };
    }
    const existing = this.getById(id);
    if (!existing) return { ok: false, error: 'محتوای مورد نظر یافت نشد.' };
    if (!existing.is_active && existing.verification_status !== WISDOM_STATUS.APPROVED) {
      return { ok: false, error: 'محتوای تأییدنشده را نمی‌توان فعال کرد. ابتدا منبع را بررسی و تأیید کنید.' };
    }
    const updated = DataRepository.update('wisdomQuotes', id, {
      is_active: !existing.is_active,
      updated_at: new Date().toISOString()
    });
    return { ok: true, quote: updated };
  },

  setFeatured(adminUser, id) {
    if (!this.canManage(adminUser)) {
      return { ok: false, error: 'فقط مدیر سامانه مجاز به انتخاب محتوای ویژه است.' };
    }
    const existing = this.getById(id);
    if (!existing) return { ok: false, error: 'محتوای مورد نظر یافت نشد.' };
    if (existing.verification_status !== WISDOM_STATUS.APPROVED || !existing.is_active) {
      return { ok: false, error: 'فقط محتوای تأییدشده و فعال می‌تواند به‌عنوان ویژه صفحه اصلی انتخاب شود.' };
    }
    DataRepository.getAll('wisdomQuotes').forEach((q) => {
      if (q.is_featured) DataRepository.update('wisdomQuotes', q.id, { is_featured: false });
    });
    const updated = DataRepository.update('wisdomQuotes', id, {
      is_featured: true,
      updated_at: new Date().toISOString()
    });
    return { ok: true, quote: updated };
  },

  delete(adminUser, id) {
    if (!this.canManage(adminUser)) {
      return { ok: false, error: 'فقط مدیر سامانه مجاز به حذف محتوا است.' };
    }
    const existing = this.getById(id);
    if (!existing) return { ok: false, error: 'محتوای مورد نظر یافت نشد.' };
    DataRepository.remove('wisdomQuotes', id);
    DataRepository.logActivity(adminUser.id, 'WISDOM_DELETED', 'WisdomQuote', id, `حذف «${existing.title}»`);
    return { ok: true };
  }
};
