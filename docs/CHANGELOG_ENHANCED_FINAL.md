# مستند تغییرات، ماتریس تطبیق و راهنمای اتصال فاز ۳ — PEYVAND Enhanced Final

## ۱. ماتریس تطبیق الزامات و مدیریت تعارض با فاز ۱

| دسته‌بندی | الزام / قابلیت | شناسه فاز ۱ / UC | صفحه / ماژول | وضعیت | روش تست |
|---|---|---|---|---|---|
| **الزام اجباری استاد** | معماری Frontend بدون Backend (HTML5, CSS3, Bootstrap 5 RTL, ES6+, JSON, LocalStorage) | راهنمای فاز ۲ | کل پروژه (`js/dist/peyvand-app.js`) | پیاده‌سازی و تأیید شده | `bundle-boot.test.mjs` (15/15 PASS) |
| **قابلیت ضروری پروژه** | احراز هویت، ثبت‌نام، مالکیت، یکتایی DOI، وضعیت مستقل، یادداشت خصوصی، اشتراک، ۴ گزارش | `FR-01`..`FR-15`, `BR-01`..`BR-14` | `PG-01` تا `PG-12` | حفظ و ارتقایافته (بدون حذف هیچ قابلیت) | `domain.test.mjs` (33/33 PASS) |
| **قابلیت امتیازی** | دیدگاه‌های بخشی مقاله و امتیازدهی | `FR-16` | `collaboration.html` | حفظ و با آواتار SVG ارتقایافته | `domain.test.mjs` PASS |
| **تکمیلی — مدیریت نقش‌ها (RBAC)** | ۴ نقش پایه قابل توسعه + ۲۹ مجوز در ۸ حوزه + تخصیص + Audit Log | تعمیق `FR-02` و `FR-13` | `pages/admin/roles.html` + `rbacService.js` | پیاده‌سازی کامل (شبیه‌سازی سمت کلاینت) | `rbac-search-avatar.test.mjs` (19 تست RBAC PASS) |
| **تکمیلی — بازطراحی داشبورد** | بنر اسلامی‌ـ‌پژوهشی، ۸ کارت KPI کلیک‌پذیر، نمودار انیمیشنی با Tooltip، جدول تعاملی با فیلتر/مرتب‌سازی/کارت موبایل، بخش‌های کامل پایین صفحه | `PG-03` | `dashboard.html` + `researcherDashboardPage.js` | بازطراحی کامل ۱۲ ستونه | `bundle-boot.test.mjs` + `enhanced-suite.mjs` |
| **تکمیلی — سیستم آواتار SVG** | ۱۶ آواتار مینیمال و هندسه اسلامی بدون حروف اول نام، گالری انتخاب و ذخیره | `PG-09` + سراسری | `js/components/avatars.js` + `profile.html` | جایگزین کامل دایره‌های حروف اول در کل سامانه | `rbac-search-avatar.test.mjs` (5 تست آواتار PASS) |
| **تکمیلی — تم اسلامی‌ـ‌پژوهشی** | پالت `#101714`, `#087F5B`, `#174D38`, `#16A34A`, `#A8D5B8`, `#C8A45D`, `#F4F1E8`, `#FFFFFF` + گره‌چینی محدود | Design System | `css/variables.css` + `css/islamic-theme.css` | پیاده‌سازی در حالت روشن و تاریک + `prefers-reduced-motion` | اسکن CSS/HTML و تست تم PASS |
| **تکمیلی — جست‌وجوی دوسطحی** | جست‌وجوی سریع سراسری با تاریخچه و `Ctrl+K` + صفحه مستقل جست‌وجوی پیشرفته با فیلترهای ترکیبی و ذخیره فیلتر | `FR-05` / `UC-05` | `ui.js` + `pages/researcher/search.html` + `searchPage.js` | پیاده‌سازی کامل با نرمال‌سازی ی/ي و ک/ك | `rbac-search-avatar.test.mjs` (4 تست جست‌وجو PASS) |

### شفاف‌سازی تعارض احتمالی با فاز ۱ و راهکار سازگار
- **تعارض:** در سند فاز اول، نقش کاربران در جدول `users` به‌صورت دو مقدار `USER` و `ADMIN` تعریف شده بود، در حالی که دستور تکمیلی ۴ نقش قابل توسعه (`Super Admin`, `Admin`, `Researcher`, `User`) و مجوزهای جزئی در سطح عملیات را می‌خواهد.
- **راهکار سازگار:** ۱۲ فایل JSON مصوب فاز ۱ (از جمله فیلد `role: "USER" | "ADMIN"` در `users.json`) بدون تغییر مخرب حفظ شدند. ۳ فایل JSON الحاقی (`roles.json`, `role-assignments.json`, `rbac-audit-logs.json`) اضافه شدند که هر نقش دارای `base_role` سازگار با فاز ۱ و آرایه مجوزهای جزئی (`permissions[]`) است. همچنین قانون حریم خصوصی `BR-04` و `BR-12` به‌صورت تخطی‌ناپذیر حفظ شده و هیچ نقشی (حتی مدیر ارشد) به یادداشت‌های خصوصی پژوهشگران دسترسی ندارد.

---

## ۲. قابلیت‌های واقعی در برابر شبیه‌سازی سمت Frontend

- **واقعاً کار می‌کنند (در مرورگر با `LocalStorage`):** ورود/ثبت‌نام، ساخت/ویرایش/حذف نقش و مجوز، تخصیص نقش با تأیید و ثبت Audit Log، تغییر وضعیت مطالعه، ثبت/ویرایش/حذف مقاله و خلاصه و یادداشت خصوصی و فهرست مطالعه، اشتراک‌گذاری و لغو اشتراک، انتخاب و ذخیره ۱۶ آواتار SVG، جست‌وجوی سریع با تاریخچه، جست‌وجوی پیشرفته با ذخیره فیلتر پرکاربرد و حفظ URL، خروجی CSV (UTF-8 BOM)، تم روشن/تاریک و دوزبانه FA/EN.
- **صرفاً شبیه‌سازی سمت Frontend (در انتظار فاز ۳ Backend):** احراز هویت و نگهداری سشن در `localStorage` (امنیت واقعی و JWT/HttpOnly Cookie باید در سرور پیاده‌سازی شود)، ذخیره پیش‌نمایش فایل‌های PDF/ضمیمه در حافظه مرورگر، و مودال فراموشی رمز عبور.

---

## ۳. نقشه راه اتصال به Backend (فاز ۳ — Modular Monolith + REST API)

برای انتقال این Frontend به Backend واقعی، تنها لایه `js/services/*` و `js/core/storage.js` باید به `fetch('/api/v1/...')` متصل شوند:
1. **Auth & RBAC API:** پیاده‌سازی `/api/v1/auth/*` (با HttpOnly Cookie / JWT) و `/api/v1/admin/roles`, `/api/v1/admin/users/:id/role`, `/api/v1/admin/rbac-audit` با Middleware بررسی مجوز سمت سرور.
2. **Database Tables:** افزودن ۳ جدول `roles`, `role_permissions`, `user_roles` و `rbac_audit_logs` در کنار ۱۲ جدول ERD فاز ۱ و افزودن ستون `avatar_id` به جدول `users`.
3. **File Storage & Search:** اتصال بارگذاری PDF و پیوست‌ها به Object Storage (مانند MinIO/S3) و پیاده‌سازی Full-Text Search (PostgreSQL `tsvector` یا Elasticsearch) با فیلتر مالکیت در سطح Query.
