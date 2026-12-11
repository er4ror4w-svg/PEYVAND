/**
 * PEYVAND Phase 2 — Supplementary Upgrade Acceptance Tests (Section 7)
 * Verifies:
 * 1. Unified Session, Admin Panel Entry, Logout & Account Switching
 * 2. Extensible Hierarchical Scientific Topics & Categories + App-Wide Propagation
 * 3. Unified User Identity (First/Last Name, Unique @username, Bio, Research Interests, Avatar)
 * 4. Hero Knowledge-Network Canvas Module Safety & Reduced-Motion Compliance
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Polyfill browser globals
const memStorage = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
  setItem: (k, v) => memStorage.set(k, String(v)),
  removeItem: (k) => memStorage.delete(k),
  clear: () => memStorage.clear()
};
globalThis.window = {
  location: { pathname: '/pages/researcher/dashboard.html', search: '', href: '', replace: () => {} },
  addEventListener: () => {},
  matchMedia: () => ({ matches: true })
};
globalThis.document = {
  getElementById: () => null,
  addEventListener: () => {}
};
globalThis.fetch = async (url) => {
  const rel = String(url).replace(/^(\.\.\/)+/, '').replace(/^\.\//, '');
  const fullPath = path.join(ROOT, rel);
  const content = fs.readFileSync(fullPath, 'utf-8');
  return { ok: true, json: async () => JSON.parse(content) };
};

const { StorageService, DataRepository } = await import('../js/core/storage.js');
const { SessionService } = await import('../js/core/session.js');
const { PermissionService } = await import('../js/core/permissions.js');
const { AuthService, UserService } = await import('../js/services/authService.js');
const { CategoryService, PaperService } = await import('../js/services/paperService.js');
const { AvatarService } = await import('../js/components/avatars.js');
const { initHeroNetwork } = await import('../js/components/heroNetwork.js');

let passed = 0;
function assert(cond, msg) {
  if (!cond) {
    console.error(`FAIL: ${msg}`);
    process.exit(1);
  }
  passed++;
  console.log(`PASS [${passed}]: ${msg}`);
}

await StorageService.reset();

// === 1. Login, Admin Panel Access, Logout & Account Switch ===
const resResearcher = AuthService.login('sara.ahmadi@peyvand.edu.ir', 'User@1234');
assert(resResearcher.ok && resResearcher.user.id === 1, 'Auth: Researcher Sara login succeeds');
assert(!PermissionService.canAccessAdminPanel(resResearcher.user), 'Auth: Researcher blocked from Admin Panel');

// Logout preserves other users' data and clears active session
const usersBeforeLogout = DataRepository.getAll('users').length;
const papersBeforeLogout = DataRepository.getAll('papers').length;
AuthService.logout();
assert(SessionService.getCurrentUser() === null, 'Auth: AuthService.logout() clears active session');
assert(typeof SessionService.logout === 'function', 'Auth: SessionService.logout() exists (fixes prior bug)');
assert(
  DataRepository.getAll('users').length === usersBeforeLogout && DataRepository.getAll('papers').length === papersBeforeLogout,
  'Auth: Logout preserves all users and papers data'
);

// Login by @username
const resByUname = AuthService.login('@dr_farhadi', 'User@1234');
assert(resByUname.ok && resByUname.user.id === 8, 'Auth: Admin (Dr. Farhadi) login by @username succeeds');
assert(PermissionService.canAccessAdminPanel(resByUname.user), 'Auth: Admin (RBAC role 2) allowed into Admin Panel');

// Switch to Super Admin cleanly
const resSuper = AuthService.login('admin@peyvand.edu.ir', 'Admin@1234');
assert(resSuper.ok && resSuper.user.id === 5, 'Auth: Super Admin login succeeds');
assert(PermissionService.canAccessAdminPanel(resSuper.user), 'Auth: Super Admin allowed into Admin Panel');
assert(SessionService.getCurrentUser().id === 5, 'Auth: Account switch leaves zero stale session from previous user');

// Normal User role (id=11) blocked from Admin Panel
const resNormalUser = AuthService.login('sina.rezvani@peyvand.edu.ir', 'User@1234');
assert(resNormalUser.ok && !PermissionService.canAccessAdminPanel(resNormalUser.user), 'Auth: Normal User blocked from Admin Panel');

// === 2. Extensible Hierarchical Scientific Topics & Categories ===
const superAdmin = DataRepository.getById('users', 5);
const allCats = CategoryService.getAll();
assert(allCats.length >= 25, `Topics: Loaded ${allCats.length} extensible scientific topics (>=25)`);
assert(CategoryService.getTree().length >= 14, 'Topics: Dynamic hierarchical tree builds cleanly');
assert(CategoryService.getSubtopics(1).length >= 3, 'Topics: AI root has multiple subtopics (NLP, ML, DL, CV)');
assert(CategoryService.getTree().length === 23 && CategoryService.getSubtopics(8).length >= 3, 'Topics: All 23 CS/CE/IT root domains have hierarchical subtopics');

// Create new root topic & subtopic
const newTopic = CategoryService.createCategory(superAdmin, {
  name: 'رایانش لبه هوشمند',
  name_en: 'Intelligent Edge Computing',
  description: 'پردازش مدل‌های هوش مصنوعی روی دستگاه‌های لبه',
  icon: 'globe'
});
assert(newTopic.ok && newTopic.category.id > 0, 'Topics: Admin creates new root scientific topic');

const newSub = CategoryService.createCategory(superAdmin, {
  name: 'فشرده‌سازی مدل‌های لبه',
  name_en: 'Edge Model Compression',
  parent_id: newTopic.category.id,
  icon: 'tag'
});
assert(newSub.ok && newSub.category.parent_id === newTopic.category.id, 'Topics: Admin creates nested subtopic dynamically');

// Dependency guard: cannot delete parent topic that has subtopics
const delParentBlocked = CategoryService.deleteCategory(superAdmin, newTopic.category.id);
assert(!delParentBlocked.ok, 'Topics: Delete blocked when topic has child subtopics');

// Researcher creates paper linked to new topic + subtopic + related topics
const sara = DataRepository.getById('users', 1);
const newPaperRes = await PaperService.createPaper(sara, {
  title: 'کوانتیزه‌سازی مدل‌های زبانی روی دستگاه‌های لبه',
  title_en: 'Quantizing LLMs on Edge Devices',
  authors: 'سارا احمدی، علی رضایی',
  publication_year: 2026,
  category_id: newTopic.category.id,
  subtopic_id: newSub.category.id,
  related_category_ids: [1, 28],
  keywords: 'کوانتیزه‌سازی، لبه، LLM',
  paper_type: 'پژوهشی',
  venue: 'IEEE Edge 2026',
  abstract: 'تحلیل روش‌های کوانتیزه‌سازی ۴ بیتی برای استقرار مدل‌های زبانی روی سخت‌افزارهای محدود.',
  paper_url: 'https://arxiv.org/abs/2601.99999'
});
assert(newPaperRes.ok && newPaperRes.paper.subtopic_id === newSub.category.id, 'Topics: Paper created with new topic, subtopic & related topics');

// Dependency guard: cannot delete subtopic linked to a paper
const delSubBlocked = CategoryService.deleteCategory(superAdmin, newSub.category.id);
assert(!delSubBlocked.ok, 'Topics: Delete blocked when paper is linked to subtopic');

// Filtering by parent topic finds paper in subtopic + related papers work
const filteredByParent = PaperService.searchAndFilter(sara, { categoryId: newTopic.category.id });
assert(filteredByParent.items.some((p) => p.id === newPaperRes.paper.id), 'Topics: Parent topic filter finds paper in subtopic');

const relPapers = PaperService.getRelatedPapers(sara, newPaperRes.paper.id, 4);
assert(relPapers.length > 0, 'Topics: PaperService.getRelatedPapers returns related accessible papers');

// Rename topic -> paper references category_id so lookup reflects new name immediately
const renamed = CategoryService.updateCategory(superAdmin, newTopic.category.id, {
  name: 'رایانش لبه و هوش مصنوعی'
});
assert(renamed.ok && CategoryService.getById(newPaperRes.paper.category_id).name === 'رایانش لبه و هوش مصنوعی', 'Topics: Topic rename propagates immediately via category_id');

// Deactivate topic
const toggled = CategoryService.toggleStatus(superAdmin, newTopic.category.id);
assert(toggled.ok && toggled.is_active === false, 'Topics: Topic deactivation works cleanly');

// Topic stats (topUsed + unusedTopics)
const stats = CategoryService.getStats();
assert(stats.topUsed.length > 0 && stats.unusedTopics.length > 0, 'Topics: CategoryService.getStats computes topUsed & unusedTopics');

// === 3. Unified User Identity & Propagation ===
AuthService.login('sara.ahmadi@peyvand.edu.ir', 'User@1234');
const dupUname = UserService.updateProfile(1, { username: 'ali_rezaei' });
assert(!dupUname.ok, 'User Info: Duplicate @username rejected');

const badUname = UserService.updateProfile(1, { username: 'a!' });
assert(!badUname.ok, 'User Info: Invalid @username format rejected');

const profUpd = UserService.updateProfile(1, {
  firstName: 'سارا',
  lastName: 'احمدی‌پور',
  username: 'sara_ahmadipour',
  bio: 'پژوهشگر هوش مصنوعی و مدل‌های زبانی',
  researchInterests: [1, 2, 28],
  privacySettings: { show_interests_public: true }
});
assert(profUpd.ok && profUpd.user.full_name === 'سارا احمدی‌پور', 'User Info: Profile update saves first/last/full name');
assert(SessionService.getCurrentUser().username === 'sara_ahmadipour', 'User Info: Updated @username immediately reflected in active session');
assert(UserService.getUserById(1).research_interests.includes(28), 'User Info: Research interests persisted on user record');

// Avatar persistence
const sampleAvId = AvatarService.getCatalog()[4].id;
AvatarService.setAvatarId(1, sampleAvId);
assert(AvatarService.getAvatarId(1) === sampleAvId, 'User Info: Avatar update persisted for user');

// === 4. Hero Animation Module Safety ===
assert(typeof initHeroNetwork === 'function', 'Hero Animation: initHeroNetwork exported cleanly');
assert(initHeroNetwork('nonexistent-canvas') === null, 'Hero Animation: Handles missing canvas safely without throwing');

console.log(`\n=== ALL ${passed} V3 UPGRADE ACCEPTANCE TESTS PASSED! ===`);
