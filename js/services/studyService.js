/**
 * PEYVAND Study Services:
 * - ReadingListService (FR-06)
 * - ReadingProgressService (FR-07, BR-07, BR-08)
 * - SummaryService & Attachments (FR-08, FR-10, BR-03, BR-05, BR-13, BR-14)
 * - PrivateNoteService (FR-09, BR-04)
 */

import { READING_STATUS } from '../config/constants.js';
import { DataRepository, StorageService } from '../core/storage.js';
import { PermissionService } from '../core/permissions.js';
import { validateAttachmentFile } from '../utils/validation.js';

export const ReadingListService = {
  getMyLists(userId) {
    const lists = DataRepository.getAll('readingLists').filter((l) => l.user_id === Number(userId));
    const items = DataRepository.getAll('readingListItems');
    return lists.map((list) => {
      const listItems = items
        .filter((i) => i.reading_list_id === list.id)
        .sort((a, b) => a.display_order - b.display_order);
      return { ...list, items: listItems };
    });
  },

  createList(userId, { title, description = '' }) {
    const clean = (title || '').trim();
    if (clean.length < 2) {
      return { ok: false, error: 'لطفاً عنوان معتبری برای فهرست مطالعه وارد کنید (حداقل ۲ کاراکتر).' };
    }
    const list = DataRepository.insert('readingLists', {
      user_id: Number(userId),
      title: clean,
      description: description.trim(),
      is_default: false,
      created_at: new Date().toISOString()
    });
    return { ok: true, list };
  },

  updateList(userId, listId, { title, description = '' }) {
    const list = DataRepository.getById('readingLists', listId);
    if (!list || list.user_id !== Number(userId)) {
      return { ok: false, error: 'فهرست مطالعه یافت نشد یا مجوز ویرایش آن را ندارید.' };
    }
    const clean = (title || '').trim();
    if (clean.length < 2) {
      return { ok: false, error: 'عنوان فهرست مطالعه نمی‌تواند کمتر از ۲ کاراکتر باشد.' };
    }
    const updated = DataRepository.update('readingLists', list.id, {
      title: clean,
      description: description.trim()
    });
    return { ok: true, list: updated };
  },

  deleteList(userId, listId) {
    const list = DataRepository.getById('readingLists', listId);
    if (!list || list.user_id !== Number(userId)) {
      return { ok: false, error: 'فهرست مطالعه یافت نشد.' };
    }
    if (list.is_default) {
      return { ok: false, error: 'فهرست مطالعه پیش‌فرض قابل حذف نیست.' };
    }
    DataRepository.removeWhere('readingListItems', (i) => i.reading_list_id === list.id);
    DataRepository.remove('readingLists', list.id);
    return { ok: true };
  },

  addPaperToList(user, listId, paperId) {
    const list = DataRepository.getById('readingLists', listId);
    const paper = DataRepository.getById('papers', paperId);
    if (!list || list.user_id !== Number(user.id)) {
      return { ok: false, error: 'فهرست مطالعه انتخاب‌شده متعلق به شما نیست.' };
    }
    if (!paper || !PermissionService.canViewPaper(user, paper)) {
      return { ok: false, error: 'شما به این مقاله دسترسی ندارید.' };
    }

    // UNIQUE(reading_list_id, paper_id) — SC-02 Alt Flow 4-b
    const exists = DataRepository.getAll('readingListItems').some(
      (i) => i.reading_list_id === list.id && i.paper_id === paper.id
    );
    if (exists) {
      return { ok: false, error: 'این مقاله قبلاً در همین فهرست مطالعه ثبت شده است.' };
    }

    const currentItems = DataRepository.getAll('readingListItems').filter((i) => i.reading_list_id === list.id);
    const item = DataRepository.insert('readingListItems', {
      reading_list_id: list.id,
      paper_id: paper.id,
      added_at: new Date().toISOString(),
      display_order: currentItems.length + 1
    });

    // Ensure user has an independent reading progress record (BR-08)
    ReadingProgressService.ensureStatus(user.id, paper.id);
    return { ok: true, item };
  },

  removePaperFromList(userId, listId, paperId) {
    const list = DataRepository.getById('readingLists', listId);
    if (!list || list.user_id !== Number(userId)) {
      return { ok: false, error: 'مجوز تغییر این فهرست را ندارید.' };
    }
    DataRepository.removeWhere(
      'readingListItems',
      (i) => i.reading_list_id === list.id && i.paper_id === Number(paperId)
    );
    return { ok: true };
  },

  moveItem(userId, listId, paperId, direction = 'up') {
    const list = DataRepository.getById('readingLists', listId);
    if (!list || list.user_id !== Number(userId)) {
      return { ok: false, error: 'مجوز تغییر ترتیب این فهرست را ندارید.' };
    }
    const items = DataRepository.getAll('readingListItems')
      .filter((i) => i.reading_list_id === list.id)
      .sort((a, b) => (a.display_order || 0) - (b.display_order || 0) || a.id - b.id);
    const idx = items.findIndex((i) => i.paper_id === Number(paperId));
    if (idx === -1) return { ok: false, error: 'مقاله در این فهرست یافت نشد.' };
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= items.length) return { ok: false, error: 'امکان جابه‌جایی بیشتر در این جهت نیست.' };
    const [moved] = items.splice(idx, 1);
    items.splice(swapIdx, 0, moved);
    items.forEach((it, orderIdx) => {
      DataRepository.update('readingListItems', it.id, { display_order: orderIdx + 1 });
    });
    return { ok: true };
  }
};

export const ReadingProgressService = {
  getStatus(userId, paperId) {
    const rec = DataRepository.getAll('readingProgress').find(
      (r) => r.user_id === Number(userId) && r.paper_id === Number(paperId)
    );
    return rec ? rec.status : READING_STATUS.QUEUED;
  },

  ensureStatus(userId, paperId) {
    const rec = DataRepository.getAll('readingProgress').find(
      (r) => r.user_id === Number(userId) && r.paper_id === Number(paperId)
    );
    if (rec) return rec;
    return DataRepository.insert('readingProgress', {
      user_id: Number(userId),
      paper_id: Number(paperId),
      status: READING_STATUS.QUEUED,
      started_at: null,
      completed_at: null,
      updated_at: new Date().toISOString()
    });
  },

  /**
   * BR-07 & BR-08: Independent status update per user with allowed transitions
   */
  updateStatus(user, paperId, newStatus) {
    if (!Object.values(READING_STATUS).includes(newStatus)) {
      return { ok: false, error: 'وضعیت مطالعه انتخاب‌شده نامعتبر است.' };
    }
    const paper = DataRepository.getById('papers', paperId);
    if (!paper || !PermissionService.canViewPaper(user, paper)) {
      return { ok: false, error: 'شما به این مقاله دسترسی ندارید.' };
    }

    const now = new Date().toISOString();
    const existing = DataRepository.getAll('readingProgress').find(
      (r) => r.user_id === user.id && r.paper_id === paper.id
    );

    if (!existing) {
      const created = DataRepository.insert('readingProgress', {
        user_id: user.id,
        paper_id: paper.id,
        status: newStatus,
        started_at: newStatus !== READING_STATUS.QUEUED ? now : null,
        completed_at: newStatus === READING_STATUS.COMPLETED ? now : null,
        updated_at: now
      });
      return { ok: true, record: created };
    }

    const patch = {
      status: newStatus,
      updated_at: now
    };
    if (newStatus === READING_STATUS.READING && !existing.started_at) {
      patch.started_at = now;
    }
    if (newStatus === READING_STATUS.COMPLETED) {
      if (!existing.started_at) patch.started_at = now;
      patch.completed_at = now;
    }

    const updated = DataRepository.update('readingProgress', existing.id, patch);
    DataRepository.logActivity(
      user.id,
      'STATUS_UPDATED',
      'UserPaperStatus',
      updated.id,
      `تغییر وضعیت مطالعه «${paper.title}» به ${newStatus}`
    );
    return { ok: true, record: updated };
  }
};

export const SummaryService = {
  getByPaperId(paperId) {
    return DataRepository.getAll('summaries').find((s) => s.paper_id === Number(paperId)) || null;
  },

  getAttachmentsByPaperId(paperId) {
    return DataRepository.getAll('attachments').filter((a) => a.paper_id === Number(paperId));
  },

  saveSummary(user, paperId, { summaryText, keyFindings = '' }) {
    const paper = DataRepository.getById('papers', paperId);
    if (!paper) return { ok: false, error: 'مقاله یافت نشد.' };
    if (!PermissionService.canManageSummary(user, paper)) {
      return { ok: false, error: 'فقط صاحب مقاله مجاز به ثبت یا ویرایش خلاصه رسمی است (قانون BR-05).' };
    }
    const cleanText = (summaryText || '').trim();
    if (cleanText.length < 10) {
      return { ok: false, error: 'متن خلاصه مقاله باید حداقل ۱۰ کاراکتر باشد.' };
    }

    const now = new Date().toISOString();
    const existing = this.getByPaperId(paper.id);
    if (existing) {
      const updated = DataRepository.update('summaries', existing.id, {
        summary_text: cleanText,
        key_findings: keyFindings.trim(),
        updated_at: now
      });
      return { ok: true, summary: updated, isNew: false };
    }

    const created = DataRepository.insert('summaries', {
      paper_id: paper.id,
      author_id: user.id,
      summary_text: cleanText,
      key_findings: keyFindings.trim(),
      created_at: now,
      updated_at: now
    });
    DataRepository.logActivity(user.id, 'SUMMARY_CREATED', 'Summary', created.id, `ثبت خلاصه مقاله «${paper.title}»`);
    return { ok: true, summary: created, isNew: true };
  },

  async addAttachment(user, paperId, file) {
    const paper = DataRepository.getById('papers', paperId);
    if (!paper) return { ok: false, error: 'مقاله یافت نشد.' };
    if (!PermissionService.canManageSummary(user, paper)) {
      return { ok: false, error: 'فقط صاحب مقاله می‌تواند فایل ضمیمه بارگذاری کند.' };
    }

    const check = validateAttachmentFile(file);
    if (!check.valid) return { ok: false, error: check.message };

    const summary = this.getByPaperId(paper.id);
    const newId = DataRepository.nextId('attachments');
    const storageKey = `att_${newId}`;

    const previewRes = await StorageService.saveFilePreview(storageKey, file);
    const att = DataRepository.insert('attachments', {
      id: newId,
      paper_id: paper.id,
      summary_id: summary ? summary.id : null,
      file_name: file.name,
      stored_path: `storage/attachments/${storageKey}_${file.name}`,
      mime_type: file.type || 'application/octet-stream',
      file_size_kb: Math.max(1, Math.round(file.size / 1024)),
      uploaded_at: new Date().toISOString()
    });

    return { ok: true, attachment: att, previewNotice: previewRes.stored ? null : previewRes.message };
  },

  deleteAttachment(user, attachmentId) {
    const att = DataRepository.getById('attachments', attachmentId);
    if (!att) return { ok: false, error: 'فایل ضمیمه یافت نشد.' };
    const paper = DataRepository.getById('papers', att.paper_id);
    if (!PermissionService.canManageSummary(user, paper)) {
      return { ok: false, error: 'شما مجوز حذف این فایل ضمیمه را ندارید.' };
    }
    StorageService.deleteFilePreview(`att_${att.id}`);
    DataRepository.remove('attachments', att.id);
    return { ok: true };
  }
};

export const PrivateNoteService = {
  /**
   * BR-04 & BR-12: Strictly returns ONLY notes authored by `user.id`.
   */
  getMyNotesForPaper(user, paperId) {
    if (!user) return [];
    return DataRepository.getAll('notes')
      .filter((n) => n.paper_id === Number(paperId) && n.user_id === Number(user.id))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  getMyAllNotesCount(userId) {
    return DataRepository.getAll('notes').filter((n) => n.user_id === Number(userId)).length;
  },

  createNote(user, paperId, { noteBody, pageRef = '' }) {
    const paper = DataRepository.getById('papers', paperId);
    if (!paper || !PermissionService.canViewPaper(user, paper)) {
      return { ok: false, error: 'شما به این مقاله دسترسی ندارید.' };
    }
    const clean = (noteBody || '').trim();
    if (!clean) {
      return { ok: false, error: 'متن یادداشت شخصی نمی‌تواند خالی باشد.' };
    }

    const now = new Date().toISOString();
    const note = DataRepository.insert('notes', {
      paper_id: paper.id,
      user_id: user.id,
      note_body: clean,
      page_ref: pageRef.trim() || null,
      visibility: 'PRIVATE_ONLY',
      created_at: now,
      updated_at: now
    });
    return { ok: true, note };
  },

  updateNote(user, noteId, { noteBody, pageRef = '' }) {
    const note = DataRepository.getById('notes', noteId);
    if (!note || !PermissionService.canAccessPrivateNote(user, note)) {
      return { ok: false, error: 'یادداشت یافت نشد یا شما مجوز ویرایش آن را ندارید (قانون BR-04).' };
    }
    const clean = (noteBody || '').trim();
    if (!clean) {
      return { ok: false, error: 'متن یادداشت شخصی نمی‌تواند خالی باشد.' };
    }
    const updated = DataRepository.update('notes', note.id, {
      note_body: clean,
      page_ref: pageRef.trim() || null,
      updated_at: new Date().toISOString()
    });
    return { ok: true, note: updated };
  },

  deleteNote(user, noteId) {
    const note = DataRepository.getById('notes', noteId);
    if (!note || !PermissionService.canAccessPrivateNote(user, note)) {
      return { ok: false, error: 'شما مجوز حذف این یادداشت خصوصی را ندارید.' };
    }
    DataRepository.remove('notes', note.id);
    return { ok: true };
  }
};
