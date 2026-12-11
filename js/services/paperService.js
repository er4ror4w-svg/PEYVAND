/**
 * PEYVAND PaperService & Hierarchical CategoryService (FR-03, FR-04, FR-05, FR-10)
 * Enforces BR-01 (ownership), BR-02 (per-owner DOI/title deduplication),
 * BR-10 (cascade delete), BR-12 (admin rules), BR-14 (file/URL requirement),
 * plus extensible multi-level scientific taxonomy (topics & subtopics) connected app-wide.
 */

import { READING_STATUS, ROLES } from '../config/constants.js';
import { DataRepository, StorageService } from '../core/storage.js';
import { PermissionService } from '../core/permissions.js';
import { normalizeDoi, normalizeText, slugify } from '../utils/helpers.js';
import { isValidDoi, isValidUrl, isValidYear } from '../utils/validation.js';

export const TOPIC_ICON_OPTIONS = [
  { key: 'sparkle', label: 'هوش مصنوعی و نوآوری' },
  { key: 'books', label: 'کتابخانه و پایگاه داده' },
  { key: 'book-open', label: 'پژوهش و زیست‌فناوری' },
  { key: 'gear', label: 'مهندسی و رباتیک' },
  { key: 'shield-check', label: 'امنیت و حفاظت' },
  { key: 'chart-line-up', label: 'علم داده و ریاضیات' },
  { key: 'chat-circle-dots', label: 'پردازش زبان و ارتباطات' },
  { key: 'globe', label: 'شبکه، ابر و اینترنت اشیا' },
  { key: 'squares-four', label: 'معماری و سیستم‌های توزیع‌شده' },
  { key: 'users', label: 'تعامل انسان و کامپیوتر' },
  { key: 'graduation-cap', label: 'علوم شناختی و آموزش' },
  { key: 'eye', label: 'بینایی ماشین و ادراک' },
  { key: 'list', label: 'الگوریتم و ساختمان داده' },
  { key: 'tag', label: 'زیرموضوع تخصصی' }
];

function normalizeKeywords(input) {
  if (Array.isArray(input)) {
    return input.map((k) => String(k || '').trim()).filter(Boolean);
  }
  return String(input || '')
    .split(/[,،;\n]+/)
    .map((k) => k.trim())
    .filter(Boolean);
}

export const CategoryService = {
  getAll({ activeOnly = false, search = '', parentId = undefined, rootOnly = false } = {}) {
    let cats = DataRepository.getAll('categories');
    if (activeOnly) cats = cats.filter((c) => c.is_active);
    if (rootOnly) cats = cats.filter((c) => !c.parent_id);
    if (parentId !== undefined) {
      cats = cats.filter((c) => (parentId === null ? !c.parent_id : Number(c.parent_id) === Number(parentId)));
    }
    if (search.trim()) {
      const q = normalizeText(search);
      cats = cats.filter(
        (c) =>
          normalizeText(c.name).includes(q) ||
          normalizeText(c.name_en || '').includes(q) ||
          normalizeText(c.description || '').includes(q)
      );
    }
    return cats;
  },

  getRoots({ activeOnly = false, search = '' } = {}) {
    return this.getAll({ activeOnly, search, rootOnly: true });
  },

  getById(id) {
    if (!id) return null;
    return DataRepository.getById('categories', id);
  },

  getSubtopics(parentId, { activeOnly = false } = {}) {
    if (!parentId) return [];
    return this.getAll({ activeOnly, parentId: Number(parentId) });
  },

  /**
   * Returns [categoryId, ...all descendant subtopic IDs] recursively (cycle-safe).
   */
  getDescendantIds(categoryId) {
    const startId = Number(categoryId);
    if (!startId) return [];
    const all = DataRepository.getAll('categories');
    const visited = new Set([startId]);
    const queue = [startId];
    while (queue.length > 0) {
      const curr = queue.shift();
      all.forEach((c) => {
        if (Number(c.parent_id) === curr && !visited.has(Number(c.id))) {
          visited.add(Number(c.id));
          queue.push(Number(c.id));
        }
      });
    }
    return Array.from(visited);
  },

  /**
   * Builds a dynamic nested tree of topics & subtopics (unlimited depth).
   */
  getTree({ activeOnly = false } = {}) {
    const all = this.getAll({ activeOnly });
    const map = new Map();
    all.forEach((c) => map.set(Number(c.id), { ...c, children: [] }));
    const roots = [];
    map.forEach((node) => {
      if (node.parent_id && map.has(Number(node.parent_id))) {
        map.get(Number(node.parent_id)).children.push(node);
      } else {
        roots.push(node);
      }
    });
    return roots;
  },

  /**
   * Flattens tree in hierarchical order with depth metadata for <select> dropdowns.
   */
  getFlattenedOptions({ activeOnly = false } = {}) {
    const tree = this.getTree({ activeOnly });
    const out = [];
    const walk = (nodes, depth) => {
      nodes.forEach((n) => {
        out.push({ ...n, depth, indentedLabel: `${'— '.repeat(depth)}${n.name}` });
        if (n.children.length > 0) walk(n.children, depth + 1);
      });
    };
    walk(tree, 0);
    return out;
  },

  /**
   * Returns ordered ancestor trail [root, ..., self] for breadcrumb display.
   */
  getPath(categoryId) {
    const trail = [];
    const seen = new Set();
    let curr = this.getById(categoryId);
    while (curr && !seen.has(Number(curr.id))) {
      seen.add(Number(curr.id));
      trail.unshift(curr);
      curr = curr.parent_id ? this.getById(curr.parent_id) : null;
    }
    return trail;
  },

  /**
   * Counts papers linked to this topic (primary category_id, subtopic_id, or related_category_ids).
   */
  getPaperCount(categoryId, { includeDescendants = false } = {}) {
    const targetIds = new Set(includeDescendants ? this.getDescendantIds(categoryId) : [Number(categoryId)]);
    return DataRepository.getAll('papers').filter((p) => {
      if (targetIds.has(Number(p.category_id))) return true;
      if (p.subtopic_id && targetIds.has(Number(p.subtopic_id))) return true;
      if (Array.isArray(p.related_category_ids) && p.related_category_ids.some((rid) => targetIds.has(Number(rid)))) {
        return true;
      }
      return false;
    }).length;
  },

  /**
   * Comprehensive statistics for Admin & Researcher Dashboards.
   */
  getStats() {
    const all = DataRepository.getAll('categories');
    const items = all.map((c) => ({
      ...c,
      directPaperCount: this.getPaperCount(c.id, { includeDescendants: false }),
      totalPaperCount: this.getPaperCount(c.id, { includeDescendants: true }),
      childCount: all.filter((ch) => Number(ch.parent_id) === Number(c.id)).length
    }));
    const sortedByUse = [...items].sort((a, b) => b.totalPaperCount - a.totalPaperCount);
    return {
      totalTopics: all.length,
      rootTopics: all.filter((c) => !c.parent_id).length,
      subtopics: all.filter((c) => Boolean(c.parent_id)).length,
      activeTopics: all.filter((c) => c.is_active).length,
      inactiveTopics: all.filter((c) => !c.is_active).length,
      topUsed: sortedByUse.filter((c) => c.totalPaperCount > 0).slice(0, 8),
      unusedTopics: items.filter((c) => c.totalPaperCount === 0),
      items
    };
  },

  canManageCategories(user, perm = 'categories.create') {
    if (!user) return false;
    return PermissionService.isAdmin(user) || PermissionService.hasRbacPermission(user, perm);
  },

  createCategory(adminUser, { name, name_en = '', parent_id = null, description = '', icon = 'tag' }) {
    if (!this.canManageCategories(adminUser, 'categories.create')) {
      return { ok: false, error: 'فقط مدیر سامانه یا کاربر دارای مجوز می‌تواند موضوع جدید ایجاد کند.' };
    }
    const cleanName = (name || '').trim();
    if (cleanName.length < 2) {
      return { ok: false, field: 'name', error: 'نام فارسی موضوع باید حداقل ۲ کاراکتر باشد.' };
    }
    const exists = DataRepository.getAll('categories').some(
      (c) => normalizeText(c.name) === normalizeText(cleanName)
    );
    if (exists) {
      return { ok: false, field: 'name', error: 'این موضوع قبلاً ثبت شده است (قید یکتایی نام موضوع).' };
    }

    const parsedParent = parent_id ? Number(parent_id) : null;
    if (parsedParent && !this.getById(parsedParent)) {
      return { ok: false, field: 'parent_id', error: 'موضوع والد انتخاب‌شده یافت نشد.' };
    }

    const now = new Date().toISOString();
    const cat = DataRepository.insert('categories', {
      name: cleanName,
      name_en: (name_en || '').trim(),
      slug: slugify(name_en || cleanName) || `topic-${Date.now()}`,
      parent_id: parsedParent,
      description: (description || '').trim(),
      icon: icon || (parsedParent ? 'tag' : 'sparkle'),
      is_active: true,
      created_by: adminUser.id,
      created_at: now,
      updated_at: now
    });
    this.recordHistory(adminUser.id, 'CREATED', cat.id, cleanName, `ایجاد موضوع علمی «${cleanName}»`);
    DataRepository.logActivity(adminUser.id, 'CATEGORY_CREATED', 'Category', cat.id, `ایجاد موضوع علمی «${cleanName}»`);
    return { ok: true, category: cat };
  },

  updateCategory(adminUser, categoryId, { name, name_en, parent_id, description, icon }) {
    if (!this.canManageCategories(adminUser, 'categories.edit')) {
      return { ok: false, error: 'شما مجوز ویرایش موضوعات را ندارید.' };
    }
    const existing = this.getById(categoryId);
    if (!existing) return { ok: false, error: 'موضوع مورد نظر یافت نشد.' };

    const cleanName = (name ?? existing.name ?? '').trim();
    if (cleanName.length < 2) {
      return { ok: false, field: 'name', error: 'نام فارسی موضوع باید حداقل ۲ کاراکتر باشد.' };
    }
    const duplicate = DataRepository.getAll('categories').some(
      (c) => Number(c.id) !== Number(categoryId) && normalizeText(c.name) === normalizeText(cleanName)
    );
    if (duplicate) {
      return { ok: false, field: 'name', error: 'موضوع دیگری با این نام وجود دارد.' };
    }

    let nextParent = parent_id !== undefined ? (parent_id ? Number(parent_id) : null) : existing.parent_id;
    if (nextParent !== null) {
      if (Number(nextParent) === Number(categoryId)) {
        return { ok: false, field: 'parent_id', error: 'یک موضوع نمی‌تواند والد خودش باشد.' };
      }
      const descendants = this.getDescendantIds(categoryId);
      if (descendants.includes(Number(nextParent))) {
        return { ok: false, field: 'parent_id', error: 'امکان ایجاد حلقه در سلسله‌مراتب موضوعات وجود ندارد.' };
      }
      if (!this.getById(nextParent)) {
        return { ok: false, field: 'parent_id', error: 'موضوع والد انتخاب‌شده یافت نشد.' };
      }
    }

    const updated = DataRepository.update('categories', categoryId, {
      name: cleanName,
      name_en: name_en !== undefined ? String(name_en || '').trim() : existing.name_en || '',
      slug: slugify((name_en !== undefined ? name_en : existing.name_en) || cleanName) || `topic-${categoryId}`,
      parent_id: nextParent,
      description: description !== undefined ? String(description || '').trim() : existing.description || '',
      icon: icon || existing.icon || 'tag',
      updated_at: new Date().toISOString()
    });
    this.recordHistory(adminUser.id, 'UPDATED', updated.id, cleanName, `ویرایش مشخصات موضوع «${cleanName}»`);
    DataRepository.logActivity(adminUser.id, 'CATEGORY_UPDATED', 'Category', updated.id, `ویرایش موضوع علمی «${cleanName}»`);
    return { ok: true, category: updated };
  },

  toggleStatus(adminUser, categoryId) {
    if (!this.canManageCategories(adminUser, 'categories.edit')) {
      return { ok: false, error: 'شما مجوز تغییر وضعیت موضوعات را ندارید.' };
    }
    const cat = this.getById(categoryId);
    if (!cat) return { ok: false, error: 'موضوع یافت نشد.' };
    const nextState = !cat.is_active;
    DataRepository.update('categories', categoryId, {
      is_active: nextState,
      updated_at: new Date().toISOString()
    });
    this.recordHistory(adminUser.id, nextState ? 'RESTORED' : 'DEACTIVATED', cat.id, cat.name, `${nextState ? 'بازیابی و فعال‌سازی' : 'غیرفعال‌سازی'} موضوع «${cat.name}»`);
    DataRepository.logActivity(
      adminUser.id,
      'CATEGORY_TOGGLED',
      'Category',
      cat.id,
      `${nextState ? 'فعال‌سازی' : 'غیرفعال‌سازی'} موضوع «${cat.name}»`
    );
    return { ok: true, is_active: nextState };
  },

  /**
   * Dependency-guarded deletion: prevents deleting a topic that has linked papers or child subtopics.
   */
  deleteCategory(adminUser, categoryId) {
    if (!this.canManageCategories(adminUser, 'categories.delete')) {
      return { ok: false, error: 'شما مجوز حذف موضوعات را ندارید.' };
    }
    const cat = this.getById(categoryId);
    if (!cat) return { ok: false, error: 'موضوع یافت نشد.' };

    const childCount = DataRepository.getAll('categories').filter(
      (c) => Number(c.parent_id) === Number(categoryId)
    ).length;
    if (childCount > 0) {
      return {
        ok: false,
        error: `این موضوع دارای ${childCount} زیرموضوع است. ابتدا زیرموضوع‌ها را منتقل یا حذف کنید.`
      };
    }

    const paperCount = this.getPaperCount(categoryId, { includeDescendants: false });
    if (paperCount > 0) {
      return {
        ok: false,
        error: `امکان حذف وجود ندارد؛ ${paperCount} مقاله به این موضوع متصل است. می‌توانید آن را غیرفعال کنید.`
      };
    }

    // Remove from users' research_interests cleanly
    DataRepository.getAll('users').forEach((u) => {
      if (Array.isArray(u.research_interests) && u.research_interests.includes(Number(categoryId))) {
        DataRepository.update('users', u.id, {
          research_interests: u.research_interests.filter((id) => Number(id) !== Number(categoryId))
        });
      }
    });

    DataRepository.remove('categories', categoryId);
    this.recordHistory(adminUser.id, 'DELETED', categoryId, cat.name, `حذف موضوع علمی «${cat.name}»`);
    DataRepository.logActivity(adminUser.id, 'CATEGORY_DELETED', 'Category', categoryId, `حذف موضوع علمی «${cat.name}»`);
    return { ok: true };
  }
,

  recordHistory(actorId, action, topicId, topicName, details) {
    DataRepository.insert('activityLogs', {
      user_id: Number(actorId),
      action: `CATEGORY_${action}`,
      entity_type: 'CATEGORY',
      entity_id: topicId ? Number(topicId) : null,
      description: `${topicName ? topicName + ' — ' : ''}${details || ''}`,
      created_at: new Date().toISOString()
    });
  },

  getHistory() {
    return (DataRepository.getAll('activityLogs') || [])
      .filter((l) => l.entity_type === 'CATEGORY')
      .map((l) => ({
        id: l.id,
        actor_id: l.user_id,
        action: String(l.action || '').replace(/^CATEGORY_/, ''),
        topic_id: l.entity_id,
        topic_name: (l.description || '').split(' — ')[0] || 'موضوع علمی',
        details: l.description || '',
        created_at: l.created_at
      }))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  /**
   * Moves a topic to a different parent (or root if newParentId is null), preventing cycles.
   */
  moveCategory(adminUser, categoryId, newParentId) {
    if (!this.canManageCategories(adminUser, 'categories.edit')) {
      return { ok: false, error: 'شما مجوز انتقال موضوعات را ندارید.' };
    }
    const cat = this.getById(categoryId);
    if (!cat) return { ok: false, error: 'موضوع مورد نظر یافت نشد.' };
    const targetParent = newParentId ? Number(newParentId) : null;
    if (targetParent !== null) {
      if (targetParent === Number(categoryId)) {
        return { ok: false, error: 'یک موضوع نمی‌تواند زیرمجموعه خودش شود.' };
      }
      if (this.getDescendantIds(categoryId).includes(targetParent)) {
        return { ok: false, error: 'امکان انتقال موضوع به یکی از زیرموضوع‌های خودش وجود ندارد.' };
      }
      if (!this.getById(targetParent)) {
        return { ok: false, error: 'موضوع والد مقصد یافت نشد.' };
      }
    }
    const oldParentName = cat.parent_id ? (this.getById(cat.parent_id)?.name || '—') : 'ریشه (حوزه اصلی)';
    const newParentName = targetParent ? (this.getById(targetParent)?.name || '—') : 'ریشه (حوزه اصلی)';
    const updated = DataRepository.update('categories', categoryId, {
      parent_id: targetParent,
      updated_at: new Date().toISOString()
    });
    this.recordHistory(
      adminUser.id,
      'MOVED',
      cat.id,
      cat.name,
      `انتقال موضوع «${cat.name}» از «${oldParentName}» به «${newParentName}»`
    );
    DataRepository.logActivity(adminUser.id, 'CATEGORY_MOVED', 'Category', cat.id, `انتقال موضوع «${cat.name}» به «${newParentName}»`);
    return { ok: true, category: updated };
  },

  /**
   * Merges duplicate/overlapping topic (sourceId) into targetId cleanly:
   * - Reassigns all papers (category_id, subtopic_id, related_category_ids)
   * - Reassigns all child subtopics
   * - Reassigns all users' research_interests
   * - Removes source topic & records history
   */
  mergeCategories(adminUser, sourceId, targetId) {
    if (!this.canManageCategories(adminUser, 'categories.edit')) {
      return { ok: false, error: 'شما مجوز ادغام موضوعات را ندارید.' };
    }
    const srcId = Number(sourceId);
    const dstId = Number(targetId);
    if (!srcId || !dstId || srcId === dstId) {
      return { ok: false, error: 'موضوع مبدأ و مقصد باید دو موضوع متفاوت باشند.' };
    }
    const source = this.getById(srcId);
    const target = this.getById(dstId);
    if (!source || !target) {
      return { ok: false, error: 'موضوع مبدأ یا مقصد یافت نشد.' };
    }
    if (this.getDescendantIds(srcId).includes(dstId)) {
      return { ok: false, error: 'نمی‌توان یک موضوع والد را در یکی از زیرموضوع‌های خودش ادغام کرد.' };
    }

    let movedPapers = 0;
    DataRepository.getAll('papers').forEach((p) => {
      let changed = false;
      const patch = {};
      if (Number(p.category_id) === srcId) {
        patch.category_id = dstId;
        changed = true;
      }
      if (Number(p.subtopic_id) === srcId) {
        patch.subtopic_id = dstId === Number(patch.category_id ?? p.category_id) ? null : dstId;
        changed = true;
      }
      if (Array.isArray(p.related_category_ids) && p.related_category_ids.includes(srcId)) {
        const nextPrimary = Number(patch.category_id ?? p.category_id);
        patch.related_category_ids = Array.from(
          new Set(p.related_category_ids.map((id) => (Number(id) === srcId ? dstId : Number(id))).filter((id) => id !== nextPrimary))
        );
        changed = true;
      }
      if (changed) {
        DataRepository.update('papers', p.id, patch);
        movedPapers++;
      }
    });

    // Re-parent child subtopics of source -> target
    let movedChildren = 0;
    DataRepository.getAll('categories').forEach((c) => {
      if (Number(c.parent_id) === srcId) {
        DataRepository.update('categories', c.id, { parent_id: dstId, updated_at: new Date().toISOString() });
        movedChildren++;
      }
    });

    // Migrate user research_interests
    DataRepository.getAll('users').forEach((u) => {
      if (Array.isArray(u.research_interests) && u.research_interests.includes(srcId)) {
        const nextInts = Array.from(new Set(u.research_interests.map((id) => (Number(id) === srcId ? dstId : Number(id)))));
        DataRepository.update('users', u.id, { research_interests: nextInts });
      }
    });

    DataRepository.remove('categories', srcId);
    this.recordHistory(
      adminUser.id,
      'MERGED',
      dstId,
      target.name,
      `ادغام موضوع «${source.name}» در «${target.name}» (${movedPapers} مقاله و ${movedChildren} زیرموضوع منتقل شد)`
    );
    DataRepository.logActivity(adminUser.id, 'CATEGORY_MERGED', 'Category', dstId, `ادغام «${source.name}» در «${target.name}»`);
    return { ok: true, movedPapers, movedChildren, target };
  },

  /**
   * Researcher suggests a new CS/CE/IT topic (starts as PENDING until Admin approves).
   */
  submitSuggestion(user, { name, name_en = '', description = '', suggested_parent_id = null, reason = '' }) {
    if (!user) return { ok: false, error: 'برای پیشنهاد موضوع جدید ابتدا وارد حساب کاربری شوید.' };
    const cleanName = (name || '').trim();
    const cleanReason = (reason || '').trim();
    if (cleanName.length < 2) {
      return { ok: false, field: 'name', error: 'نام فارسی موضوع پیشنهادی باید حداقل ۲ کاراکتر باشد.' };
    }
    if (cleanReason.length < 5) {
      return { ok: false, field: 'reason', error: 'لطفاً دلیل پیشنهاد موضوع جدید را کوتاه توضیح دهید (حداقل ۵ کاراکتر).' };
    }
    const existing = DataRepository.getAll('categories').some(
      (c) => normalizeText(c.name) === normalizeText(cleanName) && (suggested_parent_id ? Number(c.parent_id) === Number(suggested_parent_id) : true)
    );
    if (existing) {
      return { ok: false, field: 'name', error: 'این موضوع هم‌اکنون در ساختار حوزه‌های علمی سامانه وجود دارد.' };
    }
    const pendingDup = (DataRepository.getAll('topicSuggestions') || []).some(
      (s) => s.status === 'PENDING' && normalizeText(s.name) === normalizeText(cleanName)
    );
    if (pendingDup) {
      return { ok: false, field: 'name', error: 'پیشنهاد مشابهی هم‌اکنون در صف بررسی مدیر قرار دارد.' };
    }

    const suggestion = DataRepository.insert('topicSuggestions', {
      name: cleanName,
      name_en: (name_en || '').trim(),
      description: (description || '').trim(),
      suggested_parent_id: suggested_parent_id ? Number(suggested_parent_id) : null,
      reason: cleanReason,
      submitted_by: Number(user.id),
      status: 'PENDING',
      reviewed_by: null,
      review_note: '',
      created_category_id: null,
      created_at: new Date().toISOString(),
      reviewed_at: null
    });
    DataRepository.logActivity(user.id, 'TOPIC_SUGGESTED', 'TopicSuggestion', suggestion.id, `پیشنهاد موضوع جدید «${cleanName}»`);
    return { ok: true, suggestion };
  },

  getSuggestions({ status = '' } = {}) {
    let list = [...(DataRepository.getAll('topicSuggestions') || [])];
    if (status) list = list.filter((s) => s.status === status);
    return list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  approveSuggestion(adminUser, suggestionId, overrides = {}) {
    if (!this.canManageCategories(adminUser, 'categories.create')) {
      return { ok: false, error: 'فقط مدیر دارای مجوز می‌تواند پیشنهاد موضوع را تأیید کند.' };
    }
    const sug = DataRepository.getById('topicSuggestions', suggestionId);
    if (!sug) return { ok: false, error: 'پیشنهاد مورد نظر یافت نشد.' };
    if (sug.status !== 'PENDING') return { ok: false, error: 'این پیشنهاد قبلاً بررسی شده است.' };

    const createRes = this.createCategory(adminUser, {
      name: overrides.name ?? sug.name,
      name_en: overrides.name_en ?? sug.name_en,
      parent_id: overrides.parent_id !== undefined ? overrides.parent_id : sug.suggested_parent_id,
      description: overrides.description ?? sug.description,
      icon: overrides.icon || (sug.suggested_parent_id ? 'tag' : 'sparkle')
    });
    if (!createRes.ok) return createRes;

    const updatedSug = DataRepository.update('topicSuggestions', sug.id, {
      status: 'APPROVED',
      reviewed_by: Number(adminUser.id),
      review_note: (overrides.review_note || 'تأیید و به ساختار حوزه‌های علمی سامانه افزوده شد.').trim(),
      created_category_id: createRes.category.id,
      reviewed_at: new Date().toISOString()
    });
    this.recordHistory(
      adminUser.id,
      'SUGGESTION_APPROVED',
      createRes.category.id,
      createRes.category.name,
      `تأیید پیشنهاد کاربر و افزودن موضوع «${createRes.category.name}»`
    );
    return { ok: true, suggestion: updatedSug, category: createRes.category };
  },

  rejectSuggestion(adminUser, suggestionId, reviewNote = '') {
    if (!this.canManageCategories(adminUser, 'categories.create')) {
      return { ok: false, error: 'فقط مدیر دارای مجوز می‌تواند پیشنهاد موضوع را رد کند.' };
    }
    const sug = DataRepository.getById('topicSuggestions', suggestionId);
    if (!sug) return { ok: false, error: 'پیشنهاد مورد نظر یافت نشد.' };
    if (sug.status !== 'PENDING') return { ok: false, error: 'این پیشنهاد قبلاً بررسی شده است.' };

    const updatedSug = DataRepository.update('topicSuggestions', sug.id, {
      status: 'REJECTED',
      reviewed_by: Number(adminUser.id),
      review_note: (reviewNote || 'با ساختار فعلی حوزه‌های علمی همپوشانی دارد یا خارج از محدوده است.').trim(),
      reviewed_at: new Date().toISOString()
    });
    this.recordHistory(
      adminUser.id,
      'SUGGESTION_REJECTED',
      sug.id,
      sug.name,
      `رد پیشنهاد موضوع «${sug.name}» — ${updatedSug.review_note}`
    );
    return { ok: true, suggestion: updatedSug };
  }
};

export const PaperService = {
  /**
   * Returns all papers accessible to the user (BR-01 & BR-03)
   */
  getAccessiblePapers(user) {
    if (!user) return [];
    const allPapers = DataRepository.getAll('papers');
    if (PermissionService.isAdmin(user)) return allPapers;

    const activeSharedIds = new Set(
      DataRepository.getAll('shares')
        .filter((s) => Number(s.recipient_id) === Number(user.id) && !s.is_revoked)
        .map((s) => Number(s.paper_id))
    );

    return allPapers.filter((p) => Number(p.owner_id) === Number(user.id) || activeSharedIds.has(Number(p.id)));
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
   * Returns accessible papers related by primary topic, subtopic, or related_category_ids.
   */
  getRelatedPapers(user, paperId, limit = 4) {
    const target = DataRepository.getById('papers', paperId);
    if (!target) return [];
    const targetTopics = new Set([
      Number(target.category_id),
      ...(target.subtopic_id ? [Number(target.subtopic_id)] : []),
      ...(Array.isArray(target.related_category_ids) ? target.related_category_ids.map(Number) : [])
    ]);
    const accessible = this.getAccessiblePapers(user).filter((p) => Number(p.id) !== Number(target.id));
    return accessible
      .map((p) => {
        const pTopics = [
          Number(p.category_id),
          ...(p.subtopic_id ? [Number(p.subtopic_id)] : []),
          ...(Array.isArray(p.related_category_ids) ? p.related_category_ids.map(Number) : [])
        ];
        const overlap = pTopics.filter((id) => targetTopics.has(id)).length;
        return { paper: p, overlap };
      })
      .filter((x) => x.overlap > 0)
      .sort((a, b) => b.overlap - a.overlap || b.paper.publication_year - a.paper.publication_year)
      .slice(0, limit)
      .map((x) => x.paper);
  },

  /**
   * BR-02: Per-owner duplicate detection (DOI if present, otherwise normalized title + publication_year)
   */
  findDuplicateForOwner(ownerId, { title, publicationYear, doi }, excludePaperId = null) {
    const ownerPapers = DataRepository.getAll('papers').filter(
      (p) => Number(p.owner_id) === Number(ownerId) && Number(p.id) !== Number(excludePaperId)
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
      return { ok: false, field: 'category_id', error: 'لطفاً یک موضوع علمی اصلی انتخاب کنید.' };
    }
    const cat = CategoryService.getById(data.category_id);
    if (!cat || (!cat.is_active && (!isEdit || Number(existingPaper?.category_id) !== Number(cat.id)))) {
      return { ok: false, field: 'category_id', error: 'موضوع انتخاب‌شده فعال نیست.' };
    }
    if (data.subtopic_id) {
      const sub = CategoryService.getById(data.subtopic_id);
      if (!sub || (!sub.is_active && (!isEdit || Number(existingPaper?.subtopic_id) !== Number(sub.id)))) {
        return { ok: false, field: 'subtopic_id', error: 'زیرموضوع انتخاب‌شده معتبر یا فعال نیست.' };
      }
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
    if (!user || (!PermissionService.isResearcher(user) && !PermissionService.hasRbacPermission(user, 'papers.create'))) {
      return { ok: false, error: 'تنها پژوهشگران یا کاربران دارای مجوز می‌توانند مقاله جدید ثبت کنند.' };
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

    const relatedIds = Array.from(
      new Set(
        (Array.isArray(payload.related_category_ids) ? payload.related_category_ids : [])
          .map(Number)
          .filter((id) => id && id !== Number(payload.category_id) && Boolean(CategoryService.getById(id)))
      )
    );

    const now = new Date().toISOString();
    const paper = DataRepository.insert('papers', {
      id: newId,
      owner_id: user.id,
      category_id: Number(payload.category_id),
      subtopic_id: payload.subtopic_id ? Number(payload.subtopic_id) : null,
      related_category_ids: relatedIds,
      title: payload.title.trim(),
      title_en: (payload.title_en || '').trim(),
      authors: payload.authors.trim(),
      publication_year: Number(payload.publication_year),
      doi: normalizeDoi(payload.doi),
      abstract: (payload.abstract || '').trim(),
      keywords: normalizeKeywords(payload.keywords),
      paper_type: (payload.paper_type || 'پژوهشی').trim(),
      venue: (payload.venue || '').trim(),
      access_status: payload.access_status || 'PRIVATE',
      additional_info: (payload.additional_info || '').trim(),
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

    const relatedIds =
      payload.related_category_ids !== undefined
        ? Array.from(
            new Set(
              (Array.isArray(payload.related_category_ids) ? payload.related_category_ids : [])
                .map(Number)
                .filter((id) => id && id !== Number(payload.category_id) && Boolean(CategoryService.getById(id)))
            )
          )
        : existing.related_category_ids || [];

    const updated = DataRepository.update('papers', existing.id, {
      category_id: Number(payload.category_id),
      subtopic_id: payload.subtopic_id !== undefined ? (payload.subtopic_id ? Number(payload.subtopic_id) : null) : existing.subtopic_id || null,
      related_category_ids: relatedIds,
      title: payload.title.trim(),
      title_en: payload.title_en !== undefined ? (payload.title_en || '').trim() : existing.title_en || '',
      authors: payload.authors.trim(),
      publication_year: Number(payload.publication_year),
      doi: normalizeDoi(payload.doi),
      abstract: payload.abstract !== undefined ? (payload.abstract || '').trim() : existing.abstract || '',
      keywords: payload.keywords !== undefined ? normalizeKeywords(payload.keywords) : existing.keywords || [],
      paper_type: payload.paper_type !== undefined ? (payload.paper_type || 'پژوهشی').trim() : existing.paper_type || 'پژوهشی',
      venue: payload.venue !== undefined ? (payload.venue || '').trim() : existing.venue || '',
      access_status: payload.access_status !== undefined ? payload.access_status : existing.access_status || 'PRIVATE',
      additional_info: payload.additional_info !== undefined ? (payload.additional_info || '').trim() : existing.additional_info || '',
      paper_url: payload.paper_url ? payload.paper_url.trim() : null,
      updated_at: new Date().toISOString(),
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
   * FR-05: Full-text search (title, title_en, authors, keywords, topic names, summary)
   * + hierarchical category/subtopic/status/scope filter + sort + pagination
   */
  searchAndFilter(
    user,
    { search = '', categoryId = '', subtopicId = '', status = '', year = '', scope = 'all', sort = 'newest', page = 1, pageSize = 6 } = {}
  ) {
    let papers = this.getAccessiblePapers(user);
    const summaries = DataRepository.getAll('summaries');
    const categories = DataRepository.getAll('categories');
    const catMap = new Map(categories.map((c) => [Number(c.id), c]));
    const progressList = DataRepository.getAll('readingProgress').filter((r) => Number(r.user_id) === Number(user.id));
    const progressMap = new Map(progressList.map((r) => [r.paper_id, r.status]));
    const summaryMap = new Map(summaries.map((s) => [s.paper_id, s]));
    const shareCountMap = new Map();
    DataRepository.getAll('shares')
      .filter((s) => !s.is_revoked)
      .forEach((s) => shareCountMap.set(s.paper_id, (shareCountMap.get(s.paper_id) || 0) + 1));
    const commentCountMap = new Map();
    DataRepository.getAll('comments').forEach((c) => commentCountMap.set(c.paper_id, (commentCountMap.get(c.paper_id) || 0) + 1));

    if (scope === 'owned') {
      papers = papers.filter((p) => Number(p.owner_id) === Number(user.id));
    } else if (scope === 'shared') {
      papers = papers.filter((p) => Number(p.owner_id) !== Number(user.id));
    }

    if (categoryId) {
      const allowedIds = new Set(CategoryService.getDescendantIds(Number(categoryId)));
      papers = papers.filter(
        (p) =>
          allowedIds.has(Number(p.category_id)) ||
          (p.subtopic_id && allowedIds.has(Number(p.subtopic_id))) ||
          (Array.isArray(p.related_category_ids) && p.related_category_ids.some((rid) => allowedIds.has(Number(rid))))
      );
    }

    if (subtopicId) {
      const subIds = new Set(CategoryService.getDescendantIds(Number(subtopicId)));
      papers = papers.filter(
        (p) =>
          subIds.has(Number(p.category_id)) ||
          (p.subtopic_id && subIds.has(Number(p.subtopic_id))) ||
          (Array.isArray(p.related_category_ids) && p.related_category_ids.some((rid) => subIds.has(Number(rid))))
      );
    }

    if (status) {
      papers = papers.filter((p) => (progressMap.get(p.id) || READING_STATUS.QUEUED) === status);
    }

    if (year) {
      const yrNum = Number(year);
      if (yrNum) papers = papers.filter((p) => Number(p.publication_year) === yrNum);
    }

    if (search.trim()) {
      const q = normalizeText(search);
      papers = papers.filter((p) => {
        const sum = summaryMap.get(p.id);
        const cat = catMap.get(Number(p.category_id));
        const sub = p.subtopic_id ? catMap.get(Number(p.subtopic_id)) : null;
        return (
          normalizeText(p.title).includes(q) ||
          normalizeText(p.title_en || '').includes(q) ||
          normalizeText(p.authors).includes(q) ||
          normalizeText(p.doi || '').includes(q) ||
          normalizeText(p.venue || '').includes(q) ||
          normalizeText((p.keywords || []).join(' ')).includes(q) ||
          normalizeText(cat?.name || '').includes(q) ||
          normalizeText(cat?.name_en || '').includes(q) ||
          normalizeText(sub?.name || '').includes(q) ||
          normalizeText(sum?.summary_text || '').includes(q) ||
          normalizeText(sum?.key_findings || '').includes(q)
        );
      });
    }

    // Sorting
    if (sort === 'newest') {
      papers.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    } else if (sort === 'oldest') {
      papers.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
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
      isOwner: Number(p.owner_id) === Number(user.id),
      shareCount: shareCountMap.get(p.id) || 0,
      commentCount: commentCountMap.get(p.id) || 0
    }));

    return { items, total, page, pageSize };
  }
};
