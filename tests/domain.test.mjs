import fs from 'fs';
import path from 'path';

// Mock browser globals (localStorage, window, fetch) for automated Node.js domain tests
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
const { PaperService, CategoryService } = await import('../js/services/paperService.js');
const { ReadingListService, ReadingProgressService, SummaryService, PrivateNoteService } = await import('../js/services/studyService.js');
const { SharingService, CommentService } = await import('../js/services/collaborationService.js');
const { ReportService } = await import('../js/services/reportService.js');
const { PermissionService } = await import('../js/core/permissions.js');

let passed = 0;
const assert = (cond, msg) => {
  if (!cond) throw new Error('TEST FAILED: ' + msg);
  passed++;
  console.log(`PASS [${passed}]: ${msg}`);
};

await StorageService.init();
assert(DataRepository.getAll('users').length === 12, 'Seed loaded 12 users');
assert(DataRepository.getAll('papers').length === 24, 'Seed loaded 24 papers');

// 1. Auth tests
assert(!AuthService.login('sara.ahmadi@peyvand.edu.ir', 'WrongPass').ok, 'Login rejects wrong password');
assert(!AuthService.login('nima.karimi@peyvand.edu.ir', 'User@1234').ok, 'Login rejects inactive user');
const loginSara = AuthService.login('sara.ahmadi@peyvand.edu.ir', 'User@1234');
assert(loginSara.ok && loginSara.user.id === 1, 'Researcher Sara login succeeds');
const sara = loginSara.user;

const loginAli = AuthService.login('ali.rezaei@peyvand.edu.ir', 'User@1234');
assert(loginAli.ok && loginAli.user.id === 2, 'Researcher Ali login succeeds');
const ali = loginAli.user;

const loginAdmin = AuthService.login('admin@peyvand.edu.ir', 'Admin@1234');
assert(loginAdmin.ok && loginAdmin.user.role === 'ADMIN', 'Admin login succeeds');
const admin = loginAdmin.user;

// 2. Ownership & Privacy (BR-01, BR-03, BR-05)
const privatePaper104 = PaperService.getPaperById(ali, 104);
assert(!privatePaper104.ok && privatePaper104.code === 403, 'BR-01: Ali blocked (403) from Sara private paper 104');
const sharedPaper101 = PaperService.getPaperById(ali, 101);
assert(sharedPaper101.ok, 'BR-03: Ali can view shared paper 101');
assert(!PermissionService.canEditPaper(ali, sharedPaper101.paper), 'BR-05: Recipient cannot edit original paper');
assert(!PermissionService.canManageSummary(ali, sharedPaper101.paper), 'BR-05: Recipient cannot edit owner summary');
assert(!PermissionService.canSharePaper(ali, sharedPaper101.paper), 'BR-05: Recipient cannot re-share paper');

// 3. Private Notes isolation (BR-04)
const saraNotes101 = PrivateNoteService.getMyNotesForPaper(sara, 101);
const aliNotes101 = PrivateNoteService.getMyNotesForPaper(ali, 101);
assert(saraNotes101.every((n) => n.user_id === 1) && saraNotes101.length === 2, 'BR-04: Sara sees only her own 2 notes');
assert(aliNotes101.every((n) => n.user_id === 2) && aliNotes101.length === 1, 'BR-04: Ali sees only his own 1 note');
assert(!PrivateNoteService.updateNote(sara, aliNotes101[0].id, { noteBody: 'hack' }).ok, 'BR-04: Sara cannot edit Ali private note');

// 4. Independent reading progress (BR-07)
const beforeSaraStatus = ReadingProgressService.getStatus(sara.id, 101);
const upAli = ReadingProgressService.updateStatus(ali, 101, 'COMPLETED');
assert(upAli.ok && ReadingProgressService.getStatus(ali.id, 101) === 'COMPLETED', 'BR-07: Ali updates own status independently');
assert(ReadingProgressService.getStatus(sara.id, 101) === beforeSaraStatus, 'BR-07: Sara status unaffected by Ali change');

// 5. DOI uniqueness per owner (BR-02)
const dupDoi = await PaperService.createPaper(sara, {
  title: 'Duplicate Attention',
  authors: 'Vaswani',
  publication_year: 2017,
  category_id: 2,
  doi: '10.48550/arXiv.1706.03762',
  paper_url: 'https://arxiv.org/abs/1706.03762'
});
assert(!dupDoi.ok && dupDoi.duplicatePaperId === 101, 'BR-02: Duplicate DOI in same owner library blocked');

const sameDoiOtherUser = await PaperService.createPaper(ali, {
  title: 'Attention Is All You Need (Ali Copy)',
  authors: 'Vaswani',
  publication_year: 2017,
  category_id: 2,
  doi: '10.48550/arXiv.1706.03762',
  paper_url: 'https://arxiv.org/abs/1706.03762'
});
assert(sameDoiOtherUser.ok, 'BR-02: Different user allowed to register same DOI in own library');

// 6. Reading Lists uniqueness (FR-06)
const addDup = ReadingListService.addPaperToList(sara, 1, 101);
assert(!addDup.ok, 'FR-06: Duplicate paper in same reading list blocked');

// 7. Sharing, Revoke & Reactivate (BR-06, BR-09)
assert(!SharingService.createShare(sara, 101, sara.id).ok, 'BR-06: Self-share blocked');
assert(!SharingService.createShare(sara, 101, ali.id).ok, 'BR-06: Duplicate active share blocked');
const reactivate = SharingService.createShare(sara, 102, ali.id);
assert(reactivate.ok && reactivate.reactivated === true, 'BR-06: Previously revoked share cleanly reactivated');
const revoke = SharingService.revokeShare(sara, 1);
assert(revoke.ok && !PaperService.getPaperById(ali, 101).ok, 'BR-09: Revoked share cuts recipient access immediately');
assert(CommentService.getCommentsForPaper(101).some((c) => c.user_id === ali.id), 'BR-09: Prior comments preserved after revoke');

// 8. FR-16 Section Comments & BR-11 Permissions
const secComment = CommentService.createComment(sara, 101, {
  commentText: 'بررسی دقیق فرمول توجه در بخش روش‌شناسی.',
  rating: 5,
  targetSection: 'روش‌شناسی (Methodology)'
});
assert(secComment.ok && secComment.comment.target_section === 'روش‌شناسی (Methodology)', 'FR-16: Section-specific comment created');
assert(!CommentService.updateComment(sara, 1, { commentText: 'edit other' }).ok, 'BR-11: Owner cannot edit another user comment');
assert(CommentService.deleteComment(sara, 1).ok, 'BR-11: Paper Owner can delete comment on own paper');

// 9. Admin constraints (SC-04 & BR-12)
assert(!UserService.toggleUserStatus(admin, admin.id).ok, 'SC-04: Admin cannot deactivate own account');
assert(!CategoryService.createCategory(admin, { name: 'پردازش زبان طبیعی' }).ok, 'SC-04: Duplicate category name blocked');

// 10. Cascade Delete (BR-10)
const delRes = PaperService.deletePaper(ali, sameDoiOtherUser.paper.id);
assert(delRes.ok && !DataRepository.getById('papers', sameDoiOtherUser.paper.id), 'BR-10: Paper cascade delete works');

// 11. Reports RP-01..RP-04 dynamic computation
const rp1 = ReportService.getRP01();
const rp2 = ReportService.getRP02();
const rp3 = ReportService.getRP03();
const rp4 = ReportService.getRP04();
assert(rp1.length === DataRepository.getAll('categories').length && rp1.length >= 25 && rp2.length === 11 && rp3.length > 0 && rp4.summary.totalPapers === 24, 'FR-14: All 4 Admin Reports (RP-01..RP-04) dynamically computed');

// 12. Reset to seed
await StorageService.reset();
assert(DataRepository.getAll('papers').length === 24, 'StorageService.reset() cleanly restores seed data');

console.log(`\nALL ${passed} AUTOMATED DOMAIN & BUSINESS RULE TESTS PASSED!`);
