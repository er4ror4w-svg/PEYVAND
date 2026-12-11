import fs from 'fs';
import path from 'path';

// Mock browser globals
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};
globalThis.window = { location: { pathname: '/index.html', search: '', href: '' } };
globalThis.fetch = async (url) => {
  const clean = url.replace(/^\.?\//, '');
  const content = fs.readFileSync(path.join(process.cwd(), clean), 'utf-8');
  return { ok: true, status: 200, json: async () => JSON.parse(content) };
};

const { StorageService, DataRepository } = await import('../js/core/storage.js');
const { AuthService, UserService } = await import('../js/services/authService.js');
const { RbacService } = await import('../js/services/rbacService.js');
const { AvatarService, AVATAR_CATALOG } = await import('../js/components/avatars.js');
const { PrivateNoteService } = await import('../js/services/studyService.js');
const { normalizeText } = await import('../js/utils/helpers.js');

let passed = 0;
const assert = (cond, msg) => {
  if (!cond) throw new Error('RBAC/SEARCH/AVATAR TEST FAILED: ' + msg);
  passed++;
  console.log(`PASS [${passed}]: ${msg}`);
};

await StorageService.init();

const superAdmin = AuthService.login('admin@peyvand.edu.ir', 'Admin@1234').user;
const sara = AuthService.login('sara.ahmadi@peyvand.edu.ir', 'User@1234').user;
const ali = AuthService.login('ali.rezaei@peyvand.edu.ir', 'User@1234').user;

// --- 1. RBAC TESTS ---
const initRoles = RbacService.getAllRoles();
assert(initRoles.length === 4, 'RBAC: 4 initial extensible roles loaded (Super Admin, Admin, Researcher, User)');
assert(RbacService.isSuperAdmin(superAdmin), 'RBAC: admin@peyvand.edu.ir is Super Admin');
assert(RbacService.hasPermission(superAdmin, 'roles.create'), 'RBAC: Super Admin has roles.create permission');
assert(!RbacService.hasPermission(sara, 'roles.create'), 'RBAC: Researcher does NOT have roles.create permission');

// Unauthorized user cannot create role or self-escalate
const unauthCreate = RbacService.createRole(sara, { name: 'Fake Admin', permissions: ['roles.assign'] });
assert(!unauthCreate.ok, 'RBAC Security: Researcher blocked from creating role');
const selfEscalate = RbacService.assignRoleToUser(sara, sara.id, 1);
assert(!selfEscalate.ok, 'RBAC Security: Researcher blocked from self-escalating to Super Admin');

// Super Admin creates custom role, edits permissions, assigns to user, tests dependency guard, then deletes
const created = RbacService.createRole(superAdmin, {
  name: 'داور علمی',
  description: 'بررسی و ارزیابی مقالات علمی',
  permissions: ['papers.view', 'papers.approve', 'feedback.view', 'feedback.handle']
});
assert(created.ok && created.role.id > 4, 'RBAC: Super Admin creates custom role');

const edited = RbacService.updateRole(superAdmin, created.role.id, {
  name: 'داور علمی ارشد',
  description: 'داوری و مشاهده گزارش‌ها',
  permissions: ['papers.view', 'papers.approve', 'reports.view']
});
assert(edited.ok && edited.role.permissions.includes('reports.view'), 'RBAC: Super Admin edits role & permissions');

const assignRes = RbacService.assignRoleToUser(superAdmin, 11, created.role.id);
assert(assignRes.ok && RbacService.getUserRole(11).id === created.role.id, 'RBAC: Role assigned to user 11');
assert(RbacService.hasPermission(11, 'papers.approve') && !RbacService.hasPermission(11, 'roles.delete'), 'RBAC: Effective permissions match assigned role');

// Dependency guard: cannot delete custom role while user 11 is assigned
const delBlocked = RbacService.deleteRole(superAdmin, created.role.id);
assert(!delBlocked.ok, 'RBAC: Custom role with active member blocked from deletion');

// Reassign user 11 back to User role (id=4), then delete custom role succeeds
assert(RbacService.assignRoleToUser(superAdmin, 11, 4).ok, 'RBAC: User 11 reassigned cleanly');
assert(RbacService.deleteRole(superAdmin, created.role.id).ok, 'RBAC: Custom role deleted once no active member depends on it');

// Super Admin protection: cannot delete Super Admin role, cannot demote last Super Admin, cannot deactivate Super Admin
assert(!RbacService.deleteRole(superAdmin, 1).ok, 'RBAC Security: Super Admin system role cannot be deleted');
assert(!RbacService.assignRoleToUser(superAdmin, superAdmin.id, 2).ok, 'RBAC Security: Last active Super Admin cannot be demoted');
assert(!UserService.toggleUserStatus(superAdmin, superAdmin.id).ok, 'RBAC Security: Super Admin account cannot be deactivated');

// Audit Log recorded all mutations
const audits = RbacService.getAuditLogs();
assert(
  audits.some((a) => a.action === 'ROLE_CREATED') &&
  audits.some((a) => a.action === 'ROLE_UPDATED') &&
  audits.some((a) => a.action === 'USER_ROLE_CHANGED') &&
  audits.some((a) => a.action === 'ROLE_DELETED'),
  'RBAC Audit: All role/assignment mutations recorded in Audit Log'
);

// Privacy invariant BR-04 / BR-12: even Super Admin cannot read private notes
assert(!RbacService.hasPermission(superAdmin, 'notes.view_others'), 'BR-04/BR-12: Super Admin has zero permission to view others private notes');
assert(PrivateNoteService.getMyNotesForPaper(superAdmin, 101).length === 0, 'BR-04/BR-12: Super Admin gets 0 notes for Sara paper 101');

// --- 2. AVATAR SYSTEM TESTS ---
assert(AVATAR_CATALOG.length === 16, 'Avatars: 16 minimal/Islamic-geometric SVG avatars available');
const defId = AvatarService.getAvatarId(sara.id);
assert(AVATAR_CATALOG.some((a) => a.id === defId), 'Avatars: Deterministic default SVG avatar assigned');
assert(AvatarService.setAvatarId(sara.id, 'girih-star-emerald'), 'Avatars: User can select and persist avatar');
assert(AvatarService.getAvatarId(sara.id) === 'girih-star-emerald', 'Avatars: Selected avatar restored from LocalStorage');
const renderedAv = AvatarService.renderAvatar(sara, 40);
assert(renderedAv.includes('<svg') && !renderedAv.includes('pv-avatar"'), 'Avatars: renderAvatar outputs clean SVG (zero initial-letter circle)');

// --- 3. TWO-LEVEL SEARCH & PERSIAN NORMALIZATION TESTS ---
assert(normalizeText('كتاب يادگيري   عميق') === normalizeText('کتاب یادگیری عمیق'), 'Search: Arabic/Persian ی/ي and ک/ك + extra spaces normalized');

// Verify private notes never leak into paper search
const { PaperService } = await import('../js/services/paperService.js');
const saraPrivateNote = DataRepository.getAll('notes').find((n) => n.user_id === sara.id);
const noteSnippet = saraPrivateNote.note_body.slice(0, 20);
const aliSearchForSaraNote = PaperService.searchAndFilter(ali, { search: noteSnippet });
assert(aliSearchForSaraNote.total === 0, 'Search Privacy: Private notes NEVER appear in search results for other users');

// Verify DOI search and unauthorized paper exclusion
const aliDoi104 = PaperService.searchAndFilter(ali, { search: '10.1109/CVPR.2016.90' });
assert(aliDoi104.total === 0, 'Search Privacy: Ali cannot discover Sara private paper 104 via DOI search');
const saraDoi101 = PaperService.searchAndFilter(sara, { search: '10.48550/arXiv.1706.03762' });
assert(saraDoi101.total === 1 && saraDoi101.items[0].id === 101, 'Search: Exact DOI lookup finds accessible paper 101');

console.log(`\nALL ${passed} RBAC, AVATAR & ADVANCED SEARCH TESTS PASSED!`);
