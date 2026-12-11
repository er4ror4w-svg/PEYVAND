#!/usr/bin/env python3
"""
PEYVAND Zero-CORS Universal Browser Bundler
Builds js/dist/seed-data.js and js/dist/peyvand-app.js from the modular ES6 js/ sources
and data/*.json files so ALL 14 HTML pages run 100% natively on BOTH:
  - file:// (direct double-click on Windows)
  - http://localhost (VS Code Live Server / Python / Node / GitHub Pages)
while keeping the modular ES6 source tree (js/) and 12 JSON files (data/) 100% intact.
"""

import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "js", "dist")
os.makedirs(DIST, exist_ok=True)

SEED_MAP = [
    ("users", "users.json"),
    ("categories", "categories.json"),
    ("papers", "papers.json"),
    ("readingLists", "reading-lists.json"),
    ("readingListItems", "reading-list-items.json"),
    ("readingProgress", "reading-progress.json"),
    ("summaries", "summaries.json"),
    ("attachments", "attachments.json"),
    ("notes", "notes.json"),
    ("shares", "shares.json"),
    ("comments", "comments.json"),
    ("activityLogs", "activity-logs.json"),
]

# 1. Build js/dist/seed-data.js from the 12 official JSON files
seed_obj = {}
for key, fname in SEED_MAP:
    with open(os.path.join(ROOT, "data", fname), encoding="utf-8") as f:
        seed_obj[key] = json.load(f)

seed_js = (
    "/* Auto-generated from data/*.json for seamless file:// fallback */\n"
    "window.__PEYVAND_SEED_DATA__ = "
    + json.dumps(seed_obj, ensure_ascii=False)
    + ";\n"
)
with open(os.path.join(DIST, "seed-data.js"), "w", encoding="utf-8") as f:
    f.write(seed_js)

# 2. Bundle modular ES6 core, utils, services, and components in topological order
SHARED_MODULES = [
    "js/config/constants.js",
    "js/core/theme.js",
    "js/core/i18n.js",
    "js/utils/helpers.js",
    "js/utils/validation.js",
    "js/core/storage.js",
    "js/core/session.js",
    "js/core/permissions.js",
    "js/services/favoriteService.js",
    "js/services/recentViewService.js",
    "js/services/notificationService.js",
    "js/services/authService.js",
    "js/services/paperService.js",
    "js/services/studyService.js",
    "js/services/collaborationService.js",
    "js/services/reportService.js",
    "js/components/icons.js",
    "js/components/avatars.js",
    "js/components/charts.js",
    "js/components/heroNetwork.js",
    "js/components/topicPicker.js",
    "js/components/passwordStrength.js",
    "js/components/ui.js",
]

PAGE_CONTROLLERS = [
    ("landing", "js/pages/landingPage.js"),
    ("auth", "js/pages/authPage.js"),
    ("dashboard", "js/pages/researcherDashboardPage.js"),
    ("papers", "js/pages/papersPage.js"),
    ("paper-form", "js/pages/paperFormPage.js"),
    ("paper-detail", "js/pages/paperDetailPage.js"),
    ("reading-lists", "js/pages/readingListsPage.js"),
    ("collaboration", "js/pages/collaborationPage.js"),
    ("profile", "js/pages/profilePage.js"),
    ("admin-dashboard", "js/pages/adminDashboardPage.js"),
    ("admin-moderation", "js/pages/adminModerationPage.js"),
    ("admin-reports", "js/pages/adminReportsPage.js"),
    ("admin-categories", "js/pages/adminCategoriesPage.js"),
    ("search", "js/pages/searchPage.js"),
]


def strip_esm(code: str, is_shared: bool = True) -> str:
    # Remove multi-line or single-line import statements
    code = re.sub(r"^\s*import\s+[\s\S]*?from\s+['\"][^'\"]+['\"];?\s*$", "", code, flags=re.M)
    # Remove export keywords
    code = re.sub(r"^\s*export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\s)", "", code, flags=re.M)
    code = re.sub(r"^\s*export\s*\{[^}]*\};?\s*$", "", code, flags=re.M)
    return code.strip()


def avoid_shared_var_collisions(rel_path: str, code: str) -> str:
    # Both theme.js and i18n.js declare `const listeners = new Set();`
    if rel_path == "js/core/theme.js":
        code = re.sub(r"\blisteners\b", "_themeListeners", code)
    elif rel_path == "js/core/i18n.js":
        code = re.sub(r"\blisteners\b", "_i18nListeners", code)
    return code


parts = [
    "/* ============================================================\n"
    "   PEYVAND Universal Browser Bundle (file:// + http://localhost)\n"
    "   Generated from modular ES6 sources in js/\n"
    "   ============================================================ */\n"
    "(function () {\n"
    "  'use strict';\n"
]

for rel in SHARED_MODULES:
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        raw = f.read()
    cleaned = avoid_shared_var_collisions(rel, strip_esm(raw, is_shared=True))
    parts.append(f"\n  /* --- {rel} --- */\n{cleaned}\n")

# Expose key APIs for debugging/testing if needed
parts.append("""
  /* --- Page Registry --- */
  const PEYVAND_PAGES = {};

  PEYVAND_PAGES['error'] = async function () {
    ThemeService.init();
    I18n.init();
    await StorageService.init();

    const user = SessionService.getCurrentUser();
    const dashBtn = document.getElementById('error-dashboard-btn');
    const homeBtn = document.getElementById('error-home-btn');
    const loginBtn = document.getElementById('error-login-btn');
    if (user && dashBtn) {
      const isAdmin = PermissionService.canAccessAdminPanel(user);
      dashBtn.href = resolvePath(isAdmin ? 'pages/admin/dashboard.html' : 'pages/researcher/dashboard.html');
      dashBtn.textContent = isAdmin ? 'بازگشت به داشبورد مدیریت' : 'بازگشت به داشبورد پژوهشگر';
      dashBtn.classList.remove('hidden');
      if (homeBtn) {
        homeBtn.classList.remove('pv-btn-primary');
        homeBtn.classList.add('pv-btn-outline');
      }
      if (loginBtn) {
        loginBtn.classList.add('hidden');
      }
    }

    const reasonBox = document.getElementById('error-reason-box');
    const reason = getQueryParam('reason');
    if (reasonBox && reason) {
      const reasonMessages = {
        admin_required: 'این بخش صرفاً برای نقش رسمی مدیر سامانه (ADMIN) قابل دسترسی است.',
        permission_denied: 'حساب کاربری شما مجوز لازم برای مشاهده یا ویرایش این منبع را ندارد.'
      };
      if (reasonMessages[reason]) {
        reasonBox.textContent = reasonMessages[reason];
        reasonBox.classList.remove('hidden');
      }
    }
  };
""")

for page_key, rel in PAGE_CONTROLLERS:
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        raw = f.read()
    cleaned = strip_esm(raw, is_shared=False)
    parts.append(
        f"\n  /* --- PAGE: {page_key} ({rel}) --- */\n"
        f"  PEYVAND_PAGES['{page_key}'] = function () {{\n"
        f"{cleaned}\n"
        f"  }};\n"
    )

parts.append("""
  /* --- Bootstrap current page --- */
  function boot() {
    const pageKey = document.body && document.body.getAttribute('data-page');
    if (pageKey && typeof PEYVAND_PAGES[pageKey] === 'function') {
      Promise.resolve(PEYVAND_PAGES[pageKey]()).catch((err) => {
        console.error('PEYVAND Page Error [' + pageKey + ']:', err);
        if (typeof Toast !== 'undefined') {
          Toast.error('خطا در اجرای صفحه: ' + (err && err.message ? err.message : String(err)));
        }
      });
    }
  }

  window.PEYVAND = {
    StorageService,
    SessionService,
    AuthService,
    ThemeService,
    I18n,
    FavoriteService,
    RecentViewService,
    AvatarService,
    NotificationService,
    pvIcon,
    PEYVAND_PAGES
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
""")

bundle_path = os.path.join(DIST, "peyvand-app.js")
with open(bundle_path, "w", encoding="utf-8") as f:
    f.write("".join(parts))

print(f"Built {os.path.relpath(os.path.join(DIST, 'seed-data.js'), ROOT)} and {os.path.relpath(bundle_path, ROOT)}")

# 3. Wire all 14 HTML pages to load classic scripts + data-page attribute + Estedad/Vazirmatn/Inter font
HTML_PAGE_MAP = {
    "index.html": ("landing", "./"),
    "pages/public/auth.html": ("auth", "../../"),
    "pages/public/403.html": ("error", "../../"),
    "pages/public/404.html": ("error", "../../"),
    "pages/researcher/dashboard.html": ("dashboard", "../../"),
    "pages/researcher/papers.html": ("papers", "../../"),
    "pages/researcher/paper-form.html": ("paper-form", "../../"),
    "pages/researcher/paper-detail.html": ("paper-detail", "../../"),
    "pages/researcher/reading-lists.html": ("reading-lists", "../../"),
    "pages/researcher/collaboration.html": ("collaboration", "../../"),
    "pages/researcher/profile.html": ("profile", "../../"),
    "pages/admin/dashboard.html": ("admin-dashboard", "../../"),
    "pages/admin/moderation.html": ("admin-moderation", "../../"),
    "pages/admin/reports.html": ("admin-reports", "../../"),
    "pages/admin/categories.html": ("admin-categories", "../../"),
    "pages/researcher/search.html": ("search", "../../"),
}

FONT_LINK = 'https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&family=Estedad:wght@500;600;700;800&family=Inter:wght@400;500;600;700&family=Vazirmatn:wght@400;500;600;700&display=swap'

for rel_html, (page_key, prefix) in HTML_PAGE_MAP.items():
    full_html = os.path.join(ROOT, rel_html)
    with open(full_html, encoding="utf-8") as f:
        html = f.read()

    # Standardize Google Fonts link to Estedad + Vazirmatn + Inter across all 14 pages
    html = re.sub(
        r'https://fonts\.googleapis\.com/css2\?[^"\']+',
        FONT_LINK,
        html,
    )

    # Add or update data-page on <body>
    if re.search(r'<body\b[^>]*data-page=', html):
        html = re.sub(r'data-page="[^"]*"', f'data-page="{page_key}"', html, count=1)
    else:
        html = re.sub(r"<body\b", f'<body data-page="{page_key}"', html, count=1)

    # Remove any old <script type="module">...</script> or existing dist scripts
    html = re.sub(r'\s*<script\s+type="module"[\s\S]*?</script>', "", html)
    html = re.sub(r'\s*<script\s+src="[^"]*js/dist/[^"]*"></script>', "", html)

    # Inject classic scripts right before </body>
    classic_scripts = (
        f'\n  <script src="{prefix}js/dist/seed-data.js"></script>'
        f'\n  <script src="{prefix}js/dist/peyvand-app.js"></script>\n</body>'
    )
    html = html.replace("</body>", classic_scripts, 1)

    with open(full_html, "w", encoding="utf-8") as f:
        f.write(html)

print(f"Updated all {len(HTML_PAGE_MAP)} HTML pages to universal zero-CORS bundle & Estedad/Vazirmatn/Inter typography!")
