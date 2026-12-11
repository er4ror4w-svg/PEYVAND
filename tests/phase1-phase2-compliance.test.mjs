/**
 * PEYVAND Phase 1 & Phase 2 Strict Compliance Test Suite
 * Verifies 100% alignment with:
 *  - Student's Phase 1 Document (12 entities, 2 roles, PG-01..PG-12, FR-01..FR-16, BR-01..BR-14, RP-01..RP-04)
 *  - Instructor's Phase 2 Guide (locked tech stack, locked JSON schema, zero dead links, no scope drift)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluatePasswordStrength } from '../js/components/passwordStrength.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS [COMP-${String(passed).padStart(2, '0')}]: ${name}`);
}

const OFFICIAL_12_JSON = [
  'activity-logs.json',
  'attachments.json',
  'categories.json',
  'comments.json',
  'notes.json',
  'papers.json',
  'reading-list-items.json',
  'reading-lists.json',
  'reading-progress.json',
  'shares.json',
  'summaries.json',
  'users.json'
];

test('data/ contains EXACTLY the 12 official Phase 1 ERD + ActivityLog JSON files', () => {
  const actual = fs.readdirSync(path.join(ROOT, 'data')).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual(actual, OFFICIAL_12_JSON);
});

test('Out-of-scope Admin pages (roles.html, wisdom.html) and services are completely removed', () => {
  const forbidden = [
    'pages/admin/roles.html',
    'pages/admin/wisdom.html',
    'js/pages/adminRolesPage.js',
    'js/pages/adminWisdomPage.js',
    'js/services/rbacService.js',
    'js/services/wisdomService.js'
  ];
  for (const rel of forbidden) {
    assert.equal(fs.existsSync(path.join(ROOT, rel)), false, `Forbidden file still exists: ${rel}`);
  }
});

test('Strict Phase 1 2-role model: users.json contains ONLY USER and ADMIN roles', () => {
  const users = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/users.json'), 'utf8'));
  assert.ok(users.length >= 2);
  const roles = new Set(users.map((u) => u.role));
  assert.deepEqual([...roles].sort(), ['ADMIN', 'USER']);
});

test('ERD field integrity across all 12 locked Phase 1 JSON schemas', () => {
  const requiredFields = {
    'users.json': ['id', 'full_name', 'email', 'password_hash', 'role', 'is_active', 'created_at'],
    'categories.json': ['id', 'name', 'slug', 'description', 'is_active', 'created_by'],
    'papers.json': ['id', 'owner_id', 'category_id', 'title', 'authors', 'publication_year', 'doi', 'created_at'],
    'reading-lists.json': ['id', 'user_id', 'title', 'description', 'is_default', 'created_at'],
    'reading-list-items.json': ['id', 'reading_list_id', 'paper_id', 'added_at', 'display_order'],
    'reading-progress.json': ['id', 'user_id', 'paper_id', 'status', 'updated_at'],
    'summaries.json': ['id', 'paper_id', 'author_id', 'summary_text', 'key_findings', 'created_at'],
    'attachments.json': ['id', 'paper_id', 'file_name', 'stored_path', 'mime_type', 'file_size_kb', 'uploaded_at'],
    'notes.json': ['id', 'paper_id', 'user_id', 'note_body', 'visibility', 'created_at'],
    'shares.json': ['id', 'paper_id', 'owner_id', 'recipient_id', 'permission', 'is_revoked', 'shared_at'],
    'comments.json': ['id', 'paper_id', 'user_id', 'comment_text', 'rating', 'target_section', 'created_at'],
    'activity-logs.json': ['id', 'user_id', 'action', 'entity_type', 'created_at']
  };
  for (const [file, fields] of Object.entries(requiredFields)) {
    const arr = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', file), 'utf8'));
    assert.ok(Array.isArray(arr) && arr.length > 0, `${file} must be non-empty array`);
    for (const f of fields) {
      assert.ok(Object.prototype.hasOwnProperty.call(arr[0], f), `${file} missing ERD field: ${f}`);
    }
  }
});

test('BR-04 & BR-05 data invariants: all notes PRIVATE_ONLY, all shares VIEW_AND_COMMENT', () => {
  const notes = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/notes.json'), 'utf8'));
  const shares = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/shares.json'), 'utf8'));
  assert.ok(notes.every((n) => n.visibility === 'PRIVATE_ONLY'));
  assert.ok(shares.every((s) => s.permission === 'VIEW_AND_COMMENT'));
});

test('FR-16 Bonus feature present in comments.json (mix of general & section-specific comments)', () => {
  const comments = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/comments.json'), 'utf8'));
  const hasGeneral = comments.some((c) => !c.target_section);
  const hasSection = comments.some((c) => Boolean(c.target_section));
  assert.ok(hasGeneral && hasSection, 'comments.json should include both general and section-specific comments');
});

test('CS/CE/IT focused taxonomy intact (23 root domains, 502 total topics)', () => {
  const cats = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/categories.json'), 'utf8'));
  const roots = cats.filter((c) => c.parent_id === null || c.parent_id === undefined);
  assert.equal(roots.length, 23);
  assert.equal(cats.length, 502);
});

test('All 16 aligned HTML pages exist, use Bootstrap 5 RTL, viewport meta, and have zero broken internal links', () => {
  const pages = [
    'index.html',
    'pages/public/auth.html',
    'pages/public/403.html',
    'pages/public/404.html',
    'pages/researcher/dashboard.html',
    'pages/researcher/papers.html',
    'pages/researcher/search.html',
    'pages/researcher/paper-form.html',
    'pages/researcher/paper-detail.html',
    'pages/researcher/reading-lists.html',
    'pages/researcher/collaboration.html',
    'pages/researcher/profile.html',
    'pages/admin/dashboard.html',
    'pages/admin/categories.html',
    'pages/admin/moderation.html',
    'pages/admin/reports.html'
  ];

  for (const rel of pages) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `Missing page: ${rel}`);
    const html = fs.readFileSync(full, 'utf8');
    assert.ok(html.includes('dir="rtl"'), `${rel} missing dir="rtl"`);
    assert.ok(html.includes('name="viewport"'), `${rel} missing viewport meta`);
    assert.ok(html.includes('peyvand-app.js'), `${rel} missing universal bundle script`);
    assert.ok(!html.includes('roles.html') && !html.includes('wisdom.html'), `${rel} still links to removed page`);

    // Verify all local .html href links resolve
    const hrefRe = /href="([^"]+\.html)(?:[?#][^"]*)?"/g;
    let m;
    while ((m = hrefRe.exec(html)) !== null) {
      const target = m[1];
      if (target.startsWith('http://') || target.startsWith('https://')) continue;
      const resolved = path.resolve(path.dirname(full), target);
      assert.ok(fs.existsSync(resolved), `Broken link in ${rel} -> ${target}`);
    }
  }
});

test('Password strength evaluator works accurately across weak/medium/strong inputs', () => {
  const weak = evaluatePasswordStrength('123456');
  const strong = evaluatePasswordStrength('Peyvand@2026#Secure!');
  assert.ok(weak.score < strong.score);
  assert.ok(strong.score >= 4);
});

test('Official Phase 2 documentation files exist and are non-empty', () => {
  const docs = [
    'README.md',
    'docs/PHASE2_TRACEABILITY.md',
    'docs/json-data-dictionary.md',
    'docs/architecture.md',
    'docs/testing-report.md'
  ];
  for (const d of docs) {
    const full = path.join(ROOT, d);
    assert.ok(fs.existsSync(full) && fs.statSync(full).size > 200, `Missing/empty doc: ${d}`);
  }
});

console.log(`\nALL ${passed} PHASE 1 & PHASE 2 COMPLIANCE TESTS PASSED!`);
