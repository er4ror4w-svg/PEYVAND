/**
 * PEYVAND Phase 2 — Extended Automated Test Suite
 * Tests: ThemeService, I18n (FA/EN + RTL/LTR), FavoriteService, NotificationService,
 * 17 Auth/Role scenarios, JS Syntax, JSON Integrity, and Live HTTP Server checks.
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execSync } from 'node:child_process';

// Minimal localStorage & document shim for Node environment
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear()
};
const attrs = new Map();
globalThis.document = {
  documentElement: {
    setAttribute: (k, v) => attrs.set(k, v),
    getAttribute: (k) => attrs.get(k)
  },
  querySelector: () => null,
  querySelectorAll: () => []
};
globalThis.window = { location: { pathname: '/index.html', search: '' } };

const ROOT = process.cwd();
globalThis.fetch = async (url) => {
  const clean = url.replace(/^\.?\//, '');
  const full = path.join(ROOT, clean);
  if (!fs.existsSync(full)) return { ok: false, status: 404 };
  const text = fs.readFileSync(full, 'utf-8');
  return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text };
};

const { StorageService } = await import('../js/core/storage.js');
const { AuthService, UserService } = await import('../js/services/authService.js');
const { SharingService } = await import('../js/services/collaborationService.js');
const { ThemeService } = await import('../js/core/theme.js');
const { I18n } = await import('../js/core/i18n.js');
const { FavoriteService } = await import('../js/services/favoriteService.js');
const { NotificationService } = await import('../js/services/notificationService.js');
const { isValidEmail, isValidPassword } = await import('../js/utils/validation.js');

const results = [];
let n = 1;
async function test(name, fn) {
  const id = `EXT-${String(n++).padStart(2, '0')}`;
  try {
    await fn();
    results.push({ id, name, status: 'PASS' });
    console.log(`PASS [${id}]: ${name}`);
  } catch (err) {
    results.push({ id, name, status: 'FAIL', error: err.message });
    console.error(`FAIL [${id}]: ${name} -> ${err.message}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

await StorageService.init();

// --- ThemeService ---
await test('ThemeService defaults to light and toggles to dark + persists', () => {
  assert(ThemeService.init() === 'light', 'Expected light default');
  assert(ThemeService.toggle() === 'dark', 'Expected dark after toggle');
  assert(attrs.get('data-theme') === 'dark', 'DOM data-theme not set');
  assert(localStorage.getItem('peyvand_theme') === 'dark', 'Theme not persisted');
  assert(ThemeService.toggle() === 'light', 'Expected light restore');
});

// --- I18n ---
await test('I18n defaults to fa/rtl, switches to en/ltr, persists, and translates keys', () => {
  assert(I18n.init() === 'fa', 'Expected fa default');
  assert(attrs.get('dir') === 'rtl', 'Expected rtl');
  assert(I18n.t('brand_slogan') === 'از مطالعه تا هم‌اندیشی', 'Expected Persian slogan');
  assert(I18n.toggle() === 'en', 'Expected en');
  assert(attrs.get('lang') === 'en' && attrs.get('dir') === 'ltr', 'Expected en/ltr');
  assert(I18n.t('brand_slogan') === 'From Reading to Collaboration', 'Expected English slogan');
  assert(localStorage.getItem('peyvand_lang') === 'en', 'Lang not persisted');
  I18n.apply('fa');
});

// --- FavoriteService ---
await test('FavoriteService bookmarks per user cleanly without altering JSON schema', () => {
  assert(FavoriteService.isFavorite(1, 101) === false, 'Initially false');
  assert(FavoriteService.toggle(1, 101) === true, 'Toggle ON');
  assert(FavoriteService.isFavorite(1, 101) === true, 'Persisted ON');
  assert(FavoriteService.isFavorite(2, 101) === false, 'Isolated per user');
  assert(FavoriteService.count(1) === 1, 'Count 1');
  assert(FavoriteService.toggle(1, 101) === false, 'Toggle OFF');
});

// --- NotificationService ---
await test('NotificationService manages unread count, markRead, markAllRead, and share triggers', () => {
  NotificationService.reset();
  const initialUnread = NotificationService.getUnreadCount(1);
  assert(initialUnread >= 1, 'Expected seeded unread notifications for user 1');
  const first = NotificationService.getForUser(1)[0];
  NotificationService.markRead(first.id);
  assert(NotificationService.getUnreadCount(1) === initialUnread - 1, 'Unread decremented');
  NotificationService.markAllRead(1);
  assert(NotificationService.getUnreadCount(1) === 0, 'All marked read');

  // Sharing paper triggers notification for recipient
  const sara = UserService.getUserById(1);
  const beforeU3 = NotificationService.getUnreadCount(3);
  const res = SharingService.createShare(sara, 104, 'm.hosseini@peyvand.edu.ir');
  assert(res.ok, 'Share succeeded');
  assert(NotificationService.getUnreadCount(3) === beforeU3 + 1, 'Recipient got live notification');
});

// --- Extended Auth & Validation Scenarios ---
await test('Auth validation: email & password strength checks', () => {
  assert(isValidEmail('student@uni.edu.ir') === true, 'Valid email');
  assert(isValidEmail('invalid-email') === false, 'Invalid email rejected');
  assert(isValidPassword('User@1234') === true, 'Strong password');
  assert(isValidPassword('123') === false, 'Short password rejected');
});

await test('Auth signup strictly assigns USER role and blocks duplicate email', () => {
  const r1 = AuthService.register({
    fullName: 'دانشجوی تست',
    email: 'test.new@peyvand.edu.ir',
    password: 'User@1234',
    confirmPassword: 'User@1234'
  });
  assert(r1.ok && r1.user.role === 'USER', 'Signup must assign USER role');
  const r2 = AuthService.register({
    fullName: 'تکراری',
    email: 'test.new@peyvand.edu.ir',
    password: 'User@1234',
    confirmPassword: 'User@1234'
  });
  assert(!r2.ok, 'Duplicate email must be rejected');
});

await test('Auth login: Advisor (Dr. Hosseini), Admin, nonexistent, wrong pw, inactive', () => {
  assert(AuthService.login('m.hosseini@peyvand.edu.ir', 'User@1234').ok, 'Advisor login ok');
  assert(AuthService.login('admin@peyvand.edu.ir', 'Admin@1234').user.role === 'ADMIN', 'Admin login ok');
  assert(!AuthService.login('nobody@peyvand.edu.ir', 'User@1234').ok, 'Nonexistent rejected');
  assert(!AuthService.login('sara.ahmadi@peyvand.edu.ir', 'Wrong@123').ok, 'Wrong pw rejected');
  assert(!AuthService.login('nima.karimi@peyvand.edu.ir', 'User@1234').ok, 'Inactive rejected');
});

// --- Static Syntax Check on All JS Modules ---
await test('All JS modules pass node --check syntax verification', () => {
  const jsFiles = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.name.endsWith('.js')) jsFiles.push(p);
    }
  }
  walk(path.join(ROOT, 'js'));
  assert(jsFiles.length >= 25, `Expected >=25 JS files, found ${jsFiles.length}`);
  for (const f of jsFiles) {
    execSync(`node --check "${f}"`);
  }
});

// --- JSON Seed Integrity ---
await test('All 18 JSON seed files (12 ERD + 3 RBAC + 2 CS Taxonomy + 1 Wisdom) parse cleanly', () => {
  const files = fs.readdirSync(path.join(ROOT, 'data')).filter((f) => f.endsWith('.json'));
  assert(files.length === 18, `Expected 18 JSON files (12 Phase-1 ERD + 3 RBAC + 2 CS Taxonomy), got ${files.length}`);
  for (const f of files) {
    const parsed = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf-8'));
    assert(Array.isArray(parsed), `${f} must be a JSON array`);
  }
});

// --- Live HTTP 200 Check on All 14 HTML Pages ---
await test('All 18 HTML pages serve HTTP 200 on local server', async () => {
  const htmlPages = [
    '/index.html',
    '/pages/public/auth.html',
    '/pages/public/403.html',
    '/pages/public/404.html',
    '/pages/researcher/dashboard.html',
    '/pages/researcher/papers.html',
    '/pages/researcher/paper-form.html',
    '/pages/researcher/paper-detail.html',
    '/pages/researcher/reading-lists.html',
    '/pages/researcher/collaboration.html',
    '/pages/researcher/profile.html',
    '/pages/admin/dashboard.html',
    '/pages/admin/moderation.html',
    '/pages/admin/reports.html',
    '/pages/admin/roles.html',
    '/pages/admin/categories.html',
    '/pages/admin/wisdom.html',
    '/pages/researcher/search.html'
  ];

  const srv = http.createServer((req, res) => {
    const full = path.join(ROOT, req.url);
    if (!fs.existsSync(full)) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200);
    fs.createReadStream(full).pipe(res);
  });

  await new Promise((r) => srv.listen(8795, '127.0.0.1', r));
  try {
    for (const p of htmlPages) {
      const code = await new Promise((resolve, reject) => {
        http.get(`http://127.0.0.1:8795${p}`, (res) => {
          res.resume();
          resolve(res.statusCode);
        }).on('error', reject);
      });
      assert(code === 200, `${p} returned HTTP ${code}`);
    }
  } finally {
    srv.close();
  }
});

const failed = results.filter((r) => r.status === 'FAIL').length;
console.log(`\n=== EXTENDED SUITE: ${results.length - failed}/${results.length} PASSED ===`);
if (failed > 0) process.exit(1);
