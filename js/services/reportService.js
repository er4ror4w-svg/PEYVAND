/**
 * PEYVAND Admin Analytical Reports Service (FR-14 — RP-01, RP-02, RP-03, RP-04)
 * Dynamically computes all metrics from live repository data — zero hardcoded stats.
 */

import { READING_STATUS, ROLES } from '../config/constants.js';
import { DataRepository } from '../core/storage.js';
import { normalizeText } from '../utils/helpers.js';

function inDateRange(isoDate, fromDate, toDate) {
  if (!isoDate) return true;
  const d = new Date(isoDate);
  if (fromDate && d < new Date(fromDate + 'T00:00:00Z')) return false;
  if (toDate && d > new Date(toDate + 'T23:59:59Z')) return false;
  return true;
}

export const ReportService = {
  /**
   * RP-01: توزیع مقالات و میزان تکمیل مطالعه به تفکیک دسته‌بندی علمی
   */
  getRP01({ fromDate = '', toDate = '', activeOnly = 'all', sortBy = 'papers_desc', rootOnly = false } = {}) {
    const allCats = DataRepository.getAll('categories');
    let categories = rootOnly ? allCats.filter((c) => !c.parent_id || !c.is_active) : [...allCats];
    if (activeOnly === 'active') categories = categories.filter((c) => c.is_active);
    if (activeOnly === 'inactive') categories = allCats.filter((c) => !c.is_active);

    const getSubtreeIds = (rootId) => {
      const ids = new Set([Number(rootId)]);
      let changed = true;
      while (changed) {
        changed = false;
        allCats.forEach((c) => {
          if (c.parent_id && ids.has(Number(c.parent_id)) && !ids.has(Number(c.id))) {
            ids.add(Number(c.id));
            changed = true;
          }
        });
      }
      return ids;
    };

    const papers = DataRepository.getAll('papers').filter((p) => inDateRange(p.created_at, fromDate, toDate));
    const summaries = DataRepository.getAll('summaries');
    const progress = DataRepository.getAll('readingProgress');

    const rows = categories.map((cat) => {
      const subIds = cat.parent_id ? new Set([Number(cat.id)]) : getSubtreeIds(cat.id);
      const catPapers = papers.filter((p) => subIds.has(Number(p.category_id)));
      const paperIds = new Set(catPapers.map((p) => p.id));
      const summaryCount = summaries.filter((s) => paperIds.has(s.paper_id)).length;

      // Owner reading status for each paper in category (or all progress entries on those papers)
      const catProgress = progress.filter((r) => paperIds.has(r.paper_id));
      const queued = catProgress.filter((r) => r.status === READING_STATUS.QUEUED).length;
      const reading = catProgress.filter((r) => r.status === READING_STATUS.READING).length;
      const completed = catProgress.filter((r) => r.status === READING_STATUS.COMPLETED).length;
      const totalStatus = queued + reading + completed;
      const completionRate = totalStatus > 0 ? Math.round((completed / totalStatus) * 100) : 0;

      return {
        categoryId: cat.id,
        categoryName: cat.name,
        isActive: cat.is_active,
        paperCount: catPapers.length,
        summaryCount,
        queued,
        reading,
        completed,
        completionRate
      };
    });

    if (sortBy === 'completion_desc') {
      rows.sort((a, b) => b.completionRate - a.completionRate);
    } else {
      rows.sort((a, b) => b.paperCount - a.paperCount);
    }

    return rows;
  },

  /**
   * RP-02: گزارش تحلیلی فعالیت پژوهشی کاربران و شاخص خلاصه‌نویسی
   */
  getRP02({ search = '', fromDate = '', toDate = '', status = 'all', sortBy = 'completed_desc' } = {}) {
    let users = DataRepository.getAll('users').filter((u) => u.role === ROLES.USER);
    if (search.trim()) {
      const q = normalizeText(search);
      users = users.filter((u) => normalizeText(u.full_name).includes(q) || normalizeText(u.email).includes(q));
    }
    if (status === 'active') users = users.filter((u) => u.is_active);
    if (status === 'inactive') users = users.filter((u) => !u.is_active);

    const papers = DataRepository.getAll('papers').filter((p) => inDateRange(p.created_at, fromDate, toDate));
    const progress = DataRepository.getAll('readingProgress').filter((r) => inDateRange(r.updated_at, fromDate, toDate));
    const summaries = DataRepository.getAll('summaries').filter((s) => inDateRange(s.created_at, fromDate, toDate));
    const attachments = DataRepository.getAll('attachments').filter((a) => inDateRange(a.uploaded_at, fromDate, toDate));
    const comments = DataRepository.getAll('comments').filter((c) => inDateRange(c.created_at, fromDate, toDate));

    const rows = users.map((u) => {
      const userPapers = papers.filter((p) => p.owner_id === u.id);
      const userPaperIds = new Set(userPapers.map((p) => p.id));
      const completedPapers = progress.filter((r) => r.user_id === u.id && r.status === READING_STATUS.COMPLETED).length;
      const userSummaries = summaries.filter((s) => s.author_id === u.id).length;
      const userAttachments = attachments.filter((a) => userPaperIds.has(a.paper_id)).length;
      const userComments = comments.filter((c) => c.user_id === u.id).length;

      return {
        userId: u.id,
        fullName: u.full_name,
        email: u.email,
        isActive: u.is_active,
        createdAt: u.created_at,
        paperCount: userPapers.length,
        completedPapers,
        summaryCount: userSummaries,
        attachmentCount: userAttachments,
        commentCount: userComments
      };
    });

    if (sortBy === 'summaries_desc') {
      rows.sort((a, b) => b.summaryCount - a.summaryCount);
    } else if (sortBy === 'papers_desc') {
      rows.sort((a, b) => b.paperCount - a.paperCount);
    } else {
      rows.sort((a, b) => b.completedPapers - a.completedPapers);
    }

    return rows;
  },

  /**
   * RP-03: گزارش شبکه هم‌اندیشی و مقالات پراشتراک و پربازخورد
   */
  getRP03({ categoryId = '', minInteraction = 0, fromDate = '', toDate = '', commentType = 'all' } = {}) {
    let papers = DataRepository.getAll('papers');
    const allCats = DataRepository.getAll('categories');
    if (categoryId) {
      const ids = new Set([Number(categoryId)]);
      let changed = true;
      while (changed) {
        changed = false;
        allCats.forEach((c) => {
          if (c.parent_id && ids.has(Number(c.parent_id)) && !ids.has(Number(c.id))) {
            ids.add(Number(c.id));
            changed = true;
          }
        });
      }
      papers = papers.filter((p) => ids.has(Number(p.category_id)));
    }

    const users = new Map(DataRepository.getAll('users').map((u) => [u.id, u.full_name]));
    const categories = new Map(DataRepository.getAll('categories').map((c) => [c.id, c.name]));
    const shares = DataRepository.getAll('shares').filter((s) => !s.is_revoked && inDateRange(s.shared_at, fromDate, toDate));
    const comments = DataRepository.getAll('comments').filter((c) => inDateRange(c.created_at, fromDate, toDate));

    let rows = papers.map((p) => {
      const pShares = shares.filter((s) => s.paper_id === p.id);
      const pComments = comments.filter((c) => c.paper_id === p.id);
      const generalComments = pComments.filter((c) => !c.target_section).length;
      const sectionComments = pComments.filter((c) => Boolean(c.target_section)).length;

      const displayedComments =
        commentType === 'general'
          ? generalComments
          : commentType === 'sectioned'
          ? sectionComments
          : pComments.length;

      const dates = [
        ...pShares.map((s) => s.shared_at),
        ...pComments.map((c) => c.created_at)
      ].sort((a, b) => new Date(b) - new Date(a));

      return {
        paperId: p.id,
        title: p.title,
        ownerName: users.get(p.owner_id) || 'نامشخص',
        categoryName: categories.get(p.category_id) || 'نامشخص',
        publicationYear: p.publication_year,
        activeShares: pShares.length,
        generalComments,
        sectionComments,
        totalComments: displayedComments,
        interactionScore: pShares.length + displayedComments,
        lastInteractionAt: dates[0] || null
      };
    });

    if (Number(minInteraction) > 0) {
      rows = rows.filter((r) => r.interactionScore >= Number(minInteraction));
    }

    rows.sort((a, b) => b.interactionScore - a.interactionScore);
    return rows;
  },

  /**
   * RP-04: گزارش پایش فضای ذخیره‌سازی فایل‌ها و ممیزی کیفیت فراداده مقالات
   */
  getRP04({ categoryId = '', fileType = 'all', doiStatus = 'all' } = {}) {
    let papers = DataRepository.getAll('papers');
    const allCats4 = DataRepository.getAll('categories');
    const getSubIds4 = (rootId) => {
      const ids = new Set([Number(rootId)]);
      let changed = true;
      while (changed) {
        changed = false;
        allCats4.forEach((c) => {
          if (c.parent_id && ids.has(Number(c.parent_id)) && !ids.has(Number(c.id))) {
            ids.add(Number(c.id));
            changed = true;
          }
        });
      }
      return ids;
    };
    if (categoryId) {
      const ids = getSubIds4(categoryId);
      papers = papers.filter((p) => ids.has(Number(p.category_id)));
    }
    if (doiStatus === 'with_doi') papers = papers.filter((p) => Boolean(p.doi));
    if (doiStatus === 'without_doi') papers = papers.filter((p) => !p.doi);

    const paperIds = new Set(papers.map((p) => p.id));
    const summaries = DataRepository.getAll('summaries');
    const summaryPaperIds = new Set(summaries.map((s) => s.paper_id));
    const attachments = DataRepository.getAll('attachments').filter((a) => paperIds.has(a.paper_id));
    const categories = allCats4.filter((c) => !c.parent_id);

    const pdfFiles = papers.filter((p) => p.file_name && p.file_size_kb > 0);
    const totalPdfKb = pdfFiles.reduce((sum, p) => sum + (Number(p.file_size_kb) || 0), 0);
    const totalAttKb = attachments.reduce((sum, a) => sum + (Number(a.file_size_kb) || 0), 0);

    const displayedPdfCount = fileType === 'attachment' ? 0 : pdfFiles.length;
    const displayedAttCount = fileType === 'paper_pdf' ? 0 : attachments.length;
    const displayedTotalKb =
      fileType === 'paper_pdf' ? totalPdfKb : fileType === 'attachment' ? totalAttKb : totalPdfKb + totalAttKb;

    const withDoiCount = papers.filter((p) => Boolean(p.doi)).length;
    const withoutDoiCount = papers.length - withDoiCount;
    const doiPercent = papers.length > 0 ? Math.round((withDoiCount / papers.length) * 100) : 0;
    const missingSummaryCount = papers.filter((p) => !summaryPaperIds.has(p.id)).length;

    const byCategory = categories
      .map((cat) => {
        const subIds = getSubIds4(cat.id);
        const cPapers = papers.filter((p) => subIds.has(Number(p.category_id)));
        const cPaperIds = new Set(cPapers.map((p) => p.id));
        const cPdfs = cPapers.filter((p) => p.file_name && p.file_size_kb > 0);
        const cAtts = attachments.filter((a) => cPaperIds.has(a.paper_id));
        const kb =
          (fileType === 'attachment' ? 0 : cPdfs.reduce((s, p) => s + (p.file_size_kb || 0), 0)) +
          (fileType === 'paper_pdf' ? 0 : cAtts.reduce((s, a) => s + (a.file_size_kb || 0), 0));

        return {
          categoryName: cat.name,
          paperCount: cPapers.length,
          fileCount: (fileType === 'attachment' ? 0 : cPdfs.length) + (fileType === 'paper_pdf' ? 0 : cAtts.length),
          totalMb: Number((kb / 1024).toFixed(2)),
          withDoi: cPapers.filter((p) => Boolean(p.doi)).length,
          withoutSummary: cPapers.filter((p) => !summaryPaperIds.has(p.id)).length
        };
      })
      .filter((row) => !categoryId || row.paperCount > 0);

    return {
      summary: {
        totalPapers: papers.length,
        totalFiles: displayedPdfCount + displayedAttCount,
        pdfCount: displayedPdfCount,
        attachmentCount: displayedAttCount,
        totalMb: Number((displayedTotalKb / 1024).toFixed(2)),
        avgPdfMb: pdfFiles.length > 0 ? Number((totalPdfKb / pdfFiles.length / 1024).toFixed(2)) : 0,
        withDoiCount,
        withoutDoiCount,
        doiPercent,
        missingSummaryCount
      },
      byCategory
    };
  }
};
