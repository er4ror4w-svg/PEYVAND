# فرهنگ داده نهایی JSON سامانه پیوند (JSON Data Dictionary)

**نسخه طرحواره (Schema Version):** `1.0.0` (تثبیت‌شده در فاز دوم جهت حفظ در فازهای بعدی مطابق الزام استاد)  
**انطباق:** ۱۰۰٪ منطبق بر ۱۱ موجودیت ERD رسمی فاز اول + موجودیت تکمیلی `ActivityLog`.

---

## ۱. `data/users.json` (`User`)
- **کاربرد:** نگهداری اطلاعات پژوهشگران و مدیران سامانه.
- **کلید اصلی:** `id` (Number)
- **فیلدها:**
  - `id` (Number, اجباری, PK)
  - `full_name` (String, اجباری, حداقل ۳ کاراکتر)
  - `email` (String, اجباری, یکتا `UQ`)
  - `password_hash` (String, اجباری — در فاز دوم هش شبیه‌سازی‌شده `sha256$...`، در فاز سوم `bcrypt`)
  - `role` (Enum: `"USER" | "ADMIN"`, اجباری)
  - `is_active` (Boolean, اجباری)
  - `created_at` (ISO 8601 String, اجباری)

## ۲. `data/categories.json` (`Category`)
- **کاربرد:** دسته‌بندی‌های علمی موضوعی مقالات (مدیریت توسط ادمین).
- **کلید اصلی:** `id` | **کلید خارجی:** `created_by -> User.id`
- **فیلدها:** `id`, `name` (UQ), `slug` (UQ), `description` (اختیاری), `is_active` (Boolean), `created_by`, `created_at`.

## ۳. `data/papers.json` (`Paper`)
- **کاربرد:** مقالات علمی ثبت‌شده در کتابخانه شخصی پژوهشگران (`BR-01`, `BR-02`, `BR-14`).
- **کلید اصلی:** `id` | **کلیدهای خارجی:** `owner_id -> User.id`, `category_id -> Category.id`
- **فیلدها:** `id`, `owner_id`, `category_id`, `title`, `authors`, `publication_year` (Int 1900..2027), `doi` (String|null — `UNIQUE(owner_id, doi)`), `paper_url` (String|null), `file_path` (String|null), `file_name` (String|null), `file_size_kb` (Int), `created_at`.
- **قانون اعتبارسنجی:** حداقل یکی از `paper_url` یا `file_name` باید مقدار معتبر داشته باشد (`BR-14`).

## ۴. `data/reading-lists.json` (`ReadingList`)
- **کاربرد:** فهرست‌های مطالعه شخصی هر پژوهشگر (`1:N` با کاربر).
- **کلید اصلی:** `id` | **کلید خارجی:** `user_id -> User.id`
- **فیلدها:** `id`, `user_id`, `title`, `description`, `is_default` (Boolean), `created_at`.

## ۵. `data/reading-list-items.json` (`ReadingListItem`)
- **کاربرد:** جدول واسط چندبه‌چند (`M:N`) میان فهرست‌های مطالعه و مقالات.
- **کلید اصلی:** `id` | **کلیدهای خارجی:** `reading_list_id -> ReadingList.id`, `paper_id -> Paper.id`
- **قید یکتایی:** `UNIQUE(reading_list_id, paper_id)`
- **فیلدها:** `id`, `reading_list_id`, `paper_id`, `added_at`, `display_order` (Int).

## ۶. `data/reading-progress.json` (`UserPaperStatus`)
- **کاربرد:** ذخیره وضعیت مطالعه مستقل هر کاربر روی هر مقاله (`BR-07`, `BR-08`).
- **کلید اصلی:** `id` | **کلیدهای خارجی:** `user_id -> User.id`, `paper_id -> Paper.id`
- **قید یکتایی:** `UNIQUE(user_id, paper_id)`
- **فیلدها:** `id`, `user_id`, `paper_id`, `status` (`"QUEUED" | "READING" | "COMPLETED"`), `started_at` (ISO|null), `completed_at` (ISO|null), `updated_at`.

## ۷. `data/summaries.json` (`Summary`)
- **کاربرد:** خلاصه رسمی هر مقاله متعلق به صاحب مقاله (`0..1` طبق `BR-13`).
- **کلید اصلی:** `id` | **کلیدهای خارجی:** `paper_id -> Paper.id` (UQ), `author_id -> User.id`
- **فیلدها:** `id`, `paper_id`, `author_id`, `summary_text`, `key_findings`, `created_at`, `updated_at`.

## ۸. `data/attachments.json` (`Attachment`)
- **کاربرد:** فایل‌های جانبی ضمیمه‌شده به خلاصه یا مقاله (`BR-14`).
- **کلید اصلی:** `id` | **کلیدهای خارجی:** `paper_id -> Paper.id`, `summary_id -> Summary.id` (nullable)
- **فیلدها:** `id`, `paper_id`, `summary_id`, `file_name`, `stored_path`, `mime_type`, `file_size_kb`, `uploaded_at`.

## ۹. `data/notes.json` (`Note`)
- **کاربرد:** یادداشت‌های شخصی کاملاً خصوصی حین مطالعه (`BR-04`).
- **کلید اصلی:** `id` | **کلیدهای خارجی:** `paper_id -> Paper.id`, `user_id -> User.id`
- **فیلدها:** `id`, `paper_id`, `user_id`, `note_body`, `page_ref` (String|null), `visibility` (ثابت `"PRIVATE_ONLY"`), `created_at`, `updated_at`.

## ۱۰. `data/shares.json` (`PaperShare`)
- **کاربرد:** اشتراک‌گذاری کنترل‌شده مقاله با سایر کاربران (`BR-05`, `BR-06`, `BR-09`).
- **کلید اصلی:** `id` | **کلیدهای خارجی:** `paper_id -> Paper.id`, `owner_id -> User.id`, `recipient_id -> User.id`
- **قیود:** `CHECK(owner_id != recipient_id)` و `UNIQUE(paper_id, recipient_id)`
- **فیلدها:** `id`, `paper_id`, `owner_id`, `recipient_id`, `permission` (`"VIEW_AND_COMMENT"`), `is_revoked` (Boolean), `shared_at`, `revoked_at` (ISO|null).

## ۱۱. `data/comments.json` (`Comment`)
- **کاربرد:** نظرات علمی روی کل مقاله (`FR-12`) و نظرات روی بخش مشخص مقاله (`FR-16` امتیازی).
- **کلید اصلی:** `id` | **کلیدهای خارجی:** `paper_id -> Paper.id`, `user_id -> User.id`
- **فیلدها:** `id`, `paper_id`, `user_id`, `comment_text`, `rating` (Int 1..5 | null), `target_section` (String|null — مقدار `null` یعنی نظر کلی، مقدار متنی یعنی نظر بخشی), `created_at`, `updated_at` (ISO|null).

## ۱۲. `data/activity-logs.json` (`ActivityLog` — تکمیلی)
- **کاربرد:** ثبت رخدادهای کلیدی جهت نمایش تایم‌لاین فعالیت در داشبورد.
- **فیلدها:** `id`, `user_id`, `action`, `entity_type`, `entity_id`, `description`, `created_at`.

### نمونه رکورد JSON (`Comment` بخشی — FR-16)
```json
{
  "id": 2,
  "paper_id": 101,
  "user_id": 3,
  "comment_text": "در بخش روش‌شناسی، خوب است نقش Masking در رمزگشا نیز توضیح داده شود.",
  "rating": 4,
  "target_section": "روش‌شناسی (Methodology)",
  "created_at": "2026-11-21T10:15:00Z",
  "updated_at": null
}
```

---

## به‌روزرسانی آمار داده‌های نسخه نهایی ارتقایافته (Enhanced Final)

ساختار و کلیدهای هر ۱۲ فایل JSON دقیقاً مطابق ERD فاز اول حفظ شده و حجم داده‌های واقعی و منسجم (با یکپارچگی ۱۰۰٪ کلیدهای خارجی تأییدشده در `tests/enhanced-suite.mjs`) به شرح زیر غنی‌سازی شده است:

- `users.json`: ۱۲ کاربر (۵ حساب پایه + ۷ پژوهشگر و استاد راهنمای جدید)
- `categories.json`: ۵۰۲ موضوع علمی در ساختار درختی تخصصی علوم کامپیوتر، مهندسی کامپیوتر و فناوری اطلاعات (۲۳ حوزه اصلی + ۴۷۹ زیرموضوع، شامل موضوعات فعال و بایگانی‌شده)
- `papers.json`: ۲۴ مقاله علمی (مقالات ۱۲۰، ۱۲۲ و ۱۲۴ عمداً بدون خلاصه/دیدگاه جهت تست حالت‌های خالی)
- `summaries.json`: ۱۷ خلاصه رسمی | `attachments.json`: ۱۲ پیوست | `notes.json`: ۱۴ یادداشت خصوصی
- `reading-lists.json`: ۱۲ فهرست مطالعه | `reading-list-items.json`: ۳۲ عضو فهرست | `reading-progress.json`: ۳۹ رکورد پیشرفت
- `shares.json`: ۱۸ اشتراک (۱۵ فعال + ۳ لغوشده) | `comments.json`: ۱۸ دیدگاه عمومی و بخشی | `activity-logs.json`: ۱۸ لاگ فعالیت
