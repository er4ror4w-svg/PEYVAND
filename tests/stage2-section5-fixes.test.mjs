/**
 * PEYVAND Stage 2 — Section 5 Regression & Fix Verification Suite
 * Verifies all approved UI/UX, functional, security (Open Redirect & MIME),
 * accessibility, and cleanup fixes applied in Section 5.
 */

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT = process.cwd();

// Minimal browser globals for ES module tests
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};
globalThis.window = {
  location: { pathname: '/pages/public/auth.html', search: '', href: '', replace() {}, assign() {} },
  addEventListener() {},
  __PEYVAND_SEED_DATA__: null
};
new Function('window', fs.readFileSync(path.join(ROOT, 'js/dist/seed-data.js'), 'utf-8'))(globalThis.window);

const { validateAttachmentFile, resolveSafeNextPath } = await import('../js/utils/validation.js');
const { StorageService } = await import('../js/core/storage.js');
const { SessionService } = await import('../js/core/session.js');
const { PermissionService, AccessControl } = await import('../js/core/permissions.js');
const { AuthService, UserService } = await import('../js/services/authService.js');
const { ThemeService } = await import('../js/core/theme.js');

await StorageService.init();

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS [S5-${String(passed).padStart(2, '0')}]: ${name}`);
}

// 1. Safe ?next= redirect & Open Redirect protection
test('resolveSafeNextPath accepts valid internal researcher URL with query params', () => {
  assert.equal(
    resolveSafeNextPath('/pages/researcher/papers.html?status=READING', false),
    'pages/researcher/papers.html?status=READING'
  );
  assert.equal(
    resolveSafeNextPath('/PEYVAND/pages/researcher/paper-detail.html?id=101', false),
    'pages/researcher/paper-detail.html?id=101'
  );
});

test('resolveSafeNextPath allows admin URL for ADMIN and blocks it for USER', () => {
  assert.equal(resolveSafeNextPath('/pages/admin/reports.html', true), 'pages/admin/reports.html');
  assert.equal(resolveSafeNextPath('/pages/admin/reports.html', false), null);
});

test('resolveSafeNextPath blocks Open Redirect payloads (http, https, //, javascript, data, .., backslash, auth loop)', () => {
  const malicious = [
    'https://evil.example/phish',
    'http://evil.example/pages/researcher/dashboard.html',
    '//evil.example/pages/researcher/dashboard.html',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '../../etc/passwd',
    'pages/researcher/../public/auth.html',
    '\\evil.example\\pages/researcher/dashboard.html',
    '/pages/public/auth.html',
    '/pages/public/403.html',
    ''
  ];
  for (const bad of malicious) {
    assert.equal(resolveSafeNextPath(bad, true), null, `Should reject: ${bad}`);
  }
});

// 2. USER & ADMIN dashboard access guards
test('USER accesses researcher dashboard and is blocked from admin dashboard (403)', () => {
  AuthService.login('sara.ahmadi@peyvand.edu.ir', 'User@1234');
  const u = AccessControl.requireAuth(['USER', 'ADMIN']);
  assert.ok(u && u.role === 'USER');
  assert.equal(PermissionService.canAccessAdminPanel(u), false);
  let redirected = '';
  globalThis.window.location.replace = (url) => { redirected = url; };
  const adminCheck = AccessControl.requireAuth('ADMIN');
  assert.equal(adminCheck, null);
  assert.ok(redirected.includes('403.html?reason=admin_required'), `Unexpected redirect: ${redirected}`);
});

test('ADMIN accesses both admin and researcher routes cleanly', () => {
  AuthService.login('admin@peyvand.edu.ir', 'Admin@1234');
  const a = AccessControl.requireAuth('ADMIN');
  assert.ok(a && a.role === 'ADMIN');
  assert.equal(PermissionService.canAccessAdminPanel(a), true);
  assert.equal(UserService.toggleUserStatus(a, a.id).ok, false);
});

// 3. 403.html & 404.html structure + smart error handler in bundle
test('403.html and 404.html include Bootstrap RTL, Google Fonts, <main>, justify-content-center, and smart dashboard button', () => {
  for (const rel of ['pages/public/403.html', 'pages/public/404.html']) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf-8');
    assert.ok(html.includes('bootstrap.rtl.min.css'), `${rel} missing Bootstrap RTL`);
    assert.ok(html.includes('fonts.googleapis.com'), `${rel} missing Google Fonts link`);
    assert.ok(html.includes('<main'), `${rel} missing <main> landmark`);
    assert.ok(html.includes('justify-content-center'), `${rel} missing justify-content-center`);
    assert.ok(!html.includes('justify-center'), `${rel} still contains non-standard justify-center`);
    assert.ok(html.includes('id="error-dashboard-btn"'), `${rel} missing #error-dashboard-btn`);
  }
  const html403 = fs.readFileSync(path.join(ROOT, 'pages/public/403.html'), 'utf-8');
  assert.ok(html403.includes('id="error-reason-box"'), '403.html missing #error-reason-box');
  const bundle = fs.readFileSync(path.join(ROOT, 'js/dist/peyvand-app.js'), 'utf-8');
  assert.ok(bundle.includes('admin_required') && bundle.includes('error-dashboard-btn'), 'Bundle missing smart error page logic');
});

// 4. Removal of topic suggestion dead UI & legacy RBAC references
test('Dead topic suggestion button/modal and admin suggestions tab are completely removed', () => {
  const pfHtml = fs.readFileSync(path.join(ROOT, 'pages/researcher/paper-form.html'), 'utf-8');
  const pfJs = fs.readFileSync(path.join(ROOT, 'js/pages/paperFormPage.js'), 'utf-8');
  const catHtml = fs.readFileSync(path.join(ROOT, 'pages/admin/categories.html'), 'utf-8');
  const catJs = fs.readFileSync(path.join(ROOT, 'js/pages/adminCategoriesPage.js'), 'utf-8');
  assert.ok(!pfHtml.includes('btn-suggest-topic'), 'paper-form.html still has btn-suggest-topic');
  assert.ok(!pfJs.includes('submitSuggestion'), 'paperFormPage.js still calls submitSuggestion');
  assert.ok(!catHtml.includes('data-cat-tab="suggestions"'), 'categories.html still has suggestions tab');
  assert.ok(!catHtml.includes('پیشنهاد پژوهشگران'), 'categories.html still mentions پیشنهاد پژوهشگران');
  assert.ok(!catJs.includes('پیشنهاد در انتظار بررسی'), 'adminCategoriesPage.js still has suggestions KPI card');
});

test('Legacy roles/roleAssignments/super_admin references removed from authService.js and auth.html', () => {
  const authSvc = fs.readFileSync(path.join(ROOT, 'js/services/authService.js'), 'utf-8');
  const authHtml = fs.readFileSync(path.join(ROOT, 'pages/public/auth.html'), 'utf-8');
  assert.ok(!authSvc.includes('roleAssignments'), 'authService.js still references roleAssignments');
  assert.ok(!authSvc.includes("getAll('roles')"), 'authService.js still references roles table');
  assert.ok(!authSvc.includes('super_admin'), 'authService.js still references super_admin');
  assert.ok(!authHtml.includes('Super Admin'), 'auth.html still shows Super Admin label');
});

// 5. Attachment MIME Type + Extension + 10MB Size Validation
test('validateAttachmentFile accepts valid files and rejects invalid extension, spoofed MIME, and >10MB', () => {
  assert.equal(validateAttachmentFile({ name: 'slides.pdf', type: 'application/pdf', size: 500_000 }).valid, true);
  assert.equal(validateAttachmentFile({ name: 'notes.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 500_000 }).valid, true);
  assert.equal(validateAttachmentFile({ name: 'diagram.png', type: 'image/png', size: 200_000 }).valid, true);
  assert.equal(validateAttachmentFile({ name: 'photo.jpg', type: 'image/jpeg', size: 200_000 }).valid, true);
  // Spoofed MIME
  const spoof = validateAttachmentFile({ name: 'evil.pdf', type: 'application/x-msdownload', size: 1000 });
  assert.equal(spoof.valid, false);
  assert.ok(spoof.message.includes('MIME'), `Expected Persian MIME error, got: ${spoof.message}`);
  // Invalid extension
  assert.equal(validateAttachmentFile({ name: 'script.exe', type: 'application/octet-stream', size: 1000 }).valid, false);
  // Oversized (>10MB)
  assert.equal(validateAttachmentFile({ name: 'big.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 }).valid, false);
});

// 6. Dark Mode fix & ThemeService persistence
test('paper-detail.html uses var(--pv-surface-muted) instead of #FFFDF7 and ThemeService toggles cleanly', () => {
  const pdHtml = fs.readFileSync(path.join(ROOT, 'pages/researcher/paper-detail.html'), 'utf-8');
  assert.ok(!pdHtml.includes('#FFFDF7'), 'paper-detail.html still contains hardcoded #FFFDF7');
  assert.ok(pdHtml.includes('var(--pv-surface-muted)'), 'paper-detail.html missing var(--pv-surface-muted)');
  globalThis.document = { documentElement: { setAttribute() {}, getAttribute: () => 'light' } };
  ThemeService.init();
  assert.equal(ThemeService.toggle(), 'dark');
  assert.equal(ThemeService.get(), 'dark');
  assert.equal(ThemeService.toggle(), 'light');
  assert.equal(ThemeService.get(), 'light');
});

// 7. Fonts in all 16 HTML pages, no duplicate @import, semantic <main>/<h1>, 38px mobile icon button
test('All 16 HTML pages load Google Fonts via <link> and variables.css has no duplicate @import', () => {
  const htmlFiles = [
    'index.html',
    'pages/public/auth.html', 'pages/public/403.html', 'pages/public/404.html',
    'pages/researcher/dashboard.html', 'pages/researcher/papers.html', 'pages/researcher/paper-form.html',
    'pages/researcher/paper-detail.html', 'pages/researcher/reading-lists.html', 'pages/researcher/collaboration.html',
    'pages/researcher/profile.html', 'pages/researcher/search.html',
    'pages/admin/dashboard.html', 'pages/admin/moderation.html', 'pages/admin/reports.html', 'pages/admin/categories.html'
  ];
  for (const hf of htmlFiles) {
    const html = fs.readFileSync(path.join(ROOT, hf), 'utf-8');
    assert.ok(html.includes('fonts.googleapis.com'), `${hf} missing Google Fonts <link>`);
    assert.ok(html.includes('bootstrap.rtl.min.css'), `${hf} missing Bootstrap RTL <link>`);
  }
  const varsCss = fs.readFileSync(path.join(ROOT, 'css/variables.css'), 'utf-8');
  assert.ok(!varsCss.includes('@import url('), 'css/variables.css still has duplicate @import');
});

test('Semantic landmarks (<main> in index.html, <h1> in auth.html) and 38px mobile icon buttons in responsive.css', () => {
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf-8');
  const auth = fs.readFileSync(path.join(ROOT, 'pages/public/auth.html'), 'utf-8');
  const resp = fs.readFileSync(path.join(ROOT, 'css/responsive.css'), 'utf-8');
  assert.ok(idx.includes('<main>') && idx.includes('</main>'), 'index.html missing <main>');
  assert.ok(auth.includes('<h1 '), 'auth.html missing <h1>');
  assert.ok(resp.includes('width: 38px;') && resp.includes('height: 38px;'), 'responsive.css missing 38px .pv-btn-icon');
});

// 8. Zero broken local href/src across all 16 HTML pages
test('Zero broken local href or src links across all 16 HTML pages', () => {
  const htmlFiles = [
    'index.html',
    'pages/public/auth.html', 'pages/public/403.html', 'pages/public/404.html',
    'pages/researcher/dashboard.html', 'pages/researcher/papers.html', 'pages/researcher/paper-form.html',
    'pages/researcher/paper-detail.html', 'pages/researcher/reading-lists.html', 'pages/researcher/collaboration.html',
    'pages/researcher/profile.html', 'pages/researcher/search.html',
    'pages/admin/dashboard.html', 'pages/admin/moderation.html', 'pages/admin/reports.html', 'pages/admin/categories.html'
  ];
  for (const hf of htmlFiles) {
    const html = fs.readFileSync(path.join(ROOT, hf), 'utf-8');
    const dir = path.dirname(path.join(ROOT, hf));
    for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const target = m[1];
      if (/^(?:https?:|#|mailto:|tel:|javascript:|data:)/.test(target)) continue;
      const clean = target.split('#')[0].split('?')[0];
      if (!clean) continue;
      const resolved = path.resolve(dir, clean);
      assert.ok(fs.existsSync(resolved), `Broken link in ${hf}: ${target}`);
    }
  }
});

console.log(`\nALL ${passed} SECTION 5 REGRESSION & FIX TESTS PASSED!`);
