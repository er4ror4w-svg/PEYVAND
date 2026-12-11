/**
 * PEYVAND Global Configuration & Domain Constants
 * Aligned strictly with Phase 1 Official Specification (FR-01..FR-16, BR-01..BR-14)
 */

export const SCHEMA_VERSION = '1.0.0';
export const DB_STORAGE_KEY = 'peyvand_db_v1';
export const SESSION_STORAGE_KEY = 'peyvand_session_v1';
export const FILE_PREVIEW_KEY = 'peyvand_file_previews_v1';
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (NFR-01 simulation)

export const ROLES = {
  USER: 'USER',
  ADMIN: 'ADMIN'
};

export const ROLE_LABELS = {
  USER: 'پژوهشگر',
  ADMIN: 'مدیر سامانه'
};

export const READING_STATUS = {
  QUEUED: 'QUEUED',
  READING: 'READING',
  COMPLETED: 'COMPLETED'
};

export const READING_STATUS_META = {
  QUEUED: { label: 'در صف مطالعه', badgeClass: 'pv-badge-queued', color: '#0284C7', icon: '◷' },
  READING: { label: 'در حال مطالعه', badgeClass: 'pv-badge-reading', color: '#D97706', icon: 'book-open' },
  COMPLETED: { label: 'تمام‌شده', badgeClass: 'pv-badge-completed', color: '#15803D', icon: 'check-circle' }
};

// Official Paper Sections for Bonus Feature FR-16 (Phase 1 p. 9)
export const PAPER_SECTIONS = [
  'چکیده (Abstract)',
  'مقدمه و پیشینه (Introduction)',
  'روش‌شناسی (Methodology)',
  'نتایج و ارزیابی (Results)',
  'بحث و نتیجه‌گیری (Conclusion)',
  'مراجع (References)'
];

// File constraints per BR-14 & NFR-04
export const FILE_RULES = {
  PAPER_MAX_MB: 15,
  PAPER_EXTENSIONS: ['.pdf'],
  PAPER_MIMES: ['application/pdf'],
  ATTACHMENT_MAX_MB: 10,
  ATTACHMENT_EXTENSIONS: ['.pdf', '.docx', '.pptx', '.png', '.jpg', '.jpeg'],
  ATTACHMENT_MIMES: [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'image/png',
    'image/jpeg'
  ],
  LOCAL_PREVIEW_MAX_BYTES: 1200 * 1024 // ~1.2MB safe LocalStorage DataURL cap
};

export const PAGE_SIZE_DEFAULT = 6;

export const SEED_ENTITIES = [
  { key: 'users', file: 'users.json' },
  { key: 'categories', file: 'categories.json' },
  { key: 'papers', file: 'papers.json' },
  { key: 'readingLists', file: 'reading-lists.json' },
  { key: 'readingListItems', file: 'reading-list-items.json' },
  { key: 'readingProgress', file: 'reading-progress.json' },
  { key: 'summaries', file: 'summaries.json' },
  { key: 'attachments', file: 'attachments.json' },
  { key: 'notes', file: 'notes.json' },
  { key: 'shares', file: 'shares.json' },
  { key: 'comments', file: 'comments.json' },
  { key: 'activityLogs', file: 'activity-logs.json' },
  { key: 'roles', file: 'roles.json' },
  { key: 'roleAssignments', file: 'role-assignments.json' },
  { key: 'rbacAuditLogs', file: 'rbac-audit-logs.json' },
  { key: 'topicSuggestions', file: 'topic-suggestions.json' },
  { key: 'topicHistory', file: 'topic-history.json' },
  { key: 'wisdomQuotes', file: 'wisdom-quotes.json' }
];

/**
 * Computes relative path prefix to the PEYVAND project root
 * Works regardless of whether served at `/` or a subfolder.
 */
export function getRootPrefix() {
  const path = window.location.pathname;
  if (path.includes('/pages/public/') || path.includes('/pages/researcher/') || path.includes('/pages/admin/')) {
    return '../../';
  }
  return './';
}

export function resolvePath(relativePath) {
  return getRootPrefix() + relativePath.replace(/^\.?\//, '');
}
