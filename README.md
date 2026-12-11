# سامانه پیوند (PEYVAND) — فاز دوم (طراحی و پیاده‌سازی سمت کاربر)

> **PEYVAND - Academic Research and Scientific Collaboration Platform**  
> شعار سامانه: **«از مطالعه تا هم‌اندیشی»**

## ۱. معرفی پروژه و اطلاعات دانشگاهی
**پیوند (PEYVAND)** یک سامانه وب پژوهشی برای مدیریت، مطالعه، خلاصه‌نویسی، یادداشت‌برداری شخصی و ارزیابی تعاملی مقالات علمی (با تمرکز تخصصی بر علوم کامپیوتر، مهندسی کامپیوتر و فناوری اطلاعات) است. این مخزن نسخه نهایی و تأییدشده **فاز دوم (Frontend)** منطبق با مستندات فاز اول و راهنمای رسمی استاد است.

| مشخصه | مقدار |
| :--- | :--- |
| **نام دانشجو** | محمدمهدی کریمی شرودانی |
| **شماره دانشجویی** | `402103226` |
| **استاد درس** | دکتر عطیه فیروزه |
| **درس و نیمسال** | برنامه‌نویسی وب (طراحی وب) — نیمسال اول ۱۴۰۵–۱۴۰۶ |
| **نوع پروژه** | انفرادی |
| **معماری مصوب فاز اول** | Modular Monolith + Layered Architecture + REST API |
| **وضعیت فاز پروژه** | فاز دوم (Frontend کامل + اسکیمای قفل‌شده ۱۲ فایل JSON + ۹۲/۹۲ تست خودکار PASS) |

---

## ۲. هدف سامانه
تبدیل فرایند پراکنده مطالعه مقالات علمی به یک چرخه منسجم و قابل پیگیری شامل: ثبت فراداده و فایل PDF با کنترل یکتایی DOI، سازمان‌دهی در فهرست‌های مطالعه، پایش مستقل وضعیت مطالعه (`QUEUED` / `READING` / `COMPLETED`)، خلاصه‌نویسی ساختاری و پیوست فایل، یادداشت‌برداری کاملاً خصوصی (`PRIVATE_ONLY`)، اشتراک‌گذاری کنترل‌شده (`VIEW_AND_COMMENT`)، ثبت نظر و امتیاز کلی یا روی بخش مشخص مقاله (`FR-16`) و گزارش‌گیری تحلیلی چهارگانه (`RP-01` تا `RP-04`).

---

## ۳. فناوری‌های قفل‌شده (منطبق با فاز اول)
- **HTML5** معنایی با پشتیبانی کامل از `dir="rtl"` و `lang="fa"`
- **CSS3** ماژولار (`variables.css`, `reset.css`, `layout.css`, `components.css`, `responsive.css`, `animations.css`, `islamic-theme.css`, `main.css`) — تم **Emerald / Charcoal**، فونت‌های **Vazirmatn** (متن)، **Estedad** (تیتر) و **Inter** (لاتین) و آیکون‌های **Duotone SVG** (صفر ایموجی خام)
- **Bootstrap 5 RTL** (گریدبندی و واکنش‌گرایی دسکتاپ، تبلت و موبایل)
- **Vanilla JavaScript (ES6+)** با معماری لایه‌ای (`core/`, `services/`, `components/`, `pages/`)
- **JSON Mock Data** (دقیقاً ۱۲ فایل قفل‌شده مطابق ۱۱ موجودیت ERD + `ActivityLog`) و پایدارسازی سمت کاربر با **LocalStorage**

---

## ۴. نقش‌های رسمی و امکانات کلیدی
مطابق مستند فاز اول، سامانه دقیقاً دارای **۲ نقش سیستمی** است:
1. **`USER` (پژوهشگر):** با دو نقش زمینه‌ای «صاحب مقاله» و «گیرنده اشتراک» — دسترسی به داشبورد، کتابخانه مقالات، جست‌وجوی پیشرفته دو‌سطحی (۲۳ حوزه و ۵۰۲ زیرموضوع CS/CE/IT)، ثبت/ویرایش مقاله (`BR-02`, `BR-14`)، میز کار مقاله (وضعیت مستقل `BR-07`، خلاصه `BR-13`، پیوست تا ۱۰MB، یادداشت شخصی `BR-04`، اشتراک و لغو `BR-06`/`BR-09`، نظرات کلی و بخشی `FR-16`)، فهرست‌های مطالعه و پروفایل.
2. **`ADMIN` (مدیر سامانه):** دسترسی به داشبورد مدیریتی، مدیریت درختی دسته‌بندی‌های علمی، نظارت بر کاربران و نظرات (با رعایت منع ویرایش محتوای علمی پژوهشگران `BR-12` و منع غیرفعال‌سازی حساب خود `SC-04`) و ۴ گزارش آماری پویا (`RP-01` تا `RP-04`) با نمودار و خروجی CSV.

---

## ۵. ساختار پوشه‌ها و فایل‌ها
```text
PEYVAND/
├── index.html                  # PG-01: صفحه فرود عمومی
├── START_PEYVAND.bat           # اجرای سریع یک‌کلیکی روی ویندوز
├── package.json                # اسکریپت‌های build و test
├── README.md                   # راهنمای کامل پروژه
├── css/                        # variables, reset, layout, components, responsive, animations, islamic-theme, main, pages/
├── data/                       # دقیقاً ۱۲ فایل JSON قفل‌شده منطبق با ERD فاز ۱
│   ├── users.json              ├── categories.json             ├── papers.json
│   ├── reading-lists.json      ├── reading-list-items.json     ├── reading-progress.json
│   ├── summaries.json          ├── attachments.json            ├── notes.json
│   ├── shares.json             ├── comments.json               └── activity-logs.json
├── js/
│   ├── config/constants.js     # ثابت‌ها، نقش‌های USER/ADMIN و مانیفست ۱۲ موجودیت
│   ├── core/                   # storage.js, session.js, permissions.js, theme.js, i18n.js
│   ├── services/               # authService, paperService, studyService, collaborationService, reportService, ...
│   ├── components/             # ui.js, charts.js, icons.js, avatars.js, topicPicker.js, passwordStrength.js
│   ├── pages/                  # ۱۴ کنترلر اختصاصی صفحات
│   └── dist/                   # seed-data.js و peyvand-app.js (باندل همگانی بدون خطای CORS)
├── pages/
│   ├── public/                 # auth.html, 403.html, 404.html
│   ├── researcher/             # dashboard, papers, search, paper-form, paper-detail, reading-lists, collaboration, profile
│   └── admin/                  # dashboard.html, categories.html, moderation.html, reports.html
├── docs/                       # مستندات فنی و ماتریس ردیابی فاز دوم
├── scripts/build-bundle.py     # سازنده باندل همگانی از ماژول‌های ES6 و ۱۲ فایل JSON
└── tests/                      # ۵ مجموعه آزمون خودکار (۹۲ تست PASS) + اسکریپت E2E مرورگر
```

---

## ۶. نحوه اجرا و حساب‌های کاربری نمونه
برای اجرا نیازی به نصب هیچ پکیج یا سرور خارجی نیست:
- **روش ۱ (اجرای فوری بدون سرور — `file://`):** روی `index.html` یا `START_PEYVAND.bat` دوبار کلیک کنید.
- **روش ۲ (سرور محلی — `http://localhost`):**
  ```bash
  python -m http.server 8080
  # سپس باز کردن http://localhost:8080 در مرورگر
  ```

| نقش | نام | ایمیل | رمز عبور |
| :--- | :--- | :--- | :--- |
| پژوهشگر (صاحب مقاله) | سارا محمدی | `sara.mohammadi@peyvand.ir` | `Peyvand@123` |
| پژوهشگر (گیرنده اشتراک) | علی رضایی | `ali.rezaei@peyvand.ir` | `Peyvand@123` |
| مدیر سامانه (`ADMIN`) | مدیر سامانه پیوند | `admin@peyvand.ir` | `Admin@123` |

---

## ۷. نحوه اجرای تست‌ها
پروژه دارای **۹۲ آزمون خودکار تأییدشده (`92/92 PASS`)** در محیط Node.js است:
```bash
npm run build   # بازسازی باندل js/dist/ از ماژول‌های ES6 و ۱۲ فایل JSON
npm test        # اجرای هر ۵ مجموعه تست خودکار (domain, extended, enhanced, bundle-boot, compliance)
```
برای اجرای تست End-to-End مرورگر واقعی (نیازمند Google Chrome روی ویندوز):
```bash
npm run test:e2e
```

---

## ۸. لینک مستندات فنی داخل مخزن
- [ماتریس تطبیق و ردیابی فاز دوم با فاز اول](docs/PHASE2_TRACEABILITY.md)
- [دیکشنری نهایی و قفل‌شده داده‌های JSON](docs/json-data-dictionary.md)
- [معماری فنی سمت کاربر](docs/architecture.md)
- [گزارش آزمون و تضمین کیفیت](docs/testing-report.md)
- [چک‌لیست نهایی تحویل فاز دوم](docs/PHASE2_SUBMISSION_CHECKLIST.md)
