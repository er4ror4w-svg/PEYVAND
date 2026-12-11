# گزارش نهایی تضمین کیفیت (FINAL QA REPORT) — پروژه PEYVAND (فاز دوم)

- **پروژه:** سامانه پیوند (PEYVAND) — از مطالعه تا هم‌اندیشی
- **دانشجو:** محمدمهدی کریمی شرودانی (`402103226`) | **استاد:** دکتر عطیه فیروزه
- **مبنای بررسی:** تطبیق کامل فایل ZIP بارگذاری‌شده (`PEYVAND_Phase2_Submission.zip` — کامیت `efca49e`) با ۶ گزارش ممیزی و مستند نهایی فاز اول.

---

## ۱. اختلاف‌های شناسایی‌شده میان ZIP بارگذاری‌شده و شش گزارش

بررسی مستقیم کدهای موجود در ZIP نشان داد که نسخه داخل ZIP مربوط به پیش از اعمال اصلاحات مرحله اول و دوم بوده و ۱۶ ایراد شناخته‌شده همچنان در آن وجود داشت. تمامی این موارد برطرف و در نسخه نهایی اعمال شدند:

### الف) اصلاحات عملکردی و امنیتی
1. **پشتیبانی امن از `?next=` و جلوگیری از Open Redirect:** افزودن تابع `resolveSafeNextPath()` در `js/utils/validation.js` و اتصال آن به `js/pages/authPage.js`. تنها مسیرهای داخلی معتبر (`pages/researcher/*.html` و `pages/admin/*.html`) پذیرفته می‌شوند، آدرس‌های خارجی (`http:`/`https:`/`//`/`javascript:`/`data:`/`..`/`\`) مسدود می‌شوند و کاربر `USER` به مسیرهای `admin/` هدایت نمی‌شود.
2. **حذف کامل دکمه و مودال شکسته «پیشنهاد موضوع جدید»:** حذف `#btn-suggest-topic` از `pages/researcher/paper-form.html` و حذف شنونده کلیک و فراخوانی ناموجود `CategoryService.submitSuggestion()` از `js/pages/paperFormPage.js`.
3. **حذف تب مرده و کارت آمار ثابت «پیشنهادهای کاربران»:** حذف تب `data-cat-tab="suggestions"` و عبارت قدیمی از `pages/admin/categories.html` و حذف کارت آمار ثابت `0` از `js/pages/adminCategoriesPage.js`.
4. **پاک‌سازی کامل ارجاعات منسوخ RBAC:** حذف ارجاعات به `roles`، `roleAssignments` و شرط مرده `super_admin` از `js/services/authService.js` و جایگزینی برچسب `Super Admin` با `مدیر سامانه (ADMIN)` در `pages/public/auth.html`.
5. **تکمیل اعتبارسنجی MIME Type فایل پیوست (`BR-14` / `NFR-04`):** افزودن بررسی `FILE_RULES.ATTACHMENT_MIMES` به `validateAttachmentFile()` در `js/utils/validation.js` در کنار بررسی پسوند و سقف حجم ۱۰ مگابایت با پیام خطای فارسی. *(یادآوری صادقانه: بررسی MIME در مرورگر جایگزین اعتبارسنجی باینری سمت سرور در فاز سوم نیست.)*
6. **تکمیل صفحات خطای `403.html` و `404.html`:** افزودن Bootstrap 5 RTL، فونت‌های فارسی، تگ `<main>`، کلاس استاندارد `justify-content-center`، نمایش علت خطای `403` از پارامتر `?reason=` (`admin_required` / `permission_denied`) و دکمه هوشمند بازگشت به داشبورد متناسب با نقش واقعی `USER` یا `ADMIN` در `scripts/build-bundle.py`.

### ب) اصلاحات UI/UX و دسترس‌پذیری
1. **رفع مشکل کنتراست تم تاریک در `pages/researcher/paper-detail.html`:** جایگزینی رنگ پس‌زمینه ثابت `#FFFDF7` در هدر کارت یادداشت‌های شخصی با `var(--pv-surface-muted)`.
2. **بهبود دسترس‌پذیری معنایی:** افزودن تگ `<h1>` در `pages/public/auth.html` (بدون تغییر ظاهر) و قرار دادن محتوای اصلی `index.html` در تگ `<main>`.
3. **بهبود ناحیه لمس موبایل:** افزایش اندازه `.pv-btn-icon` در عرض حداکثر `400px` در `css/responsive.css` از `32px` به `38px`.
4. **حذف `@import` تکراری فونت:** حذف `@import` تکراری Google Fonts از `css/variables.css` پس از اطمینان از وجود `<link>` فونت در هر ۱۶ صفحه HTML.

### ج) یکپارچه‌سازی Build و تست‌ها
- افزودن `tests/stage2-section5-fixes.test.mjs` (۱۳ تست جدید) به اسکریپت استاندارد `npm test` در `package.json`.
- بازسازی کامل `js/dist/seed-data.js` و `js/dist/peyvand-app.js` با `npm run build` و تأیید نبود هیچ خطای نحوی (`node --check`).

---

## ۲. نتایج واقعی تست‌های اجراشده

| مجموعه تست | تعداد اجراشده | موفق (PASS) | ناموفق (FAIL) | وضعیت |
| :--- | :---: | :---: | :---: | :--- |
| `tests/domain.test.mjs` | ۳۳ | ۳۳ | ۰ | PASS |
| `tests/extended-suite.mjs` | ۱۰ | ۱۰ | ۰ | PASS |
| `tests/enhanced-suite.mjs` | ۲۳ | ۲۳ | ۰ | PASS |
| `tests/bundle-boot.test.mjs` | ۱۶ | ۱۶ | ۰ | PASS |
| `tests/phase1-phase2-compliance.test.mjs` | ۱۰ | ۱۰ | ۰ | PASS |
| `tests/stage2-section5-fixes.test.mjs` | ۱۳ | ۱۳ | ۰ | PASS |
| **جمع تست‌های خودکار `npm test`** | **۱۰۵** | **۱۰۵** | **۰** | **PASS** |
| تست واکنش‌گرایی Chromium آفلاین (`360/390/768/1366px`) | ۲۴ بررسی (۶ صفحه × ۴ عرض) | ۲۴ | ۰ | PASS (۰ سرریز افقی) |
| بررسی فراخوانی سرویس‌ها و ارجاعات منسوخ | کل سورس + باندل | ۰ خطا | ۰ | PASS |
| **`tests/e2e.cdp.mjs` (تست End-to-End روی `localhost`)** | **۰** | **۰** | **۰** | **اجرا‌نشده در این محیط** |

---

## ۳. موارد نیازمند بررسی دستی در Chrome یا Edge (روی سیستم شخصی)
1. اجرای دستور `npm run test:e2e` روی ویندوز با مرورگر Chrome برای تأیید کامل End-to-End روی `http://localhost`.
2. بررسی بصری بارگذاری فونت‌های `Vazirmatn`، `Estedad`، `Inter` و `Amiri` و استایل `Bootstrap 5.3.3 RTL` از CDN با اینترنت فعال.
3. تست دستی Drag & Drop فایل PDF و فایل پیوست، دانلود فایل `CSV` (باز کردن در Excel فارسی) و پنجره چاپ (`Print`) در `admin/reports.html`.
4. تست دستی ناوبری صفحه‌کلید (`Tab` و `:focus-visible`) درون مودال‌ها و باز/بسته شدن کشوی منوی موبایل و Tooltipها.
5. بررسی همگام‌سازی خروج در دو تب باز همزمان (`storage` event) و دکمه Back مرورگر (`bfcache`).

---

## ۴. محدودیت‌های باقی‌مانده (محدوده فاز دوم و وابستگی به فاز سوم)
- **FR-15 و امنیت سمت سرور (`NFR-01` تا `NFR-04`):** ذخیره‌سازی داده‌ها و نشست در فاز دوم با `LocalStorage` و ۱۲ فایل JSON شبیه‌سازی شده است. پیاده‌سازی پایگاه‌داده `PostgreSQL 16`، `FastAPI`، `SQLAlchemy 2`، `Alembic`، هش `bcrypt`، توکن `JWT`، کنترل مجوز سمت سرور و ذخیره امن فایل‌ها متعلق به **فاز سوم** است.
- **NFR-05 (صفحه‌بندی):** صفحه‌بندی کلاینت در `dashboard`، `papers`، `search` و `admin/categories` فعال است؛ `Server-Side Pagination` واقعی مربوط به فاز سوم است.
- **وابستگی CDN:** `Bootstrap 5.3.3 RTL` و فونت‌های Google Fonts از CDN بارگذاری می‌شوند و نیازمند اتصال اینترنت هستند.
- **تغییر زبان (`FA`/`EN`):** پوسته اصلی، صفحه معرفی، ورود و صفحات خطا دوزبانه هستند؛ متن داخلی ۱۱ صفحه پژوهشگر/مدیر فارسی باقی مانده است.
