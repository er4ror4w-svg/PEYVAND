# راهنمای گام‌به‌گام انتشار پروژه PEYVAND در GitHub

این راهنما برای انتشار تمیز، امن و بدون تخریب تاریخچه Git پروژه **PEYVAND (فاز دوم)** روی **GitHub** (در ویندوز با PowerShell یا Git Bash یا ترمینال VS Code) تنظیم شده است.

> **نکته مهم:** هیچ `Commit` یا `Push` به‌صورت خودکار انجام نشده است تا کنترل کامل مخزن در اختیار شما باشد. تاریخچه قبلی Git (تا کامیت `efca49e`) در پوشه `.git` حفظ شده است.

---

## گام ۱: استخراج فایل نهایی و رفتن به پوشه پروژه
ابتدا فایل `PEYVAND_Phase2_Final.zip` را استخراج کنید و ترمینال (PowerShell / VS Code Terminal) را در پوشه اصلی `PEYVAND` باز کنید:

```powershell
# مسیر اجرا: پوشه استخراج‌شده پروژه
cd .\PEYVAND
```

## گام ۲: بررسی سلامت Build، تست‌ها و وضعیت Git قبل از Commit
*(محل اجرا: ریشه پوشه `PEYVAND`)*

```powershell
# ۱. بازسازی باندل و اطمینان از سلامت خروجی‌ها
npm run build

# ۲. اجرای تمام تست‌های خودکار (باید ۱۰۵ از ۱۰۵ تست موفق باشد)
npm test

# ۳. مشاهده فایل‌های تغییریافته و بررسی نبود فایل موقت یا محرمانه
git status
```

## گام ۳: ثبت تغییرات نهایی در یک Commit منظم
*(محل اجرا: ریشه پوشه `PEYVAND`)*

```powershell
# افزودن تمام فایل‌های اصلاح‌شده و مستندات جدید (فایل‌های موقت توسط .gitignore نادیده گرفته می‌شوند)
git add .

# بررسی نهایی لیست فایل‌های آماده ثبت
git status

# ثبت Commit نهایی فاز دوم
git commit -m "fix(phase2): apply final UI/UX, Open Redirect, MIME, 403/404 fixes and QA docs (105/105 tests)"
```

## گام ۴: ساخت مخزن جدید در GitHub
1. وارد حساب GitHub خود شوید و روی **New Repository** کلیک کنید.
2. نام پیشنهادی مخزن: `PEYVAND-Web-Project` (یا نام دلخواه مطابق دستورالعمل درس).
3. گزینه‌های **Add a README file**، **.gitignore** و **License** را **تیک نزنید** (زیرا این فایل‌ها هم‌اکنون در پروژه موجودند و تیک زدن آن‌ها باعث تداخل تاریخچه می‌شود).
4. روی **Create repository** کلیک کنید و آدرس HTTPS مخزن (مانند `https://github.com/<USERNAME>/PEYVAND-Web-Project.git`) را کپی کنید.

## گام ۵: اتصال مخزن محلی به GitHub و انتشار (Push)
*(محل اجرا: ریشه پوشه `PEYVAND`)*

```powershell
# اگر قبلاً remote به نام origin دارید ابتدا بررسی کنید:
git remote -v

# اگر origin وجود ندارد، اضافه کنید (آدرس واقعی مخزن خود را جایگزین کنید):
git remote add origin https://github.com/<USERNAME>/PEYVAND-Web-Project.git

# (در صورتی که قبلاً origin دیگری ثبت بوده، از دستور زیر به‌جای add استفاده کنید:)
# git remote set-url origin https://github.com/<USERNAME>/PEYVAND-Web-Project.git

# اطمینان از نام شاخه اصلی main
git branch -M main

# ارسال کامل تاریخچه و نسخه نهایی به GitHub
git push -u origin main
```

## گام ۶: تکمیل لینک واقعی GitHub در `README.md` (اختیاری پس از انتشار)
پس از انتشار موفق در GitHub:
1. آدرس واقعی مخزن را در فایل `README.md` جایگزین عبارت `[لینک مخزن GitHub شما پس از انتشار در اینجا قرار می‌گیرد]` کنید.
2. سپس تغییرات را با دو دستور زیر به‌روزرسانی کنید:

```powershell
git add README.md
git commit -m "docs: add live GitHub repository URL to README"
git push
```

## گام ۷ (پیشنهادی): فعال‌سازی GitHub Pages برای نمایش آنلاین زنده
1. در صفحه مخزن GitHub به مسیر **Settings → Pages** بروید.
2. در بخش **Build and deployment**، گزینه **Source** را روی `Deploy from a branch` و شاخه را روی `main` و پوشه `/ (root)` بگذارید و **Save** بزنید.
3. پس از ۱ تا ۲ دقیقه، نسخه زنده سامانه روی آدرس `https://<USERNAME>.github.io/PEYVAND-Web-Project/` در دسترس استاد قرار می‌گیرد.
