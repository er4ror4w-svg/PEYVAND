/**
 * PEYVAND Universal Bundle Boot Test (file:// Zero-CORS Verification)
 * Boots ALL 13 page controllers inside the generated classic bundle (js/dist/peyvand-app.js)
 * with fetch() deliberately disabled (simulating direct file:// double-click on Windows)
 * and fails on any synchronous error, unhandled rejection, or console.error.
 */

import fs from 'node:fs';
import vm from 'node:vm';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let unhandled = [];
process.on('unhandledRejection', (err) => unhandled.push(err?.message || String(err)));

async function runPageTest(pageKey, role, searchStr = '') {
  const store = new Map();
  const attrs = new Map();
  const errors = [];
  unhandled = [];

  const makeEl = (tag = 'div') => {
    const el = {
      tagName: tag.toUpperCase(),
      style: {},
      dataset: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      setAttribute(k, v) { attrs.set(k, v); },
      getAttribute(k) { return attrs.get(k) || null; },
      hasAttribute: () => false,
      addEventListener() {},
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      appendChild() {},
      insertBefore() {},
      remove() {},
      focus() {},
      reset() {},
      children: [],
      options: [{ value: '', textContent: '' }],
      value: '',
      textContent: '',
      innerHTML: '',
      parentElement: null
    };
    el.parentElement = { insertBefore() {}, appendChild() {}, remove() {} };
    return el;
  };

  const sandbox = {
    console: { log() {}, warn() {}, error: (...a) => errors.push(a.join(' ')) },
    setTimeout: () => 0,
    clearTimeout() {},
    URLSearchParams,
    Intl, Date, Math, JSON, Promise, Set, Map, Array, Object, Number, String, Boolean, RegExp, Error,
    encodeURIComponent, unescape,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
      clear: () => store.clear()
    },
    document: {
      readyState: 'loading',
      documentElement: makeEl('html'),
      body: { ...makeEl('body'), getAttribute: (k) => (k === 'data-page' ? pageKey : null) },
      getElementById: () => makeEl(),
      querySelector: () => makeEl(),
      querySelectorAll: () => [],
      createElement: (t) => makeEl(t),
      addEventListener() {}
    },
    window: {
      location: { protocol: 'file:', pathname: '/C:/PEYVAND/pages/researcher/test.html', search: searchStr, href: '' },
      scrollY: 0,
      scrollTo() {},
      addEventListener() {}
    },
    fetch: async () => { throw new Error('CORS blocked on file://'); }
  };
  sandbox.globalThis = sandbox;
  sandbox.window.localStorage = sandbox.localStorage;
  sandbox.window.document = sandbox.document;

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('js/dist/seed-data.js', 'utf-8'), sandbox, { filename: 'seed-data.js' });
  vm.runInContext(fs.readFileSync('js/dist/peyvand-app.js', 'utf-8'), sandbox, { filename: 'peyvand-app.js' });

  const P = sandbox.window.PEYVAND;
  await P.StorageService.init();
  if (role === 'USER') P.AuthService.login('sara.ahmadi@peyvand.edu.ir', 'User@1234');
  if (role === 'ADMIN') P.AuthService.login('admin@peyvand.edu.ir', 'Admin@1234');

  await P.PEYVAND_PAGES[pageKey]();
  await sleep(60);

  if (errors.length > 0) throw new Error(`console.error: ${errors.join(' | ')}`);
  if (unhandled.length > 0) throw new Error(`unhandledRejection: ${unhandled.join(' | ')}`);
  console.log(`PASS [BOOT] ${pageKey} (role=${role}) -> 0 errors on file://`);
}

const tests = [
  ['landing', 'GUEST', ''],
  ['auth', 'GUEST', ''],
  ['error', 'GUEST', ''],
  ['dashboard', 'USER', ''],
  ['papers', 'USER', ''],
  ['paper-form', 'USER', ''],
  ['paper-detail', 'USER', '?id=101'],
  ['reading-lists', 'USER', ''],
  ['collaboration', 'USER', ''],
  ['profile', 'USER', ''],
  ['admin-dashboard', 'ADMIN', ''],
  ['admin-moderation', 'ADMIN', ''],
  ['admin-reports', 'ADMIN', ''],
  ['admin-roles', 'ADMIN', ''],
  ['admin-categories', 'ADMIN', ''],
  ['search', 'USER', '?q=Attention']
];

for (const [pk, role, qs] of tests) {
  await runPageTest(pk, role, qs);
}
console.log('\n=== ALL 16/16 PAGE CONTROLLERS BOOTED CLEANLY ON file:// (ZERO ERRORS) ===');
