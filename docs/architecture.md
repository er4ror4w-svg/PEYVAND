# مستند معماری سمت کاربر سامانه پیوند (Frontend Architecture — Phase 2)

## ۱. هم‌راستایی با معماری مصوب فاز اول
معماری کلان سامانه پیوند در فاز اول به صورت **`Modular Monolith + Layered Architecture + REST API`** تصویب شده است. در فاز دوم، لایه Frontend با تفکیک دقیق مسئولیت‌ها طراحی شده است تا در فاز سوم بتوان تنها با جایگزینی لایه `DataRepository` با فراخوانی‌های `fetch()` به FastAPI REST API، سامانه را بدون بازنویسی صفحات به Backend متصل کرد.

## ۲. لایه‌های پیاده‌سازی‌شده در Frontend
1. **لایه نمایش (Presentation Layer — `pages/`, `css/`, `js/components/`, `js/pages/`):**
   - ۱۲ صفحه رسمی HTML5 با ساختار معنایی و RTL کامل
   - سیستم طراحی ماژولار (`variables.css`, `reset.css`, `layout.css`, `components.css`, `responsive.css`)
   - کامپوننت‌های مشترک (`ui.js`: Toast, Modal, Confirm, Pagination, AppShell؛ `charts.js`: نمودارهای میله‌ای و دایره‌ای SVG)
   - کنترلرهای سبک هر صفحه در `js/pages/` بدون ورود منطق کسب‌وکار به HTML
2. **لایه سرویس‌های دامنه و قوانین کسب‌وکار (Service & Domain Layer — `js/services/`, `js/core/permissions.js`):**
   - `authService.js`: احراز هویت شبیه‌سازی‌شده و مدیریت حساب کاربران
   - `paperService.js`: CRUD مقالات، جست‌وجو/فیلتر، دسته‌بندی‌ها، `BR-02` و حذف آبشاری `BR-10`
   - `studyService.js`: فهرست مطالعه، وضعیت مطالعه مستقل `BR-07`, خلاصه‌نویسی، ضمایم و یادداشت خصوصی `BR-04`
   - `collaborationService.js`: اشتراک‌گذاری/لغو `BR-06`/`BR-09` و نظردهی کلی/بخشی `FR-12`/`FR-16`
   - `reportService.js`: محاسبه پویا و لحظه‌ای گزارش‌های `RP-01` تا `RP-04`
   - `permissions.js`: نقطه کنترل متمرکز نقش‌ها، مالکیت، اشتراک و هدایت `403`
3. **لایه دسترسی به داده و نشست (Data & Session Layer — `js/core/storage.js`, `js/core/session.js`):**
   - بارگذاری اولیه ۱۲ فایل JSON از پوشه `data/` به‌عنوان **Seed Data** در اولین اجرا
   - نگهداری تمام تغییرات در `LocalStorage` با کلید نسخه‌بندی‌شده (`peyvand_db_v1`, `schemaVersion: 1.0.0`) و مکانیزم Migration
   - ذخیره پیش‌نمایش فایل‌های آپلودی کوچک (زیر ۱.۲MB) با مدیریت خطای `QuotaExceededError`
   - مدیریت نشست کاربر با انقضای ۲۴ ساعته (`peyvand_session_v1`)

## ۳. محدودیت‌های معماری فاز دوم و مسیر انتقال به فاز سوم
- تمام کنترل‌های `PermissionService` و `SessionService` در سطح مرورگر هستند و برای امنیت واقعی باید در فاز سوم توسط میان‌افزارهای FastAPI (`Depends(get_current_user)` و `Depends(require_admin)`) و پایگاه داده `PostgreSQL` اجرا شوند.
- الگوریتم هش شبیه‌سازی‌شده SHA-256 در فاز سوم با `bcrypt` سمت سرور جایگزین خواهد شد.

---

## ماژول‌های اضافه‌شده در نسخه Enhanced Final

- `js/services/recentViewService.js`: سرویس نگهداری تاریخچه بازدید اخیر مقالات به ازای هر کاربر در `localStorage` (سقف ۸ مقاله، پاک‌سازی خودکار هنگام Reset Demo).
- `js/pages/landingPage.js`: کنترلر پویا برای `PG-01` با تابع شفاف رتبه‌بندی `computeTopPapers`.
- `tests/enhanced-suite.mjs`: مجموعه ۲۳ تست خودکار برای راستی‌آزمایی FK، سرویس‌های جدید و حذف کامل ایموجی‌ها.
