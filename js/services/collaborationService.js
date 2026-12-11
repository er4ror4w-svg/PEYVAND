/**
 * PEYVAND Collaboration Services:
 * - SharingService (FR-11, BR-05, BR-06, BR-09)
 * - CommentService (FR-12, FR-16 Bonus Section Comments, BR-11)
 */

import { DataRepository } from '../core/storage.js';
import { NotificationService } from './notificationService.js';
import { PermissionService } from '../core/permissions.js';

export const SharingService = {
  getSharesForPaper(paperId) {
    return DataRepository.getAll('shares')
      .filter((s) => s.paper_id === Number(paperId))
      .sort((a, b) => new Date(b.shared_at) - new Date(a.shared_at));
  },

  getPapersSharedWithMe(userId) {
    const activeShares = DataRepository.getAll('shares').filter(
      (s) => s.recipient_id === Number(userId) && !s.is_revoked
    );
    return activeShares
      .map((share) => {
        const paper = DataRepository.getById('papers', share.paper_id);
        const owner = DataRepository.getById('users', share.owner_id);
        if (!paper) return null;
        return { share, paper, ownerName: owner ? owner.full_name : 'نامشخص' };
      })
      .filter(Boolean);
  },

  /**
   * BR-05 & BR-06: Owner only, no self-share, no duplicate active share, reactivate if previously revoked
   */
  createShare(ownerUser, paperId, recipientIdentifier) {
    const paper = DataRepository.getById('papers', paperId);
    if (!paper) return { ok: false, error: 'مقاله یافت نشد.' };
    if (!PermissionService.canSharePaper(ownerUser, paper)) {
      return { ok: false, error: 'فقط صاحب مقاله مجاز به اشتراک‌گذاری است؛ اشتراک‌گذاری مجدد ممنوع است (قانون BR-05).' };
    }

    const users = DataRepository.getAll('users');
    const recipient =
      users.find((u) => u.id === Number(recipientIdentifier)) ||
      users.find((u) => u.email.toLowerCase() === String(recipientIdentifier || '').trim().toLowerCase());

    if (!recipient) {
      return { ok: false, error: 'کاربری با این ایمیل یا شناسه در سامانه یافت نشد.' };
    }
    if (!recipient.is_active) {
      return { ok: false, error: 'حساب کاربر گیرنده غیرفعال است و امکان اشتراک‌گذاری با او وجود ندارد.' };
    }
    if (recipient.role === 'ADMIN') {
      return { ok: false, error: 'اشتراک‌گذاری مقاله تنها با کاربران پژوهشگر امکان‌پذیر است.' };
    }
    if (recipient.id === ownerUser.id) {
      return { ok: false, error: 'شما نمی‌توانید مقاله را با خودتان به اشتراک بگذارید (قانون BR-06).' };
    }

    const existing = DataRepository.getAll('shares').find(
      (s) => s.paper_id === paper.id && s.recipient_id === recipient.id
    );

    if (existing && !existing.is_revoked) {
      return { ok: false, error: 'این مقاله در حال حاضر با همین کاربر به اشتراک گذاشته شده است (قانون BR-06).' };
    }

    const now = new Date().toISOString();
    if (existing && existing.is_revoked) {
      // BR-06: Reactivate previously revoked share record
      const reactivated = DataRepository.update('shares', existing.id, {
        is_revoked: false,
        shared_at: now,
        revoked_at: null
      });
      DataRepository.logActivity(
        ownerUser.id,
        'PAPER_SHARED',
        'PaperShare',
        reactivated.id,
        `فعال‌سازی مجدد اشتراک «${paper.title}» با ${recipient.full_name}`
      );
      NotificationService.add({
      userId: recipient.id,
      type: 'info',
      icon: 'share-network',
      title_fa: 'اشتراک‌گذاری مقاله جدید',
      title_en: 'New Shared Paper',
      body_fa: `${ownerUser.full_name} مقاله «${paper.title}» را با شما به اشتراک گذاشت.`,
      body_en: `${ownerUser.full_name} shared "${paper.title}" with you.`,
      link: 'pages/researcher/collaboration.html'
    });
      return { ok: true, share: reactivated, reactivated: true };
    }

    const share = DataRepository.insert('shares', {
      paper_id: paper.id,
      owner_id: ownerUser.id,
      recipient_id: recipient.id,
      permission: 'VIEW_AND_COMMENT',
      is_revoked: false,
      shared_at: now,
      revoked_at: null
    });

    DataRepository.logActivity(
      ownerUser.id,
      'PAPER_SHARED',
      'PaperShare',
      share.id,
      `اشتراک‌گذاری «${paper.title}» با ${recipient.full_name}`
    );
    NotificationService.add({
      userId: recipient.id,
      type: 'info',
      icon: 'share-network',
      title_fa: 'اشتراک‌گذاری مقاله جدید',
      title_en: 'New Shared Paper',
      body_fa: `${ownerUser.full_name} مقاله «${paper.title}» را با شما به اشتراک گذاشت.`,
      body_en: `${ownerUser.full_name} shared "${paper.title}" with you.`,
      link: 'pages/researcher/collaboration.html'
    });
    return { ok: true, share, reactivated: false };
  },

  /**
   * BR-09: Revoke share immediately cuts access while keeping existing comments & recipient's private notes intact
   */
  revokeShare(ownerUser, shareId) {
    const share = DataRepository.getById('shares', shareId);
    if (!share) return { ok: false, error: 'رکورد اشتراک یافت نشد.' };
    const paper = DataRepository.getById('papers', share.paper_id);
    if (!PermissionService.canSharePaper(ownerUser, paper)) {
      return { ok: false, error: 'فقط صاحب مقاله مجاز به لغو اشتراک است.' };
    }

    const updated = DataRepository.update('shares', share.id, {
      is_revoked: true,
      revoked_at: new Date().toISOString()
    });
    DataRepository.logActivity(
      ownerUser.id,
      'SHARE_REVOKED',
      'PaperShare',
      share.id,
      `لغو اشتراک مقاله «${paper.title}»`
    );
    return { ok: true, share: updated };
  }
};

export const CommentService = {
  getCommentsForPaper(paperId, { sectionFilter = 'all', sort = 'newest' } = {}) {
    let list = DataRepository.getAll('comments').filter((c) => c.paper_id === Number(paperId));

    if (sectionFilter === 'general') {
      list = list.filter((c) => !c.target_section);
    } else if (sectionFilter === 'sectioned') {
      list = list.filter((c) => Boolean(c.target_section));
    } else if (sectionFilter && sectionFilter !== 'all') {
      list = list.filter((c) => c.target_section === sectionFilter);
    }

    if (sort === 'oldest') {
      list.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    } else {
      list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }

    return list;
  },

  getAllCommentsForAdmin() {
    return DataRepository.getAll('comments').sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  /**
   * FR-12 (General Comment) & FR-16 (Bonus Section-Specific Comment via target_section)
   */
  createComment(user, paperId, { commentText, rating = null, targetSection = null }) {
    const paper = DataRepository.getById('papers', paperId);
    if (!paper) return { ok: false, error: 'مقاله یافت نشد.' };
    if (!PermissionService.canCommentOnPaper(user, paper)) {
      return { ok: false, error: 'شما مجوز ثبت نظر روی این مقاله را ندارید.' };
    }

    const cleanText = (commentText || '').trim();
    if (cleanText.length < 3) {
      return { ok: false, error: 'متن نظر باید حداقل ۳ کاراکتر باشد.' };
    }

    const numRating = rating ? Number(rating) : null;
    if (numRating !== null && (!Number.isInteger(numRating) || numRating < 1 || numRating > 5)) {
      return { ok: false, error: 'امتیاز ارزیابی باید عددی بین ۱ تا ۵ باشد.' };
    }

    const cleanSection = targetSection && targetSection.trim() ? targetSection.trim() : null;
    const comment = DataRepository.insert('comments', {
      paper_id: paper.id,
      user_id: user.id,
      comment_text: cleanText,
      rating: numRating,
      target_section: cleanSection,
      created_at: new Date().toISOString(),
      updated_at: null
    });

    DataRepository.logActivity(
      user.id,
      'COMMENT_ADDED',
      'Comment',
      comment.id,
      cleanSection
        ? `ثبت نظر بخشی (${cleanSection}) روی مقاله «${paper.title}»`
        : `ثبت نظر کلی روی مقاله «${paper.title}»`
    );
    return { ok: true, comment };
  },

  updateComment(user, commentId, { commentText }) {
    const comment = DataRepository.getById('comments', commentId);
    if (!comment) return { ok: false, error: 'نظر مورد نظر یافت نشد.' };
    if (!PermissionService.canEditComment(user, comment)) {
      return { ok: false, error: 'فقط نویسنده نظر مجاز به ویرایش آن است (قانون BR-11).' };
    }
    const clean = (commentText || '').trim();
    if (clean.length < 3) {
      return { ok: false, error: 'متن نظر باید حداقل ۳ کاراکتر باشد.' };
    }
    const updated = DataRepository.update('comments', comment.id, {
      comment_text: clean,
      updated_at: new Date().toISOString()
    });
    return { ok: true, comment: updated };
  },

  deleteComment(user, commentId) {
    const comment = DataRepository.getById('comments', commentId);
    if (!comment) return { ok: false, error: 'نظر یافت نشد.' };
    const paper = DataRepository.getById('papers', comment.paper_id);
    if (!PermissionService.canDeleteComment(user, comment, paper)) {
      return { ok: false, error: 'شما مجوز حذف این نظر را ندارید (قانون BR-11).' };
    }
    DataRepository.remove('comments', comment.id);
    DataRepository.logActivity(user.id, 'COMMENT_DELETED', 'Comment', comment.id, 'حذف یک نظر ثبت‌شده');
    return { ok: true };
  }
};
