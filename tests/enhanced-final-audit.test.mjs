/**
 * PEYVAND Enhanced Final Audit & Upgrade Acceptance Suite
 * Verifies all 10 audit & polish upgrades:
 * - 11 authentic Quranic verses + structured Surah/Ayah fields
 * - Strict Section 3.3 Al-Kafi Hadith display rule (Arabic + exact book citation ONLY)
 * - Hero Catalog Modal, FAQ Accordion, Registration CTA Banner
 * - Admin Wisdom Preview-before-publish
 * - Papers Bulk Actions, Toggleable Filter Panel, Year Filter & Oldest Sort
 * - Paper Form Abstract Counter, Draft Save/Restore & Unsaved Changes Warning
 * - Paper Detail fixed Related Papers render, Copy DOI & Smart Back-to-Search
 * - Reading Lists Search & Up/Down Reordering
 * - WCAG 2.2 AA Modal Focus Restoration & CSS guards
 * - Zero broken internal relative links across all 18 HTML pages
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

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

const { StorageService } = await import('../js/core/storage.js');
const { WisdomService } = await import('../js/services/wisdomService.js');
const { PaperService } = await import('../js/services/paperService.js');
const { ReadingListService } = await import('../js/services/studyService.js');
const { UserService } = await import('../js/services/authService.js');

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

const sara = UserService.getUserById(1);

await test('AUD-01: 11 authentic Quranic verses with structured Surah/Ayah fields & Taha 114 featured first', () => {
  const pub = WisdomService.getPublicQuotes();
  const quran = pub.filter((q) => q.type === 'QURAN');
  assert(quran.length === 11, `Expected 11 Quranic verses, got ${quran.length}`);
  assert(pub[0].surah_name === 'طه' && pub[0].ayah_range === '۱۱۴', 'Featured first verse must be Taha 114');
  const expectedSurahs = ['طه', 'زمر', 'مجادله', 'علق', 'آل‌عمران', 'اسراء', 'عنکبوت', 'فاطر', 'بقره', 'نساء', 'نحل'];
  for (const s of expectedSurahs) {
    assert(quran.some((q) => q.surah_name === s), `Missing required Surah: ${s}`);
  }
  for (const q of quran) {
    assert(q.surah_name && q.surah_number && q.ayah_range && q.translation_fa, `Incomplete structured metadata on verse ${q.id}`);
  }
});

await test('AUD-02: Strict Section 3.3 Hadith rule — Al-Kafi Arabic + exact citation ONLY (zero translation/note)', () => {
  const pub = WisdomService.getPublicQuotes();
  const hadiths = pub.filter((q) => q.type === 'HADITH');
  assert(hadiths.length === 1, `Expected 1 strict Al-Kafi hadith, got ${hadiths.length}`);
  const h = hadiths[0];
  assert(h.arabic_text === 'مَنْ سَلَكَ طَرِيقًا يَطْلُبُ فِيهِ عِلْمًا سَلَكَ اللَّهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ', 'Exact Arabic text mismatch');
  assert(h.source_citation === 'الکافی، شیخ کلینی، جلد ۱، صفحه ۳۴، کتاب فضل العلم، باب ثواب العالم والمتعلم، روایت اول', 'Exact Al-Kafi citation mismatch');
  assert(h.translation_fa === '', 'Hadith translation_fa MUST be empty');
  assert(h.narrator_note === '', 'Hadith narrator_note MUST be empty');

  const landJs = fs.readFileSync(path.join(ROOT, 'js/pages/landingPage.js'), 'utf-8');
  assert(landJs.includes("const isHadith = q.type === 'HADITH'") && landJs.includes("transEl.style.display = 'none'"), 'landingPage.js must hide translation for HADITH');
});

await test('AUD-03: Landing Page includes Full Verses Catalog Modal, FAQ Accordion (#faq) & CTA Banner (#cta-register)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
  const landJs = fs.readFileSync(path.join(ROOT, 'js/pages/landingPage.js'), 'utf-8');
  assert(html.includes('id="faq"') && html.includes('id="landing-faq-accordion"'), 'index.html must include #faq accordion');
  assert(html.includes('id="cta-register"') && html.includes('class="pv-cta-banner"'), 'index.html must include Registration CTA banner');
  assert(landJs.includes('wisdom-catalog-btn') && landJs.includes('wisdom-catalog-search'), 'landingPage.js must wire full verses catalog modal');
});

await test('AUD-04: Admin Wisdom page includes Preview-before-publish & structured Surah/Ayah fields', () => {
  const adminJs = fs.readFileSync(path.join(ROOT, 'js/pages/adminWisdomPage.js'), 'utf-8');
  assert(adminJs.includes('wq-preview-btn') && adminJs.includes('btn-wq-preview'), 'Admin wisdom must support preview before publish');
  assert(adminJs.includes('wq-surah') && adminJs.includes('wq-ayah') && adminJs.includes('wq-trans-src'), 'Admin wisdom must include structured Surah/Ayah fields');
});

await test('AUD-05: Papers Library supports Bulk Actions Bar, Toggleable Filters, Year Filter & Oldest Sort', () => {
  const html = fs.readFileSync(path.join(ROOT, 'pages/researcher/papers.html'), 'utf-8');
  assert(html.includes('id="papers-bulk-bar"') && html.includes('id="toggle-filters-btn"') && html.includes('id="filter-year"'), 'papers.html missing bulk bar, filter toggle, or year filter');
  const yrRes = PaperService.searchAndFilter(sara, { year: 2017, pageSize: 50 });
  assert(yrRes.items.length > 0 && yrRes.items.every((p) => Number(p.publication_year) === 2017), 'Year filter must return only matching year papers');
  const oldRes = PaperService.searchAndFilter(sara, { sort: 'oldest', pageSize: 50 });
  assert(oldRes.items.length >= 2 && new Date(oldRes.items[0].created_at) <= new Date(oldRes.items[oldRes.items.length - 1].created_at), 'Oldest sort must order ascending by created_at');
});

await test('AUD-06: Paper Form includes live abstract char counter, draft save/restore & beforeunload warning', () => {
  const html = fs.readFileSync(path.join(ROOT, 'pages/researcher/paper-form.html'), 'utf-8');
  const js = fs.readFileSync(path.join(ROOT, 'js/pages/paperFormPage.js'), 'utf-8');
  assert(html.includes('id="abstract-char-count"') && html.includes('id="paper-draft-banner"') && html.includes('id="btn-save-draft"'), 'paper-form.html missing counter or draft controls');
  assert(js.includes('peyvand_paper_draft_v1_') && js.includes('beforeunload'), 'paperFormPage.js missing draft storage or unsaved-changes guard');
});

await test('AUD-07: Paper Detail fixes related-papers mount, adds Copy DOI & Smart Back-to-Search', () => {
  const js = fs.readFileSync(path.join(ROOT, 'js/pages/paperDetailPage.js'), 'utf-8');
  assert(js.includes('id="btn-copy-doi"') && js.includes('id="btn-back-to-results"'), 'paperDetailPage.js missing Copy DOI or Back-to-Results');
  const favIdx = js.indexOf("const favBtn = document.getElementById('btn-toggle-fav')");
  const topicsDefIdx = js.indexOf('function renderTopicsAndRelatedPapers()');
  assert(topicsDefIdx > favIdx + 150, 'renderTopicsAndRelatedPapers must be defined cleanly outside favBtn click handler');
});

await test('AUD-08: Reading Lists supports internal search & persistent Up/Down paper reordering', () => {
  const html = fs.readFileSync(path.join(ROOT, 'pages/researcher/reading-lists.html'), 'utf-8');
  assert(html.includes('id="rl-search-input"'), 'reading-lists.html missing internal search bar');

  const lists = ReadingListService.getMyLists(sara.id);
  const targetList = lists.find((l) => l.items.length >= 2);
  assert(Boolean(targetList), 'Sara should have a reading list with at least 2 papers');
  const firstId = targetList.items[0].paper_id;
  const secondId = targetList.items[1].paper_id;

  const mv = ReadingListService.moveItem(sara.id, targetList.id, secondId, 'up');
  assert(mv.ok, `moveItem failed: ${mv.error}`);
  const after = ReadingListService.getMyLists(sara.id).find((l) => l.id === targetList.id);
  assert(after.items[0].paper_id === secondId && after.items[1].paper_id === firstId, 'Paper order did not swap properly');

  // Restore original order
  ReadingListService.moveItem(sara.id, targetList.id, secondId, 'down');
});

await test('AUD-09: WCAG 2.2 AA Modal focus restoration & responsive CSS polish', () => {
  const uiJs = fs.readFileSync(path.join(ROOT, 'js/components/ui.js'), 'utf-8');
  const css = fs.readFileSync(path.join(ROOT, 'css/islamic-theme.css'), 'utf-8');
  assert(uiJs.includes('_lastFocused') && uiJs.includes('aria-labelledby'), 'Modal must save/restore focus and set aria-labelledby');
  assert(css.includes(':focus-visible') && css.includes('.pv-accordion') && css.includes('.pv-bulk-bar'), 'islamic-theme.css missing WCAG focus-visible, accordion, or bulk-bar styles');
});

await test('AUD-10: Zero broken relative local href/src links across all 18 HTML pages', () => {
  const htmlFiles = [];
  function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory() && !['node_modules', '.git', 'docs', 'tests', 'scripts'].includes(e.name)) walk(full);
      else if (e.name.endsWith('.html')) htmlFiles.push(full);
    }
  }
  walk(ROOT);
  assert(htmlFiles.length === 18, `Expected 18 HTML files, found ${htmlFiles.length}`);

  const broken = [];
  const attrRe = /(?:href|src)="([^"]+)"/g;
  for (const f of htmlFiles) {
    const text = fs.readFileSync(f, 'utf-8');
    let m;
    while ((m = attrRe.exec(text)) !== null) {
      const ref = m[1].trim();
      if (!ref || ref.startsWith('http://') || ref.startsWith('https://') || ref.startsWith('#') || ref.startsWith('mailto:') || ref.startsWith('data:') || ref.startsWith('javascript:')) {
        continue;
      }
      const clean = ref.split('?')[0].split('#')[0];
      const resolved = path.resolve(path.dirname(f), clean);
      if (!fs.existsSync(resolved)) {
        broken.push(`${path.relative(ROOT, f)} -> ${ref}`);
      }
    }
  }
  assert(broken.length === 0, `Broken relative links found: ${broken.join(', ')}`);
});

const failed = results.filter((r) => r.status === 'FAIL').length;
console.log(`\n=== ENHANCED FINAL AUDIT SUITE: ${results.length - failed}/${results.length} PASSED ===`);
if (failed > 0) process.exit(1);
