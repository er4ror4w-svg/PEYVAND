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
const { AuthService } = await import('../js/services/authService.js');
const { PaperService } = await import('../js/services/paperService.js');
const { RecentViewService } = await import('../js/services/recentViewService.js');
const { pvIcon } = await import('../js/components/icons.js');

let passed = 0;
const assert = (cond, msg) => {
  if (!cond) throw new Error('ENHANCED TEST FAILED: ' + msg);
  passed++;
  console.log(`PASS [${passed}]: ${msg}`);
};

await StorageService.init();

// 1. Seed volume & FK integrity across all 12 JSON tables
const users = DataRepository.getAll('users');
const categories = DataRepository.getAll('categories');
const papers = DataRepository.getAll('papers');
const summaries = DataRepository.getAll('summaries');
const attachments = DataRepository.getAll('attachments');
const notes = DataRepository.getAll('notes');
const lists = DataRepository.getAll('readingLists');
const listItems = DataRepository.getAll('readingListItems');
const progress = DataRepository.getAll('readingProgress');
const shares = DataRepository.getAll('shares');
const comments = DataRepository.getAll('comments');
const logs = DataRepository.getAll('activityLogs');

assert(users.length === 12, 'Enriched seed contains 12 demo users');
assert(categories.length >= 25 && categories.some((c) => !c.is_active) && categories.some((c) => Boolean(c.parent_id)), 'Seed contains extensible hierarchical scientific topics (>=25 + subtopics + archived)');
assert(papers.length === 24, 'Enriched seed contains 24 papers');
assert(summaries.length >= 15, `Enriched seed contains ${summaries.length} summaries`);
assert(lists.length >= 10 && listItems.length >= 25, `Enriched seed contains ${lists.length} lists & ${listItems.length} items`);
assert(shares.length >= 15 && comments.length >= 15, `Enriched seed contains ${shares.length} shares & ${comments.length} comments`);

const userIds = new Set(users.map((u) => u.id));
const catIds = new Set(categories.map((c) => c.id));
const paperIds = new Set(papers.map((p) => p.id));
const listIds = new Set(lists.map((l) => l.id));
const summaryIds = new Set(summaries.map((s) => s.id));

assert(papers.every((p) => userIds.has(p.owner_id) && catIds.has(p.category_id)), 'FK integrity: all papers reference valid owner & category');
assert(summaries.every((s) => paperIds.has(s.paper_id) && userIds.has(s.author_id)), 'FK integrity: all summaries reference valid paper & author');
assert(attachments.every((a) => paperIds.has(a.paper_id) && (a.summary_id === null || summaryIds.has(a.summary_id))), 'FK integrity: all attachments reference valid paper & summary');
assert(notes.every((n) => paperIds.has(n.paper_id) && userIds.has(n.user_id) && n.visibility === 'PRIVATE_ONLY'), 'FK integrity: all notes valid & PRIVATE_ONLY');
assert(listItems.every((i) => listIds.has(i.reading_list_id) && paperIds.has(i.paper_id)), 'FK integrity: all reading list items reference valid list & paper');
assert(progress.every((r) => userIds.has(r.user_id) && paperIds.has(r.paper_id)), 'FK integrity: all reading progress records valid');
assert(shares.every((s) => paperIds.has(s.paper_id) && userIds.has(s.owner_id) && userIds.has(s.recipient_id) && s.owner_id !== s.recipient_id), 'FK integrity: all shares valid & no self-shares');
assert(comments.every((c) => paperIds.has(c.paper_id) && userIds.has(c.user_id)), 'FK integrity: all comments reference valid paper & user');
assert(logs.every((l) => userIds.has(l.user_id)), 'FK integrity: all activity logs reference valid user');

// 2. Verify all active demo accounts can authenticate
const activeUsers = users.filter((u) => u.is_active);
const loginChecks = activeUsers.every((u) => {
  const pw = u.role === 'ADMIN' ? 'Admin@1234' : 'User@1234';
  return AuthService.login(u.email, pw).ok;
});
assert(loginChecks, `All ${activeUsers.length} active demo accounts authenticate cleanly`);

// 3. Popularity sorting & engagement counts in PaperService.searchAndFilter
const sara = AuthService.login('sara.ahmadi@peyvand.edu.ir', 'User@1234').user;
const popRes = PaperService.searchAndFilter(sara, { sort: 'popular', pageSize: 20 });
assert(popRes.items.length > 0 && typeof popRes.items[0].shareCount === 'number' && typeof popRes.items[0].commentCount === 'number', 'PaperService returns shareCount and commentCount');
const score = (p) => p.shareCount * 3 + p.commentCount * 2 + (p.hasSummary ? 1 : 0);
let isSortedDesc = true;
for (let i = 1; i < popRes.items.length; i++) {
  if (score(popRes.items[i - 1]) < score(popRes.items[i])) isSortedDesc = false;
}
assert(isSortedDesc, 'PaperService sort="popular" orders papers strictly by engagement score descending');

// 4. RecentViewService tests
RecentViewService.clearAll();
for (let pid = 101; pid <= 110; pid++) {
  RecentViewService.record(sara.id, pid);
}
const recent = RecentViewService.getRecent(sara.id);
assert(recent.length === 8 && recent[0].paperId === 110, 'RecentViewService caps history at 8 with most recent first');
RecentViewService.record(sara.id, 105);
assert(RecentViewService.getRecent(sara.id)[0].paperId === 105 && RecentViewService.getRecent(sara.id).length === 8, 'RecentViewService deduplicates and promotes re-viewed paper');
RecentViewService.clearAll();
assert(RecentViewService.getRecent(sara.id).length === 0, 'RecentViewService.clearAll() resets recent history');

// 5. Zero raw color emojis in HTML & modular JS
const COLOR_EMOJI_RE = /[\u{1F300}-\u{1F9FF}\u{1FA00}-\u{1FAFF}\u2795\u26A0\u2699]/u;
const checkFiles = [];
function collect(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'dist' || entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full);
    else if (entry.name.endsWith('.html') || entry.name.endsWith('.js')) checkFiles.push(full);
  }
}
collect('.');
const emojiOffenders = checkFiles.filter((f) => COLOR_EMOJI_RE.test(fs.readFileSync(f, 'utf8')));
assert(emojiOffenders.length === 0, `Zero raw color emojis across all ${checkFiles.length} HTML & modular JS files`);

// 6. All pvIcon() usages resolve to valid SVG markup
const usedIcons = new Set();
for (const f of checkFiles.filter((x) => x.endsWith('.js'))) {
  const txt = fs.readFileSync(f, 'utf8');
  for (const m of txt.matchAll(/pvIcon\(\s*['"]([a-z0-9-]+)['"]/g)) usedIcons.add(m[1]);
}
const allSvgValid = [...usedIcons].every((name) => {
  const svg = pvIcon(name, 18);
  return typeof svg === 'string' && svg.includes('<svg') && svg.includes('</svg>');
});
assert(allSvgValid && usedIcons.size >= 20, `All ${usedIcons.size} pvIcon() usages render valid SVG markup`);

console.log(`\nALL ${passed} ENHANCED INTEGRITY, UI & FEATURE TESTS PASSED!`);
