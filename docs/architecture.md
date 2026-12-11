# مستند معماری سمت کاربر سامانه پیوند (Frontend Architecture — Phase 2)

## ۱. هم‌راستایی با معماری مصوب فاز اول
معماری کلان سامانه پیوند در فاز اول به صورت **`Modular Monolith + Layered Architecture + REST API`** تصویب شده است. در فاز دوم، لایه Frontend با تفکیک دقیق مسئولیت‌ها طراحی شده است تا در فاز سوم بتوان تنها با جایگزینی لایه `DataRepository` با فراخوانی‌های `fetch()` به REST API، سامانه را بدون بازنویسی صفحات به Backend متصل کرد.

## ۲. لایه‌های پیاده‌سازی‌شده در Frontend
1. **لایه نمایش (Presentation Layer — `index.html`, `pages/`, `css/`, `js/components/`, `js/pages/`):**
   - **۱۶ صفحه HTML5 معنایی با RTL کامل:** شامل ۱۲ صفحه هسته (`PG-01` تا `PG-12`)، ۲ زیرصفحه تخصصی (`pages/researcher/search.html` برای `FR-05`/`UC-05` و `pages/admin/categories.html` برای `FR-04`/`UC-04`) و ۲ صفحه خطای دسترسی (`403.html` و `404.html`).
   - **سیستم طراحی ماژولار CSS3:** شامل `variables.css`، `reset.css`، `layout.css`، `components.css`، `responsive.css`، `animations.css`، `islamic-theme.css`، `main.css` و پوشه `css/pages/` با تم تأییدشده **Emerald / Charcoal**، فونت‌های `Vazirmatn`، `Estedad` و `Inter` و آیکون‌های Duotone SVG.
   - **کامپوننت‌های مشترک (`js/components/`):** `ui.js` (AppShell، Toast، Modal، Confirm، Pagination)، `charts.js`، `icons.js`، `avatars.js`، `heroNetwork.js`، `topicPicker.js` و `passwordStrength.js`.
   - **کنترلرهای اختصاصی صفحات (`js/pages/`):** ۱۴ کنترلر ماژولار بدون ورود منطق کسب‌وکار به HTML.
2. **لایه سرویس‌های دامنه و قوانین کسب‌وکار (`js/services/`, `js/core/permissions.js`):**
   - `authService.js`: احراز هویت شبیه‌سازی‌شده و مدیریت حساب کاربران (صرفاً ۲ نقش رسمی `USER` و `ADMIN`).
   - `paperService.js`: CRUD مقالات، جست‌وجو/فیلتر، مدیریت دسته‌بندی‌ها (`FR-04`/`UC-04`)، یکتایی DOI (`BR-02`) و حذف آبشاری (`BR-10`).
   - `studyService.js`: فهرست مطالعه (`FR-06`)، وضعیت مطالعه مستقل (`BR-07`)، خلاصه‌نویسی (`BR-13`)، ضمایم (`BR-14`) و یادداشت کاملاً خصوصی (`BR-04`).
   - `collaborationService.js`: اشتراک‌گذاری/لغو (`BR-06`/`BR-09`) و نظردهی کلی/بخشی (`FR-12`/`FR-16`).
   - `reportService.js`: محاسبه پویا و لحظه‌ای گزارش‌های `RP-01` تا `RP-04` (`FR-14`/`UC-14`).
   - `favoriteService.js`، `recentViewService.js` و `notificationService.js`: سرویس‌های کمکی سمت مرورگر بدون تغییر در اسکیمای ۱۲ فایل JSON.
   - `permissions.js`: نقطه کنترل متمرکز نقش‌های `USER`/`ADMIN`، مالکیت، اشتراک و هدایت `403`.
3. **لایه دسترسی به داده، نشست و باندل همگانی (`js/core/storage.js`, `js/core/session.js`, `js/dist/`):**
   - بارگذاری اولیه **دقیقاً ۱۲ فایل JSON** از پوشه `data/` (۱۱ موجودیت ERD فاز اول + `ActivityLog`) به‌عنوان **Seed Data**.
   - نگهداری تمام تغییرات در `LocalStorage` با کلید نسخه‌بندی‌شده (`peyvand_db_v1`) و مکانیزم بازیابی (`Reset Demo`).
   - باندل همگانی `js/dist/seed-data.js` و `js/dist/peyvand-app.js` (تولیدشده توسط `scripts/build-bundle.py`) برای اجرای بدون خطای CORS در هر دو حالت `file://` و `http://localhost`.

## ۳. محدودیت‌های معماری فاز دوم و مسیر انتقال به فاز سوم
- تمام کنترل‌های `PermissionService` و `SessionService` در سطح مرورگر هستند و برای امنیت واقعی در فاز سوم به میان‌افزارهای سمت سرور و پایگاه‌داده رابطه‌ای (`FR-15`) منتقل خواهند شد.
- الگوریتم هش شبیه‌سازی‌شده SHA-256 در فاز سوم با هش امن سمت سرور (`bcrypt`/`Argon2`) جایگزین می‌شود.
