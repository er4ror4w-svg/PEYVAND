/**
 * PEYVAND PaperService & CategoryService (FR-03, FR-04, FR-05, FR-10)
 * Enforces BR-01 (ownership), BR-02 (per-owner DOI/title deduplication),
 * BR-10 (cascade delete), BR-12 (admin rules), BR-14 (file/URL requirement).
 */

import { READING_STATUS, ROLES } from '../config/constants.js';
import { DataRepository, StorageService } from '../core/storage.js';
import { PermissionService } from '../core/permissions.js';
import { normalizeDoi, normalizeText, slugify } from '../utils/helpers.js';
import { isValidDoi, isValidUrl, isValidYear } from '../utils/validation.js';

export const CategoryService = {
  getAll({ activeOnly = false, search = '' } = {}) {
    let cats = DataRepository.getAll('categories');
    if (activeOnly) cats = cats.filter((c) => c.is_active);
    if (search.trim()) {
      const q = normalizeText(search);
      cats = cats.filter(
        (c) => normalizeText(c.name).includes(q) || normalizeText(c.description).includes(q)
      );
    }
    return cats;
  },

  getById(id) {
    return DataRepository.getById('categories', id);
  },

  createCategory(adminUser, { name, description }) {
    if (!PermissionService.isAdmin(adminUser)) {
      return { ok: false, error: 'فقط مدیر سامانه مجاز به ایجاد دسته‌بندی است.' };
    }
    const cleanName = (name || '').trim();
    if (cleanName.length < 2) {
      return { ok: false, error: 'نام دسته‌بندی باید حداقل ۲ کاراکتر باشد.' };
    }
    const exists = DataRepository.getAll('categories').some(
      (c) => normalizeText(c.name) === normalizeText(cleanName)
    );
    if (exists) {
      return { ok: false, error: 'این دسته‌بندی قبلاً ثبت شده است (قید یکتایی نام دسته‌بندی).' };
    }

    const cat = DataRepository.insert('categories', {
      name: cleanName,
      slug: slugify(cleanName) || `cat-${Date.now()}`,
      description: (description || '').trim(),
      is_active: true,
      created_by: adminUser.id,
      created_at: new Date().toISOString()
    });
    DataRepository.logActivity(adminUser.id, 'CATEGORY_CREATED', 'Category', cat.id, `ایجاد دسته‌بندی «${cleanName}»`);
    return { ok: true, category: cat };
  },

  updateCategory(adminUser, categoryId, { name, description }) {
    if (!PermissionService.isAdmin(adminUser)) {
      return { ok: false, error: 'شما مجوز ویرایش دسته‌بندی را ندارید.' };
    }
    const cleanName = (name || '').trim();
    if (cleanName.length < 2) {
      return { ok: false, error: 'نام دسته‌بندی باید حداقل ۲ کاراکتر باشد.' };
    }
    const duplicate = DataRepository.getAll('categories').some(
      (c) => c.id !== Number(categoryId) && normalizeText(c.name) === normalizeText(cleanName)
    );
    if (duplicate) {
      return { ok: false, error: 'دسته‌بندی دیگری با این نام وجود دارد.' };
    }
    const updated = DataRepository.update('categories', categoryId, {
      name: cleanName,
      slug: slugify(cleanName) || `cat-${categoryId}`,
      description: (description || '').trim()
    });
    return { ok: true, category: updated };
  },

  toggleStatus(adminUser, categoryId) {
    if (!PermissionService.isAdmin(adminUser)) {
      return { ok: false, error: 'شما مجوز تغییر وضعیت دسته‌بندی را ندارید.' };
    }
    const cat = DataRepository.getById('categories', categoryId);
    if (!cat) return { ok: false, error: 'دسته‌بندی یافت نشد.' };
    const nextState = !cat.is_active;
    DataRepository.update('categories', categoryId, { is_active: nextState });
    DataRepository.logActivity(
      adminUser.id,
      'CATEGORY_TOGGLED',
      'Category',
      cat.id,
      `${nextState ? 'فعال‌سازی' : 'غیرفعال‌سازی'} دسته‌بندی «${cat.name}»`
    );
    return { ok: true, is_active: nextState };
  }
};

export const PaperService = {
  /**
   * Returns all papers accessible to the user (BR-01 & BR-03)
   */
  getAccessiblePapers(user) {
    if (!user) return [];
    const allPapers = DataRepository.getAll('papers');
    if (user.role === ROLES.ADMIN) return allPapers;

    const activeSharedIds = new Set(
      DataRepository.getAll('shares')
        .filter((s) => s.recipient_id === user.id && !s.is_revoked)
        .map((s) => s.paper_id)
    );

    return allPapers.filter((p) => p.owner_id === user.id || activeSharedIds.has(p.id));
  },

  getPaperById(user, paperId) {
    const paper = DataRepository.getById('papers', paperId);
    if (!paper) return { ok: false, code: 404, error: 'مقاله مورد نظر یافت نشد.' };
    if (!PermissionService.canViewPaper(user, paper)) {
      return { ok: false, code: 403, error: 'شما مجوز مشاهده این مقاله خصوصی را ندارید.' };
    }
    return { ok: true, paper };
  },

  /**
   * BR-02: Per-owner duplicate detection (DOI if present, otherwise normalized title + publication_year)
   */
  findDuplicateForOwner(ownerId, { title, publicationYear, doi }, excludePaperId = null) {
    const ownerPapers = DataRepository.getAll('papers').filter(
      (p) => p.owner_id === Number(ownerId) && p.id !== Number(excludePaperId)
    );
    const normDoi = normalizeDoi(doi);
    if (normDoi) {
      return ownerPapers.find((p) => normalizeDoi(p.doi) === normDoi) || null;
    }
    const normTitle = normalizeText(title);
    const yr = Number(publicationYear);
    return (
      ownerPapers.find(
        (p) => !normalizeDoi(p.doi) && normalizeText(p.title) === normTitle && Number(p.publication_year) === yr
      ) || null
    );
  },

  validatePaperInput(data, { isEdit = false, existingPaper = null } = {}) {
    if (!data.title || data.title.trim().length < 3) {
      return { ok: false, field: 'title', error: 'لطفاً عنوان مقاله را وارد کنید (حداقل ۳ کاراکتر).' };
    }
    if (!data.authors || data.authors.trim().length < 2) {
      return { ok: false, field: 'authors', error: 'لطفاً نام نویسنده یا نویسندگان مقاله را وارد کنید.' };
    }
    if (!isValidYear(data.publication_year)) {
      return { ok: false, field: 'publication_year', error: 'سال انتشار معتبر نیست (باید بین ۱۹۰۰ تا سال آینده باشد).' };
    }
    if (data.doi && !isValidDoi(data.doi)) {
      return { ok: false, field: 'doi', error: 'فرمت شناسه DOI معتبر نیست (مثال: 10.1109/CVPR.2016.90).' };
    }
    if (!data.category_id) {
      return { ok: false, field: 'category_id', error: 'لطفاً یک دسته‌بندی علمی انتخاب کنید.' };
    }
    const cat = CategoryService.getById(data.category_id);
    if (!cat || (!cat.is_active && (!isEdit || existingPaper?.category_id !== cat.id))) {
      return { ok: false, field: 'category_id', error: 'دسته‌بندی انتخاب‌شده فعال نیست.' };
    }
    if (data.paper_url && !isValidUrl(data.paper_url)) {
      return { ok: false, field: 'paper_url', error: 'لینک مقاله معتبر نیست (باید با http:// یا https:// شروع شود).' };
    }

    // BR-14: Must provide either paper_url OR PDF file
    const hasUrl = Boolean(data.paper_url && data.paper_url.trim());
    const hasFile = Boolean(data.file_name || (isEdit && existingPaper?.file_name && !data.remove_file));
    if (!hasUrl && !hasFile) {
      return {
        ok: false,
        field: 'paper_url',
        error: 'طبق قانون BR-14 باید حداقل لینک معتبر مقاله یا فایل PDF آن را وارد کنید.'
      };
    }

    return { ok: true };
  },

  async createPaper(user, payload, uploadedFile = null) {
    if (!user || user.role !== ROLES.USER) {
      return { ok: false, error: 'تنها پژوهشگران می‌توانند مقاله جدید ثبت کنند.' };
    }

    const v = this.validatePaperInput({
      ...payload,
      file_name: uploadedFile ? uploadedFile.name : null
    });
    if (!v.ok) return v;

    // BR-02 Duplicate check
    const dup = this.findDuplicateForOwner(user.id, {
      title: payload.title,
      publicationYear: payload.publication_year,
      doi: payload.doi
    });
    if (dup) {
      return {
        ok: false,
        field: payload.doi ? 'doi' : 'title',
        duplicatePaperId: dup.id,
        error: payload.doi
          ? 'این مقاله با همین شناسه DOI قبلاً در کتابخانه شما ثبت شده است (قانون BR-02).'
          : 'مقاله‌ای با همین عنوان و سال انتشار قبلاً در کتابخانه شما ثبت شده است (قانون BR-02).'
      };
    }

    const newId = DataRepository.nextId('papers');
    let fileMeta = { file_path: null, file_name: null, file_size_kb: 0 };
    let previewNotice = null;

    if (uploadedFile) {
      const storageKey = `paper_pdf_${newId}`;
      fileMeta = {
        file_path: `storage/papers/${storageKey}_${uploadedFile.name}`,
        file_name: uploadedFile.name,
        file_size_kb: Math.max(1, Math.round(uploadedFile.size / 1024))
      };
      const res = await StorageService.saveFilePreview(storageKey, uploadedFile);
      if (!res.stored && res.message) previewNotice = res.message;
    }

    const now = new Date().toISOString();
    const paper = DataRepository.insert('papers', {
      id: newId,
      owner_id: user.id,
      category_id: Number(payload.category_id),
      title: payload.title.trim(),
      authors: payload.authors.trim(),
      publication_year: Number(payload.publication_year),
      doi: normalizeDoi(payload.doi),
      paper_url: payload.paper_url ? payload.paper_url.trim() : null,
      ...fileMeta,
      created_at: now
    });

    // BR-08: Default initial reading status QUEUED for owner
    DataRepository.insert('readingProgress', {
      user_id: user.id,
      paper_id: paper.id,
      status: READING_STATUS.QUEUED,
      started_at: null,
      completed_at: null,
      updated_at: now
    });

    DataRepository.logActivity(user.id, 'PAPER_CREATED', 'Paper', paper.id, `ثبت مقاله «${paper.title}»`);
    return { ok: true, paper, previewNotice };
  },

  async updatePaper(user, paperId, payload, uploadedFile = null) {
    const existing = DataRepository.getById('papers', paperId);
    if (!existing) return { ok: false, error: 'مقاله یافت نشد.' };
    if (!PermissionService.canEditPaper(user, existing)) {
      return { ok: false, error: 'شما مجوز ویرایش این مقاله را ندارید.' };
    }

    const v = this.validatePaperInput(
      { ...payload, file_name: uploadedFile ? uploadedFile.name : existing.file_name },
      { isEdit: true, existingPaper: existing }
    );
    if (!v.ok) return v;

    const dup = this.findDuplicateForOwner(
      user.id,
      { title: payload.title, publicationYear: payload.publication_year, doi: payload.doi },
      existing.id
    );
    if (dup) {
      return {
        ok: false,
        field: payload.doi ? 'doi' : 'title',
        duplicatePaperId: dup.id,
        error: 'مقاله دیگری با همین مشخصات/DOI در کتابخانه شما ثبت شده است (قانون BR-02).'
      };
    }

    let filePatch = {};
    let previewNotice = null;
    if (payload.remove_file && !uploadedFile) {
      filePatch = { file_path: null, file_name: null, file_size_kb: 0 };
      StorageService.deleteFilePreview(`paper_pdf_${existing.id}`);
    } else if (uploadedFile) {
      const storageKey = `paper_pdf_${existing.id}`;
      filePatch = {
        file_path: `storage/papers/${storageKey}_${uploadedFile.name}`,
        file_name: uploadedFile.name,
        file_size_kb: Math.max(1, Math.round(uploadedFile.size / 1024))
      };
      const res = await StorageService.saveFilePreview(storageKey, uploadedFile);
      if (!res.stored && res.message) previewNotice = res.message;
    }

    const updated = DataRepository.update('papers', existing.id, {
      category_id: Number(payload.category_id),
      title: payload.title.trim(),
      authors: payload.authors.trim(),
      publication_year: Number(payload.publication_year),
      doi: normalizeDoi(payload.doi),
      paper_url: payload.paper_url ? payload.paper_url.trim() : null,
      ...filePatch
    });

    DataRepository.logActivity(user.id, 'PAPER_UPDATED', 'Paper', existing.id, `ویرایش مقاله «${updated.title}»`);
    return { ok: true, paper: updated, previewNotice };
  },

  /**
   * BR-10: Cascade delete paper and all direct dependents
   */
  deletePaper(user, paperId) {
    const paper = DataRepository.getById('papers', paperId);
    if (!paper) return { ok: false, error: 'مقاله یافت نشد.' };
    if (!PermissionService.canDeletePaper(user, paper)) {
      return { ok: false, error: 'شما مجوز حذف این مقاله را ندارید.' };
    }

    const pid = paper.id;
    DataRepository.removeWhere('shares', (s) => s.paper_id === pid);
    DataRepository.removeWhere('summaries', (s) => s.paper_id === pid);
    const removedAtts = DataRepository.getAll('attachments').filter((a) => a.paper_id === pid);
    removedAtts.forEach((a) => StorageService.deleteFilePreview(`att_${a.id}`));
    DataRepository.removeWhere('attachments', (a) => a.paper_id === pid);
    DataRepository.removeWhere('readingProgress', (r) => r.paper_id === pid);
    DataRepository.removeWhere('readingListItems', (i) => i.paper_id === pid);
    DataRepository.removeWhere('notes', (n) => n.paper_id === pid);
    DataRepository.removeWhere('comments', (c) => c.paper_id === pid);
    StorageService.deleteFilePreview(`paper_pdf_${pid}`);
    DataRepository.remove('papers', pid);

    DataRepository.logActivity(user.id, 'PAPER_DELETED', 'Paper', pid, `حذف کامل مقاله «${paper.title}»`);
    return { ok: true };
  },

  /**
   * FR-05: Full-text search (title, authors, summary) + category/status/scope filter + sort + pagination
   */
  searchAndFilter(user, { search = '', categoryId = '', status = '', scope = 'all', sort = 'newest', page = 1, pageSize = 6 } = {}) {
    let papers = this.getAccessiblePapers(user);
    const summaries = DataRepository.getAll('summaries');
    const progressList = DataRepository.getAll('readingProgress').filter((r) => r.user_id === user.id);
    const progressMap = new Map(progressList.map((r) => [r.paper_id, r.status]));
    const summaryMap = new Map(summaries.map((s) => [s.paper_id, s]));
    const shareCountMap = new Map();
    DataRepository.getAll('shares')
      .filter((s) => !s.is_revoked)
      .forEach((s) => shareCountMap.set(s.paper_id, (shareCountMap.get(s.paper_id) || 0) + 1));
    const commentCountMap = new Map();
    DataRepository.getAll('comments')
      .forEach((c) => commentCountMap.set(c.paper_id, (commentCountMap.get(c.paper_id) || 0) + 1));

    if (scope === 'owned') {
      papers = papers.filter((p) => p.owner_id === user.id);
    } else if (scope === 'shared') {
      papers = papers.filter((p) => p.owner_id !== user.id);
    }

    if (categoryId) {
      papers = papers.filter((p) => Number(p.category_id) === Number(categoryId));
    }

    if (status) {
      papers = papers.filter((p) => (progressMap.get(p.id) || READING_STATUS.QUEUED) === status);
    }

    if (search.trim()) {
      const q = normalizeText(search);
      papers = papers.filter((p) => {
        const sum = summaryMap.get(p.id);
        return (
          normalizeText(p.title).includes(q) ||
          normalizeText(p.authors).includes(q) ||
          normalizeText(p.doi || '').includes(q) ||
          normalizeText(sum?.summary_text || '').includes(q) ||
          normalizeText(sum?.key_findings || '').includes(q)
        );
      });
    }

    // Sorting
    if (sort === 'newest') {
      papers.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    } else if (sort === 'year_desc') {
      papers.sort((a, b) => b.publication_year - a.publication_year);
    } else if (sort === 'year_asc') {
      papers.sort((a, b) => a.publication_year - b.publication_year);
    } else if (sort === 'title_asc') {
      papers.sort((a, b) => a.title.localeCompare(b.title, 'fa'));
    } else if (sort === 'popular') {
      const scoreOf = (p) =>
        (shareCountMap.get(p.id) || 0) * 3 +
        (commentCountMap.get(p.id) || 0) * 2 +
        (summaryMap.has(p.id) ? 1 : 0);
      papers.sort((a, b) => scoreOf(b) - scoreOf(a) || b.publication_year - a.publication_year);
    }

    const total = papers.length;
    const start = (page - 1) * pageSize;
    const items = papers.slice(start, start + pageSize).map((p) => ({
      ...p,
      userStatus: progressMap.get(p.id) || READING_STATUS.QUEUED,
      hasSummary: summaryMap.has(p.id),
      isOwner: p.owner_id === user.id,
      shareCount: shareCountMap.get(p.id) || 0,
      commentCount: commentCountMap.get(p.id) || 0
    }));

    return { items, total, page, pageSize };
  }
};
