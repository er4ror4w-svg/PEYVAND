/**
 * PEYVAND Acceptance Test Suite:
 * Part 1: Hero «چراغ راه دانش» (Authentic Quranic Verses & Hadiths + Admin Management)
 * Part 2 & 3: Password Helper Placement, Live 6-Level Strength Meter, Confirm Match & Security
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
const { WisdomService, WISDOM_STATUS } = await import('../js/services/wisdomService.js');
const { AuthService, UserService } = await import('../js/services/authService.js');
const { evaluatePasswordStrength } = await import('../js/components/passwordStrength.js');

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

// === PART 1: QURANIC VERSES & HADITHS ===
await test('WIS-01: Public Hero feed loads exactly 12 approved authentic entries (11 Quran + 1 strict Al-Kafi Hadith)', () => {
  const pub = WisdomService.getPublicQuotes();
  assert(pub.length === 12, `Expected 12 approved public quotes, got ${pub.length}`);
  assert(pub[0].arabic_text.includes('رَّبِّ زِدْنِي عِلْمًا'), 'Featured first verse must be Taha 114');
  assert(pub.filter((q) => q.type === 'QURAN').length === 11, 'Expected 11 Quranic verses');
  assert(pub.filter((q) => q.type === 'HADITH').length === 1, 'Expected 1 strict Al-Kafi hadith');
  for (const q of pub) {
    assert(q.source_citation && q.source_citation.length > 5, `Missing source on quote ${q.id}`);
    assert(!q.source_citation.includes('صحیح‌السند') && !(q.narrator_note || '').includes('صحیح‌السند'), 'Must not label hadith as صحیح‌السند without chain verification');
  }
});

await test('WIS-02: Unapproved (PENDING) or sourceless entry is strictly hidden from public Hero feed', () => {
  const all = WisdomService.getAll();
  const pending = all.find((q) => q.verification_status === WISDOM_STATUS.PENDING);
  assert(Boolean(pending), 'Seed should include a PENDING entry for verification');
  const pub = WisdomService.getPublicQuotes();
  assert(!pub.some((q) => q.id === pending.id), 'Unapproved entry must NEVER appear in public Hero feed');

  // Trying to approve sourceless entry must be blocked
  const badApprove = WisdomService.setVerificationStatus(admin, pending.id, WISDOM_STATUS.APPROVED);
  assert(!badApprove.ok, 'Approving an entry without verified source must be rejected');
});

await test('WIS-03: Admin CRUD, non-admin guard, and featured Hero selection', () => {
  const blocked = WisdomService.create(sara, {
    type: 'QURAN',
    title: 'تست غیرمجاز',
    arabic_text: 'وَقُل رَّبِّ زِدْنِي عِلْمًا',
    translation_fa: 'تست',
    source_citation: 'قرآن کریم'
  });
  assert(!blocked.ok, 'Regular researcher must be blocked from creating wisdom entries');

  const noSrc = WisdomService.create(admin, {
    type: 'HADITH',
    title: 'حدیث بدون منبع',
    arabic_text: 'متن آزمایشی عربی',
    translation_fa: 'ترجمه آزمایشی فارسی',
    verification_status: WISDOM_STATUS.APPROVED,
    is_active: true
  });
  assert(!noSrc.ok, 'Admin cannot publish APPROVED hadith without book_name & source_citation');

  const feat = WisdomService.setFeatured(admin, 2);
  assert(feat.ok && WisdomService.getPublicQuotes()[0].id === 2, 'Featured quote must move to index 0');
  WisdomService.setFeatured(admin, 1); // restore Taha 114
});

await test('WIS-04: index.html Hero mounts #hero-wisdom-mount with prev/next/pause controls & responsive CSS', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
  assert(html.includes('id="hero-wisdom-mount"'), 'index.html must mount #hero-wisdom-mount inside Hero');
  const heroEnd = html.indexOf('</header>');
  const wisdomPos = html.indexOf('id="hero-wisdom-mount"');
  assert(wisdomPos > 0 && wisdomPos < heroEnd, '#hero-wisdom-mount must be inside Hero <header>, not Footer');

  const landJs = fs.readFileSync(path.join(ROOT, 'js/pages/landingPage.js'), 'utf-8');
  assert(landJs.includes('wisdom-pause-btn') && landJs.includes('wisdom-prev-btn') && landJs.includes('wisdom-next-btn'), 'Hero widget must provide prev, next, and pause/resume controls');

  const css = fs.readFileSync(path.join(ROOT, 'css/islamic-theme.css'), 'utf-8');
  assert(css.includes('.pv-wisdom-card') && css.includes('overflow-wrap: anywhere'), 'Responsive wrapping CSS must be defined');
});

// === PART 2 & 3: PASSWORD HELPER, LIVE STRENGTH METER & SECURITY ===
await test('PW-01: Password helper text & error slots sit cleanly underneath .pv-password-wrap (never beside input)', () => {
  const authHtml = fs.readFileSync(path.join(ROOT, 'pages/public/auth.html'), 'utf-8');
  const profHtml = fs.readFileSync(path.join(ROOT, 'pages/researcher/profile.html'), 'utf-8');
  assert(authHtml.includes('class="pv-pw-helper"') && authHtml.includes('id="reg-pw-strength"') && authHtml.includes('id="reg-confirm-status"'), 'auth.html must have helper, strength meter, and confirm status underneath inputs');
  assert(profHtml.includes('class="pv-pw-helper"') && profHtml.includes('id="prof-pw-strength"') && profHtml.includes('id="prof-confirm-status"'), 'profile.html must have helper, strength meter, and confirm status underneath inputs');

  const valJs = fs.readFileSync(path.join(ROOT, 'js/utils/validation.js'), 'utf-8');
  assert(valJs.includes('data-error-for') && valJs.includes('.pv-form-group'), 'showFieldError must target data-error-for or .pv-form-group, never inside .pv-password-wrap');
});

await test('PW-02: evaluatePasswordStrength covers all 6 levels, common/sequential/repetitive & personal-info detection', () => {
  const empty = evaluatePasswordStrength('');
  assert(empty.code === 'EMPTY' && empty.label === 'وارد نشده', 'Empty state check');

  const common = evaluatePasswordStrength('12345678');
  assert(common.code === 'VERY_WEAK' && common.label === 'بسیار ضعیف' && !common.isAcceptable, 'Common sequential 12345678 must be VERY_WEAK and rejected');

  const repetitive = evaluatePasswordStrength('aaaa1111');
  assert(repetitive.level <= 2 && repetitive.isRepetitive, 'Repetitive password must be penalized');

  const personal = evaluatePasswordStrength('sara_ahmadi2025', { username: 'sara_ahmadi', email: 'sara.ahmadi@peyvand.edu.ir' });
  assert(personal.hasPersonal === true, 'Personal info overlap must be detected');

  const longPassphrase = evaluatePasswordStrength('kerman-research-sky-94');
  assert(longPassphrase.level >= 4 && longPassphrase.isAcceptable, `Long unpredictable passphrase should score STRONG/VERY_STRONG, got ${longPassphrase.code}`);

  const veryStrong = evaluatePasswordStrength('R7$kP2!mQ9#vT4@x');
  assert(veryStrong.code === 'VERY_STRONG' && veryStrong.label === 'بسیار قوی' && veryStrong.isAcceptable, `Complex 16-char password should be VERY_STRONG, got ${veryStrong.code}`);
});

await test('PW-03: Plaintext password is NEVER stored in localStorage or logged to console', () => {
  const secret = 'MyUniq#Pass9823!';
  const regRes = AuthService.register({
    firstName: 'تست',
    lastName: 'امنیتی',
    username: 'sec_audit_user',
    email: 'sec.audit@peyvand.edu.ir',
    password: secret,
    confirmPassword: secret
  });
  assert(regRes.ok, `Register failed: ${regRes.error}`);

  // Verify zero occurrence of plaintext password in entire localStorage
  for (const [k, v] of memStore.entries()) {
    assert(!String(v).includes(secret), `SECURITY VIOLATION: Plaintext password found in localStorage key "${k}"`);
  }

  // Static audit: zero console.log of password across js/
  const jsFiles = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory() && entry.name !== 'dist') walk(p);
      else if (entry.name.endsWith('.js')) jsFiles.push(p);
    }
  }
  walk(path.join(ROOT, 'js'));
  for (const f of jsFiles) {
    const code = fs.readFileSync(f, 'utf-8');
    assert(!/console\.(log|info|warn|error)\([^)]*password/i.test(code), `Potential password logging in ${path.relative(ROOT, f)}`);
  }
});

const failed = results.filter((r) => r.status === 'FAIL').length;
console.log(`\n=== WISDOM & PASSWORD ACCEPTANCE SUITE: ${results.length - failed}/${results.length} PASSED ===`);
if (failed > 0) process.exit(1);
