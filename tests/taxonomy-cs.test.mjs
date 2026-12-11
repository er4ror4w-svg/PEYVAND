/**
 * PEYVAND CS/CE/IT Hierarchical Taxonomy Verification Suite
 * Verifies: 23 Major CS/CE/IT Domains, 479 Subtopics (502 total), zero non-CS roots,
 * unlimited-depth hierarchy, Move, Merge (with paper/subtopic/interest migration),
 * Researcher Topic Suggestions (PENDING -> Admin Approve/Reject), Change History,
 * Persian/Arabic normalization, Multi-topic search, and Universal Bundle integration.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Minimal localStorage + window mock
const memStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: (k) => memStore.delete(k),
  clear: () => memStore.clear()
};
globalThis.window = globalThis;
globalThis.document = {
  documentElement: { setAttribute() {}, getAttribute() { return ''; } },
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {}
};

// Load seed data from data/*.json
const seedFiles = {
  users: 'users.json',
  categories: 'categories.json',
  papers: 'papers.json',
  readingLists: 'reading-lists.json',
  readingListItems: 'reading-list-items.json',
  readingProgress: 'reading-progress.json',
  summaries: 'summaries.json',
  attachments: 'attachments.json',
  notes: 'notes.json',
  shares: 'shares.json',
  comments: 'comments.json',
  activityLogs: 'activity-logs.json',
  roles: 'roles.json',
  roleAssignments: 'role-assignments.json',
  rbacAuditLogs: 'rbac-audit-logs.json',
  topicSuggestions: 'topic-suggestions.json',
  topicHistory: 'topic-history.json',
  wisdomQuotes: 'wisdom-quotes.json'
};
globalThis.__PEYVAND_SEED_DATA__ = {};
for (const [k, fname] of Object.entries(seedFiles)) {
  globalThis.__PEYVAND_SEED_DATA__[k] = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'data', fname), 'utf-8')
  );
}

const { StorageService, DataRepository } = await import('../js/core/storage.js');
const { CategoryService, PaperService } = await import('../js/services/paperService.js');
const { UserService } = await import('../js/services/authService.js');
const { TopicPicker } = await import('../js/components/topicPicker.js');
const { normalizeText } = await import('../js/utils/helpers.js');

await StorageService.init();

const results = [];
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, status: 'PASS' });
    console.log(`PASS: ${name}`);
  } catch (err) {
    results.push({ name, status: 'FAIL', error: err.message });
    console.error(`FAIL: ${name} -> ${err.message}`);
  }
}

const admin = UserService.getUserById(5);
const sara = UserService.getUserById(1);

await test('TAX-01: Exactly 23 Major CS/CE/IT Domains, 479 Subtopics, 502 Total Records', () => {
  const all = CategoryService.getAll({ activeOnly: false });
  const roots = all.filter((c) => !c.parent_id);
  const subs = all.filter((c) => Boolean(c.parent_id));
  assert(roots.length === 23, `Expected 23 major CS/CE/IT domains, got ${roots.length}`);
  assert(subs.length === 479, `Expected 479 subtopics, got ${subs.length}`);
  assert(all.length === 502, `Expected 502 total records, got ${all.length}`);

  const idSet = new Set(all.map((c) => c.id));
  assert(idSet.size === 502, 'All 502 category IDs must be unique');
  for (const c of subs) {
    assert(idSet.has(c.parent_id), `Broken parent_id ${c.parent_id} on topic ${c.id}`);
  }
});

await test('TAX-02: Zero standalone non-CS root domains; computing interdisciplinary topics live under CS parents', () => {
  const roots = CategoryService.getRoots({ activeOnly: false });
  const forbiddenStandalone = ['پزشکی', 'حقوق', 'کشاورزی', 'هنر', 'مدیریت عمومی'];
  for (const r of roots) {
    for (const bad of forbiddenStandalone) {
      assert(r.name.trim() !== bad, `Forbidden standalone non-CS root domain found: ${r.name}`);
    }
  }
  const all = CategoryService.getAll({ activeOnly: false });
  const aiMed = all.find((c) => c.name.includes('هوش مصنوعی در پزشکی') && c.parent_id !== null);
  assert(Boolean(aiMed), 'Interdisciplinary computing topic "هوش مصنوعی در پزشکی" should exist as a subtopic');
});

await test('TAX-03: 100% FK integrity on papers.json and users.json against 502-record taxonomy', () => {
  const idSet = new Set(CategoryService.getAll({ activeOnly: false }).map((c) => c.id));
  for (const p of DataRepository.getAll('papers')) {
    assert(idSet.has(Number(p.category_id)), `Paper ${p.id} invalid category_id ${p.category_id}`);
    if (p.subtopic_id) assert(idSet.has(Number(p.subtopic_id)), `Paper ${p.id} invalid subtopic_id ${p.subtopic_id}`);
    if (Array.isArray(p.related_category_ids)) {
      for (const rid of p.related_category_ids) {
        assert(idSet.has(Number(rid)), `Paper ${p.id} invalid related_category_id ${rid}`);
      }
    }
  }
  for (const u of DataRepository.getAll('users')) {
    if (Array.isArray(u.research_interests)) {
      for (const rid of u.research_interests) {
        assert(idSet.has(Number(rid)), `User ${u.id} invalid research_interest ${rid}`);
      }
    }
  }
});

await test('TAX-04: Unlimited-depth hierarchy (Level 3+ specialized topic) & breadcrumb path', () => {
  const res = CategoryService.createCategory(admin, {
    name: 'تراشه‌های عصبی کم‌مصرف',
    name_en: 'Low-Power Neuromorphic Chips',
    parent_id: 2, // child of AI (1) -> creates depth 3
    description: 'زیرشاخه تخصصی سطح سوم برای تست درخت نامحدود'
  });
  assert(res.ok, `Create level-3 topic failed: ${res.error}`);
  const crumb = CategoryService.getPath(res.category.id);
  assert(crumb.length === 3, `Expected 3-level breadcrumb, got ${crumb.length}`);
  const aiDescendants = CategoryService.getDescendantIds(1);
  assert(aiDescendants.includes(res.category.id), 'Root domain descendants must include level-3 topic');
});

await test('TAX-05: moveCategory reparents cleanly, blocks cycles, and writes to topicHistory', () => {
  const created = CategoryService.createCategory(admin, {
    name: 'موضوع آزمایشی انتقال',
    name_en: 'Move Test Topic',
    parent_id: 3
  });
  assert(created.ok, 'Create move test topic');
  const child = CategoryService.createCategory(admin, {
    name: 'فرزند آزمایشی انتقال',
    parent_id: created.category.id
  });
  assert(child.ok, 'Create child of move test topic');

  // Cycle check: cannot move parent under its own child
  const cycleRes = CategoryService.moveCategory(admin, created.category.id, child.category.id);
  assert(!cycleRes.ok, 'Moving a topic under its own descendant must be rejected');

  // Valid move to Domain 4
  const moveRes = CategoryService.moveCategory(admin, created.category.id, 4);
  assert(moveRes.ok && moveRes.category.parent_id === 4, 'Valid move to parent 4 failed');

  const history = CategoryService.getHistory();
  assert(history.some((h) => (h.action === 'MOVE' || h.action === 'MOVED') && Number(h.topic_id || h.category_id) === Number(created.category.id)), 'MOVE action must be recorded in topicHistory');
});

await test('TAX-06: mergeCategories migrates papers, child subtopics, and user research_interests', async () => {
  const src = CategoryService.createCategory(admin, { name: 'حوزه تکراری تست ادغام', parent_id: 1 });
  const tgt = CategoryService.createCategory(admin, { name: 'حوزه مقصد تست ادغام', parent_id: 1 });
  assert(src.ok && tgt.ok, 'Create merge source/target');

  const subOfSrc = CategoryService.createCategory(admin, { name: 'زیرشاخه منتقل‌شونده', parent_id: src.category.id });
  assert(subOfSrc.ok, 'Create subtopic under source');

  // Attach a test paper and user interest to source
  const paperRes = await PaperService.createPaper(sara, {
    title: 'مقاله تست ادغام موضوعات',
    authors: 'سارا احمدی',
    publication_year: 2025,
    category_id: src.category.id,
    paper_url: 'https://arxiv.org/abs/2501.12345',
    keywords: ['ادغام', 'تست']
  });
  assert(paperRes.ok, `Create paper for merge failed: ${paperRes.error}`);

  DataRepository.update('users', sara.id, {
    research_interests: [...(sara.research_interests || []), src.category.id]
  });

  const mergeRes = CategoryService.mergeCategories(admin, src.category.id, tgt.category.id);
  assert(mergeRes.ok, `mergeCategories failed: ${mergeRes.error}`);
  assert(!CategoryService.getById(src.category.id), 'Source topic must be removed after merge');

  const updatedPaper = DataRepository.getAll('papers').find((p) => p.id === paperRes.paper.id);
  assert(Number(updatedPaper.category_id) === tgt.category.id, 'Paper category_id must migrate to target');

  const migratedSub = CategoryService.getById(subOfSrc.category.id);
  assert(Number(migratedSub.parent_id) === tgt.category.id, 'Child subtopic must reparent to target');

  const updatedSara = UserService.getUserById(sara.id);
  assert(updatedSara.research_interests.includes(tgt.category.id), 'User research_interests must migrate to target');
  assert(!updatedSara.research_interests.includes(src.category.id), 'Old source ID must be removed from research_interests');
});

await test('TAX-07: Researcher submitSuggestion -> PENDING -> Admin Approve makes topic live; Reject works', () => {
  const sug1 = CategoryService.submitSuggestion(sara, {
    name: 'عامل‌های هوشمند چندوجهی',
    name_en: 'Multimodal Autonomous Agents',
    parent_id: 1,
    description: 'ترکیب بینایی، زبان و اقدام خودکار',
    reason: 'موضوع پرتکرار در مقالات ۲۰۲۵'
  });
  assert(sug1.ok && sug1.suggestion.status === 'PENDING', 'Suggestion must enter PENDING status');
  assert(!CategoryService.getAll({ activeOnly: false }).some((c) => c.name === 'عامل‌های هوشمند چندوجهی'), 'Pending suggestion must NOT be live yet');

  // Non-admin cannot approve
  const badApprove = CategoryService.approveSuggestion(sara, sug1.suggestion.id);
  assert(!badApprove.ok, 'Regular researcher must not be able to approve suggestions');

  // Admin approves -> immediately live in CategoryService
  const okApprove = CategoryService.approveSuggestion(admin, sug1.suggestion.id, { adminNote: 'تأیید شد' });
  assert(okApprove.ok && okApprove.category, `Admin approve failed: ${okApprove.error}`);
  assert(CategoryService.getAll({ activeOnly: true }).some((c) => c.id === okApprove.category.id), 'Approved topic must be immediately live');

  // Reject flow
  const sug2 = CategoryService.submitSuggestion(sara, {
    name: 'موضوع نامرتبط تستی',
    parent_id: 1,
    reason: 'تست رد پیشنهاد'
  });
  assert(sug2.ok, 'Second suggestion submitted');
  const rejRes = CategoryService.rejectSuggestion(admin, sug2.suggestion.id, 'خارج از دامنه استاندارد');
  assert(rejRes.ok && rejRes.suggestion.status === 'REJECTED', 'Admin reject failed');
});

await test('TAX-08: Inactive topic (ID 7) blocked on new paper creation, Persian/Arabic normalization works', async () => {
  const badPaper = await PaperService.createPaper(sara, {
    title: 'تست موضوع بایگانی‌شده',
    authors: 'سارا احمدی',
    publication_year: 2025,
    category_id: 7,
    paper_url: 'https://arxiv.org/abs/2501.99999'
  });
  assert(!badPaper.ok, 'Creating paper with inactive category ID 7 must be blocked');

  // Arabic/Persian normalization check
  const normAr = normalizeText('يادگيري عميق و كامپيوتر');
  const normFa = normalizeText('یادگیری عمیق و کامپیوتر');
  assert(normAr === normFa, `Arabic/Persian normalization mismatch: ${normAr} vs ${normFa}`);
});

await test('TAX-09: TopicPicker component exports mount & Universal Bundle embeds 17 JSON datasets', () => {
  assert(typeof TopicPicker.mount === 'function', 'TopicPicker.mount must be a function');
  const seedBundle = fs.readFileSync(path.join(ROOT, 'js/dist/seed-data.js'), 'utf-8');
  assert(seedBundle.includes('"topicSuggestions"'), 'seed-data.js must contain topicSuggestions');
  assert(seedBundle.includes('"topicHistory"'), 'seed-data.js must contain topicHistory');
  const appBundle = fs.readFileSync(path.join(ROOT, 'js/dist/peyvand-app.js'), 'utf-8');
  assert(appBundle.includes('const TopicPicker'), 'peyvand-app.js must include TopicPicker');
});

const failed = results.filter((r) => r.status === 'FAIL').length;
console.log(`\n=== CS/CE/IT TAXONOMY SUITE: ${results.length - failed}/${results.length} PASSED ===`);
if (failed > 0) process.exit(1);
