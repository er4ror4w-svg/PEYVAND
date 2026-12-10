/**
 * PEYVAND Centralized Internationalization (i18n) Module
 * Supports Persian (fa, RTL — default) and English (en, LTR) across all 12+2 pages.
 */

const LANG_STORAGE_KEY = 'peyvand_lang';
const listeners = new Set();

const DICT = {
  fa: {
    brand_title: 'پیوند | PEYVAND',
    brand_short: 'پیوند',
    brand_slogan: 'از مطالعه تا هم‌اندیشی',
    brand_official_title: 'سامانه مطالعه، خلاصه‌نویسی و ارزیابی مقالات دانشجویی',
    // Navigation
    nav_researcher_section: 'فضای کاری پژوهشگر',
    nav_admin_section: 'پنل مدیریت سامانه',
    nav_public_section: 'عمومی و آزمایشی',
    nav_dashboard: 'داشبورد پژوهشی',
    nav_papers: 'کتابخانه مقالات',
    nav_paper_form: 'افزودن مقاله جدید',
    nav_reading_lists: 'فهرست‌های مطالعه من',
    nav_collaboration: 'هم‌اندیشی و اشتراک‌ها',
    nav_profile: 'پروفایل و تنظیمات',
    nav_admin_dashboard: 'داشبورد و دسته‌بندی‌ها',
    nav_admin_moderation: 'کاربران و نظارت محتوا',
    nav_admin_reports: 'گزارش‌های آماری (RP)',
    nav_admin_profile: 'پروفایل مدیر',
    nav_landing: 'صفحه معرفی سامانه',
    nav_reset_demo: 'بازنشانی داده‌های آزمایشی',
    nav_logout: 'خروج از حساب کاربری',
    nav_quick_add: '➕ مقاله جدید',
    nav_open_menu: 'باز کردن منو',
    // Topbar & Utilities
    quick_search_placeholder: 'جست‌وجوی سریع مقالات و فهرست‌ها...',
    quick_search_empty: 'موردی یافت نشد.',
    theme_toggle_dark: 'تغییر به حالت تاریک',
    theme_toggle_light: 'تغییر به حالت روشن',
    lang_toggle_label: 'EN',
    lang_toggle_tooltip: 'Switch to English (LTR)',
    notif_title: 'اعلان‌ها',
    notif_mark_all: 'خواندن همه',
    notif_empty: 'اعلان جدیدی وجود ندارد.',
    onboarding_btn_tooltip: 'راهنمای سریع و میانبرها',
    onboarding_title: 'راهنمای سریع سامانه پیوند',
    back_to_top: 'بازگشت به بالا',
    // Roles & Statuses
    role_USER: 'پژوهشگر',
    role_ADMIN: 'مدیر سامانه',
    status_QUEUED: 'در صف مطالعه',
    status_READING: 'در حال مطالعه',
    status_COMPLETED: 'تکمیل‌شده',
    // Common Actions
    btn_save: 'ذخیره',
    btn_cancel: 'انصراف',
    btn_confirm: 'تأیید',
    btn_delete: 'حذف',
    btn_edit: 'ویرایش',
    btn_view: 'مشاهده',
    btn_back: 'بازگشت',
    btn_close: 'بستن',
    btn_clear_filters: 'پاک کردن فیلترها',
    btn_print: 'چاپ گزارش',
    prev_page: 'قبلی',
    next_page: 'بعدی',
    pagination_summary: 'نمایش {start} تا {end} از {total} مورد (صفحه {page} از {pages})',
    footer_left: 'سامانه مطالعه، خلاصه‌نویسی و ارزیابی مقالات دانشجویی — پیوند (PEYVAND)',
    footer_right: 'فاز دوم پیاده‌سازی Frontend | داده‌های نمایشی محلی (JSON + LocalStorage)',
    // Landing Page (PG-01)
    landing_nav_features: 'امکانات کلیدی',
    landing_nav_workflow: 'نحوه کار',
    landing_nav_demo: 'حساب‌های آزمایشی',
    landing_nav_login: 'ورود',
    landing_nav_register: 'ثبت‌نام رایگان',
    landing_hero_pill: 'پلتفرم دانشگاهی مدیریت مطالعه و هم‌اندیشی پژوهشی',
    landing_hero_title: 'مسیر پژوهش خود را از مطالعه فردی تا هم‌اندیشی علمی هوشمندانه مدیریت کنید',
    landing_hero_desc: 'پیوند (PEYVAND) محیطی یکپارچه برای بایگانی مقالات علمی، نگارش خلاصه‌های ساختاریافته، ثبت یادداشت‌های کاملاً خصوصی، مدیریت فهرست‌های مطالعه و تبادل دیدگاه علمی با هم‌کلاسی‌ها و استاد راهنما است.',
    landing_hero_cta_start: 'شروع کار با سامانه',
    landing_hero_cta_demo: 'ورود سریع آزمایشی',
    landing_preview_badge: 'پیش‌نمایش فضای کاری پژوهشگر',
    landing_preview_title: 'کتابخانه پژوهشی منظم و قابل جست‌وجو',
    landing_stat_papers: 'مقاله نمونه',
    landing_stat_lists: 'فهرست مطالعه',
    landing_stat_reports: 'گزارش مدیریتی',
    landing_features_title: 'امکانات کلیدی سامانه پیوند',
    landing_features_sub: 'طراحی‌شده دقیقاً بر اساس نیازهای واقعی دانشجویان، پژوهشگران و اساتید دانشگاهی',
    feat_1_title: 'کتابخانه مقالات با کنترل DOI',
    feat_1_desc: 'ثبت مشخصات کامل کتاب‌شناختی، دسته‌بندی موضوعی، کنترل خودکار DOI تکراری و جست‌وجو و فیلتر چندمعیاره.',
    feat_2_title: 'خلاصه‌نویسی و یادداشت کاملاً خصوصی',
    feat_2_desc: 'نگارش خلاصه ساختاریافته در کنار یادداشت‌های محرمانه که حتی در مقالات اشتراکی فقط برای خود شما نمایش داده می‌شوند.',
    feat_3_title: 'ردیابی مستقل وضعیت مطالعه',
    feat_3_desc: 'هر پژوهشگر وضعیت مطالعه خود (در صف، در حال مطالعه، تکمیل‌شده) را مستقل از سایر کاربران مدیریت می‌کند.',
    feat_4_title: 'هم‌اندیشی و دیدگاه‌های بخش‌محور',
    feat_4_desc: 'اشتراک‌گذاری کنترل‌شده مقالات با امکان لغو فوری دسترسی و ثبت دیدگاه روی بخش‌های مختلف مقاله (چکیده، روش‌شناسی، نتایج).',
    feat_5_title: 'فهرست‌های مطالعه و نشان‌گذاری',
    feat_5_desc: 'دسته‌بندی مقالات پایان‌نامه یا دروس مختلف در فهرست‌های مطالعه با نوار پیشرفت و نشان‌گذاری علاقه‌مندی‌ها.',
    feat_6_title: 'پنل مدیریت و گزارش‌های تحلیلی',
    feat_6_desc: 'مدیریت دسته‌بندی‌ها، نظارت بر کاربران و محتوا و تولید ۴ گزارش آماری پویا (RP-01 تا RP-04) با نمودار.',
    landing_workflow_title: 'چهار گام ساده از مطالعه تا هم‌اندیشی',
    landing_workflow_sub: 'گردش کار پژوهشی شفاف برای بهره‌وری بیشتر در مطالعه مقالات علمی',
    step_1_title: 'ثبت مقاله و پیوست',
    step_1_desc: 'مقاله علمی را با عنوان، نویسنده، سال، DOI و فایل PDF در کتابخانه شخصی خود ثبت کنید.',
    step_2_title: 'مطالعه و خلاصه‌نویسی',
    step_2_desc: 'وضعیت مطالعه را به‌روز کنید، خلاصه علمی بنویسید و یادداشت‌های شخصی خود را ثبت نمایید.',
    step_3_title: 'اشتراک‌گذاری هدفمند',
    step_3_desc: 'مقاله را با هم‌گروهی یا استاد راهنما به اشتراک بگذارید؛ با حفظ کامل مالکیت و حریم یادداشت‌ها.',
    step_4_title: 'هم‌اندیشی و تحلیل',
    step_4_desc: 'دیدگاه‌های علمی و بخش‌محور دریافت کنید و روند پیشرفت پژوهشی خود را در داشبورد ببینید.',
    landing_demo_title: 'ورود سریع با حساب‌های آزمایشی',
    landing_demo_sub: 'برای ارزیابی تمام نقش‌ها و قوانین کسب‌وکار، می‌توانید با یک کلیک وارد شوید:',
    demo_sara_btn: 'ورود پژوهشگر (سارا احمدی)',
    demo_ali_btn: 'ورود پژوهشگر (علی رضایی)',
    demo_advisor_btn: 'ورود استاد راهنما (دکتر حسینی)',
    demo_admin_btn: 'ورود مدیر سامانه (Admin)',
    // Auth Page (PG-02)
    auth_tab_login: 'ورود به سامانه',
    auth_tab_register: 'ثبت‌نام پژوهشگر',
    auth_email_label: 'ایمیل دانشگاهی یا شخصی',
    auth_password_label: 'رمز عبور',
    auth_confirm_password_label: 'تکرار رمز عبور',
    auth_fullname_label: 'نام و نام خانوادگی',
    auth_field_label: 'رشته یا گرایش تحصیلی',
    auth_login_btn: 'ورود به حساب کاربری',
    auth_register_btn: 'ایجاد حساب پژوهشگر',
    auth_demo_hint: 'توجه: ثبت‌نام عمومی فقط با نقش «پژوهشگر» انجام می‌شود. برای آزمایش پنل مدیریت از حساب آزمایشی Admin استفاده کنید.',
    auth_back_home: 'بازگشت به صفحه معرفی',
    // Dashboard (PG-03)
    dash_welcome: 'خوش آمدید، {name}',
    dash_subtitle: 'نمای کلی وضعیت مطالعه، مقالات نشان‌شده و فعالیت‌های اخیر شما',
    dash_kpi_total: 'کل مقالات قابل دسترس',
    dash_kpi_reading: 'در حال مطالعه',
    dash_kpi_completed: 'تکمیل‌شده',
    dash_kpi_favorites: 'مقالات نشان‌شده',
    dash_progress_title: 'نوار پیشرفت کلی مطالعه',
    dash_recent_papers: 'آخرین مقالات شما',
    dash_recent_activity: 'فعالیت‌های اخیر',
    dash_recent_notes: 'آخرین یادداشت‌های خصوصی',
    dash_suggested_papers: 'پیشنهاد مطالعه (در صف)',
    dash_chart_status: 'توزیع وضعیت مطالعه شما',
    // Papers (PG-04)
    papers_title: 'کتابخانه مقالات پژوهشی',
    papers_subtitle: 'جست‌وجو، فیلتر چندمعیاره، مرتب‌سازی و نشان‌گذاری مقالات',
    papers_search_ph: 'جست‌وجو در عنوان، نویسنده، کلیدواژه یا DOI...',
    papers_filter_cat: 'همه دسته‌بندی‌ها',
    papers_filter_status: 'همه وضعیت‌ها',
    papers_filter_scope_all: 'همه مقالات (شخصی و اشتراکی)',
    papers_filter_scope_own: 'فقط مقالات خودم',
    papers_filter_scope_shared: 'فقط اشتراک‌گذاشته‌شده با من',
    papers_filter_scope_fav: 'فقط نشان‌شده‌ها (علاقه‌مندی)',
    papers_sort_newest: 'جدیدترین ثبت',
    papers_sort_year_desc: 'جدیدترین سال انتشار',
    papers_sort_title: 'مرتب‌سازی الفبایی عنوان',
    papers_empty_title: 'مقاله‌ای با این فیلترها یافت نشد',
    papers_empty_desc: 'فیلترها را پاک کنید یا اولین مقاله پژوهشی خود را ثبت نمایید.',
    // Paper Form (PG-05)
    form_title_new: 'ثبت مقاله علمی جدید',
    form_title_edit: 'ویرایش مشخصات مقاله',
    form_subtitle: 'تمام فیلدهای ستاره‌دار الزامی هستند و یکتایی DOI در کتابخانه شما بررسی می‌شود.',
    // Paper Detail (PG-06)
    detail_summary_tab: 'خلاصه ساختاریافته',
    detail_notes_tab: 'یادداشت‌های خصوصی (محرمانه)',
    detail_attachments_tab: 'فایل‌ها و پیوست‌ها',
    detail_comments_tab: 'دیدگاه‌ها و هم‌اندیشی',
    detail_privacy_banner: 'یادداشت‌های این بخش کاملاً خصوصی هستند (BR-04) و حتی در مقالات اشتراکی برای سایر کاربران نمایش داده نمی‌شوند.',
    // Reading Lists (PG-07)
    lists_title: 'فهرست‌های مطالعه من',
    lists_subtitle: 'سازماندهی مقالات در دسته‌های هدفمند همراه با پیگیری مستقل پیشرفت مطالعه',
    // Collaboration (PG-08)
    collab_title: 'هم‌اندیشی و اشتراک‌گذاری مقالات',
    collab_subtitle: 'اشتراک‌گذاری کنترل‌شده، لغو دسترسی فوری و ثبت دیدگاه عمومی یا بخش‌محور (FR-16)',
    // Profile (PG-09)
    profile_title: 'پروفایل و تنظیمات حساب کاربری',
    profile_subtitle: 'مدیریت اطلاعات فردی، تغییر رمز عبور نمایشی و شخصی‌سازی زبان و تم سامانه',
    profile_prefs_title: 'تنظیمات زبان و ظاهر سامانه',
    // Admin (PG-10, 11, 12)
    admin_dash_title: 'داشبورد مدیریت و دسته‌بندی‌ها',
    admin_dash_subtitle: 'پایش شاخص‌های کلان سامانه و مدیریت دسته‌بندی‌های موضوعی',
    admin_mod_title: 'مدیریت کاربران و نظارت بر محتوا',
    admin_mod_subtitle: 'جست‌وجو، فعال/غیرفعال‌سازی حساب‌ها و نظارت بر مقالات و دیدگاه‌ها',
    admin_rep_title: 'گزارش‌های آماری و تحلیلی (RP-01 تا RP-04)',
    admin_rep_subtitle: 'تولید پویا از داده‌های زنده سامانه با قابلیت فیلتر و چاپ',
    // Error Pages
    err_403_title: 'دسترسی غیرمجاز (403)',
    err_403_desc: 'حساب کاربری شما مجوز دسترسی به این صفحه یا عملیات را ندارد.',
    err_404_title: 'صفحه مورد نظر یافت نشد (404)',
    err_404_desc: 'نشانی واردشده در سامانه پیوند وجود ندارد یا جابه‌جا شده است.',
    // Confirmations & Toasts
    confirm_reset_title: 'بازنشانی داده‌های آزمایشی',
    confirm_reset_msg: 'آیا مطمئن هستید؟ تمام تغییرات محلی پاک شده و داده‌های اولیه JSON بازگردانی می‌شوند.',
    confirm_logout_title: 'خروج از حساب کاربری',
    confirm_logout_msg: 'آیا می‌خواهید از حساب کاربری خود خارج شوید؟',
    toast_reset_done: 'داده‌های آزمایشی با موفقیت بازنشانی شدند.',
    toast_fav_added: 'مقاله به فهرست علاقه‌مندی‌ها اضافه شد.',
    toast_fav_removed: 'مقاله از فهرست علاقه‌مندی‌ها حذف شد.',
    toast_lang_changed: 'زبان سامانه به فارسی تغییر یافت.',
    toast_theme_dark: 'حالت تاریک فعال شد.',
    toast_theme_light: 'حالت روشن فعال شد.'
  },
  en: {
    brand_title: 'PEYVAND',
    brand_short: 'PEYVAND',
    brand_slogan: 'From Reading to Collaboration',
    brand_official_title: 'Student Research Paper Reading, Summarization & Evaluation Platform',
    // Navigation
    nav_researcher_section: 'Researcher Workspace',
    nav_admin_section: 'Administration',
    nav_public_section: 'Public & Demo',
    nav_dashboard: 'Research Dashboard',
    nav_papers: 'Paper Library',
    nav_paper_form: 'Add New Paper',
    nav_reading_lists: 'My Reading Lists',
    nav_collaboration: 'Sharing & Discussion',
    nav_profile: 'Profile & Settings',
    nav_admin_dashboard: 'Admin & Categories',
    nav_admin_moderation: 'Users & Moderation',
    nav_admin_reports: 'Analytical Reports (RP)',
    nav_admin_profile: 'Admin Profile',
    nav_landing: 'Platform Overview',
    nav_reset_demo: 'Reset Demo Data',
    nav_logout: 'Sign Out',
    nav_quick_add: '➕ New Paper',
    nav_open_menu: 'Open menu',
    // Topbar & Utilities
    quick_search_placeholder: 'Quick search papers & lists...',
    quick_search_empty: 'No matching results.',
    theme_toggle_dark: 'Switch to Dark Mode',
    theme_toggle_light: 'Switch to Light Mode',
    lang_toggle_label: 'FA',
    lang_toggle_tooltip: 'تغییر زبان به فارسی (RTL)',
    notif_title: 'Notifications',
    notif_mark_all: 'Mark all read',
    notif_empty: 'No notifications yet.',
    onboarding_btn_tooltip: 'Quick Guide & Shortcuts',
    onboarding_title: 'PEYVAND Quick Start Guide',
    back_to_top: 'Back to top',
    // Roles & Statuses
    role_USER: 'Researcher',
    role_ADMIN: 'System Admin',
    status_QUEUED: 'Queued',
    status_READING: 'Reading',
    status_COMPLETED: 'Completed',
    // Common Actions
    btn_save: 'Save',
    btn_cancel: 'Cancel',
    btn_confirm: 'Confirm',
    btn_delete: 'Delete',
    btn_edit: 'Edit',
    btn_view: 'View',
    btn_back: 'Back',
    btn_close: 'Close',
    btn_clear_filters: 'Clear Filters',
    btn_print: 'Print Report',
    prev_page: 'Previous',
    next_page: 'Next',
    pagination_summary: 'Showing {start}–{end} of {total} items (Page {page} of {pages})',
    footer_left: 'PEYVAND — Academic Paper Reading, Summarization & Evaluation Platform',
    footer_right: 'Phase 2 Frontend Implementation | Local Demo Data (JSON + LocalStorage)',
    // Landing Page (PG-01)
    landing_nav_features: 'Features',
    landing_nav_workflow: 'How It Works',
    landing_nav_demo: 'Demo Accounts',
    landing_nav_login: 'Sign In',
    landing_nav_register: 'Free Sign Up',
    landing_hero_pill: 'Academic Research Reading & Collaboration Platform',
    landing_hero_title: 'Organize Your Research Journey — From Solo Reading to Scholarly Collaboration',
    landing_hero_desc: 'PEYVAND provides a unified workspace to archive academic papers, write structured summaries, keep strictly private study notes, manage reading lists, and exchange peer & advisor feedback.',
    landing_hero_cta_start: 'Get Started',
    landing_hero_cta_demo: 'Quick Demo Login',
    landing_preview_badge: 'Researcher Workspace Preview',
    landing_preview_title: 'Structured, Searchable Research Library',
    landing_stat_papers: 'Sample Papers',
    landing_stat_lists: 'Reading Lists',
    landing_stat_reports: 'Admin Reports',
    landing_features_title: 'Core Platform Capabilities',
    landing_features_sub: 'Built specifically around academic reading workflows for students, researchers, and advisors',
    feat_1_title: 'DOI-Checked Paper Library',
    feat_1_desc: 'Store complete bibliographic metadata, categories, automatic duplicate-DOI prevention, and multi-criteria filtering.',
    feat_2_title: 'Structured Summaries & Private Notes',
    feat_2_desc: 'Write rich summaries alongside strictly private notes that remain hidden even when a paper is shared.',
    feat_3_title: 'Independent Reading Status',
    feat_3_desc: 'Every user tracks their own reading status (Queued, Reading, Completed) independently of other collaborators.',
    feat_4_title: 'Controlled Sharing & Section Comments',
    feat_4_desc: 'Share papers with instant access revocation and post targeted comments on specific paper sections (FR-16).',
    feat_5_title: 'Reading Lists & Bookmarks',
    feat_5_desc: 'Group thesis or course papers into reading lists with progress tracking and favorite bookmarks.',
    feat_6_title: 'Admin Console & Analytical Reports',
    feat_6_desc: 'Manage categories, moderate users & content, and generate 4 live analytical reports (RP-01 to RP-04).',
    landing_workflow_title: 'Four Simple Steps from Reading to Collaboration',
    landing_workflow_sub: 'A streamlined academic workflow designed for productive literature review',
    step_1_title: 'Archive Paper & PDF',
    step_1_desc: 'Add bibliographic details, category, DOI, and attachments to your personal research library.',
    step_2_title: 'Read & Summarize',
    step_2_desc: 'Track reading progress, write structured summaries, and capture strictly private notes.',
    step_3_title: 'Share Selectively',
    step_3_desc: 'Share papers with peers or advisors while preserving ownership and note confidentiality.',
    step_4_title: 'Discuss & Analyze',
    step_4_desc: 'Exchange section-based feedback and monitor your research momentum from the dashboard.',
    landing_demo_title: 'Instant Demo Access',
    landing_demo_sub: 'Evaluate all roles and business rules with one-click demo accounts:',
    demo_sara_btn: 'Researcher (Sara Ahmadi)',
    demo_ali_btn: 'Researcher (Ali Rezaei)',
    demo_advisor_btn: 'Advisor (Dr. Hosseini)',
    demo_admin_btn: 'System Admin',
    // Auth Page (PG-02)
    auth_tab_login: 'Sign In',
    auth_tab_register: 'Register Researcher',
    auth_email_label: 'Academic or Personal Email',
    auth_password_label: 'Password',
    auth_confirm_password_label: 'Confirm Password',
    auth_fullname_label: 'Full Name',
    auth_field_label: 'Field of Study',
    auth_login_btn: 'Sign In to Account',
    auth_register_btn: 'Create Researcher Account',
    auth_demo_hint: 'Note: Public sign-up always assigns the Researcher role. Use the predefined Admin demo account for administration.',
    auth_back_home: 'Back to Home',
    // Dashboard (PG-03)
    dash_welcome: 'Welcome back, {name}',
    dash_subtitle: 'Overview of your reading progress, bookmarked papers, and recent activity',
    dash_kpi_total: 'Accessible Papers',
    dash_kpi_reading: 'Currently Reading',
    dash_kpi_completed: 'Completed',
    dash_kpi_favorites: 'Bookmarked Papers',
    dash_progress_title: 'Overall Reading Progress',
    dash_recent_papers: 'Your Recent Papers',
    dash_recent_activity: 'Recent Activity',
    dash_recent_notes: 'Latest Private Notes',
    dash_suggested_papers: 'Suggested Next Reads (Queued)',
    dash_chart_status: 'Your Reading Status Breakdown',
    // Papers (PG-04)
    papers_title: 'Research Paper Library',
    papers_subtitle: 'Search, filter, sort, and bookmark your accessible academic papers',
    papers_search_ph: 'Search title, author, keyword, or DOI...',
    papers_filter_cat: 'All Categories',
    papers_filter_status: 'All Statuses',
    papers_filter_scope_all: 'All Papers (Own & Shared)',
    papers_filter_scope_own: 'My Own Papers Only',
    papers_filter_scope_shared: 'Shared With Me Only',
    papers_filter_scope_fav: 'Bookmarked Favorites Only',
    papers_sort_newest: 'Newest Added',
    papers_sort_year_desc: 'Publication Year (Newest)',
    papers_sort_title: 'Title (A–Z)',
    papers_empty_title: 'No matching papers found',
    papers_empty_desc: 'Try clearing your filters or add a new research paper.',
    // Paper Form (PG-05)
    form_title_new: 'Add New Research Paper',
    form_title_edit: 'Edit Paper Metadata',
    form_subtitle: 'Required fields are marked with *. Duplicate DOIs are checked within your library.',
    // Paper Detail (PG-06)
    detail_summary_tab: 'Structured Summary',
    detail_notes_tab: 'Private Notes (Confidential)',
    detail_attachments_tab: 'Files & Attachments',
    detail_comments_tab: 'Comments & Discussion',
    detail_privacy_banner: 'Notes here are strictly private (BR-04) and are never visible to other users, even on shared papers.',
    // Reading Lists (PG-07)
    lists_title: 'My Reading Lists',
    lists_subtitle: 'Organize papers into focused study collections with independent progress tracking',
    // Collaboration (PG-08)
    collab_title: 'Sharing & Scholarly Collaboration',
    collab_subtitle: 'Controlled paper sharing, instant access revocation, and general or section comments (FR-16)',
    // Profile (PG-09)
    profile_title: 'Profile & Account Settings',
    profile_subtitle: 'Update profile details, simulated password, language, and visual theme preferences',
    profile_prefs_title: 'Language & Appearance Preferences',
    // Admin (PG-10, 11, 12)
    admin_dash_title: 'Admin Dashboard & Categories',
    admin_dash_subtitle: 'Monitor platform-wide KPIs and manage academic categories',
    admin_mod_title: 'User Management & Content Moderation',
    admin_mod_subtitle: 'Search users, toggle account status, and moderate papers and comments',
    admin_rep_title: 'Analytical & Statistical Reports (RP-01 to RP-04)',
    admin_rep_subtitle: 'Live metrics computed from platform datasets with filtering and print support',
    // Error Pages
    err_403_title: 'Access Denied (403)',
    err_403_desc: 'Your account does not have permission to access this page or action.',
    err_404_title: 'Page Not Found (404)',
    err_404_desc: 'The requested page does not exist or has been moved.',
    // Confirmations & Toasts
    confirm_reset_title: 'Reset Demo Data',
    confirm_reset_msg: 'Are you sure? All local changes will be cleared and initial JSON seed data will be restored.',
    confirm_logout_title: 'Sign Out',
    confirm_logout_msg: 'Are you sure you want to sign out of your account?',
    toast_reset_done: 'Demo data restored successfully.',
    toast_fav_added: 'Paper added to bookmarks.',
    toast_fav_removed: 'Paper removed from bookmarks.',
    toast_lang_changed: 'Language switched to English (LTR).',
    toast_theme_dark: 'Dark mode enabled.',
    toast_theme_light: 'Light mode enabled.'
  }
};


const PHRASE_MAP_FA_TO_EN = {
  'داشبورد پژوهشگر': 'Researcher Dashboard',
  'آخرین مقالات در دسترس شما': 'Your Recent Accessible Papers',
  'توزیع وضعیت مطالعه شخصی': 'Personal Reading Status Distribution',
  'مقالات اشتراکی با من': 'Papers Shared With Me',
  'آخرین فعالیت‌های پژوهشی': 'Recent Research Activity',
  'کتابخانه مقالات و کاوش': 'Research Paper Library & Explorer',
  'جست‌وجوی متنی': 'Text Search',
  'دسته‌بندی علمی': 'Academic Category',
  'همه دسته‌بندی‌ها': 'All Categories',
  'وضعیت مطالعه من': 'My Reading Status',
  'همه وضعیت‌ها': 'All Statuses',
  'در صف مطالعه': 'Queued',
  'در حال مطالعه': 'Reading',
  'تمام‌شده': 'Completed',
  'مالکیت و مرتب‌سازی': 'Scope & Sorting',
  'همه مجاز': 'All Accessible',
  'مقالات من': 'My Papers',
  'اشتراکی با من': 'Shared With Me',
  'جدیدترین': 'Newest',
  'سال (نزولی)': 'Year (Newest)',
  'سال (صعودی)': 'Year (Oldest)',
  'عنوان (الفبا)': 'Title (A–Z)',
  'پاک کردن فیلترها': 'Clear Filters',
  'ثبت مقاله علمی جدید': 'Add New Research Paper',
  'انتخاب دسته‌بندی فعال...': 'Select an active category...',
  'شناسه DOI (اختیاری — یکتا در کتابخانه شما)': 'DOI (Optional — unique in your library)',
  'لینک آنلاین مقاله (URL)': 'Online Paper Link (URL)',
  'فایل PDF مقاله (حداکثر ۱۵ مگابایت — BR-14)': 'Paper PDF File (Max 15 MB — BR-14)',
  'ثبت مقاله در کتابخانه': 'Save Paper to Library',
  '📝 خلاصه رسمی مقاله (قابل مشاهده برای گیرندگان اشتراک)': '📝 Official Paper Summary (Visible to Shared Recipients)',
  '📎 فایل‌های ضمیمه جانبی (اسلاید، نمودار، فایل مکمل)': '📎 Supporting Attachments (Slides, Diagrams, Files)',
  '🔒 یادداشت‌های شخصی من': '🔒 My Strictly Private Notes',
  'متن یادداشت جدید': 'New Private Note',
  'ثبت یادداشت': 'Save Note',
  'فهرست‌های مطالعه من': 'My Reading Lists',
  '＋ ایجاد فهرست مطالعه جدید': '+ Create New Reading List',
  'مرکز هم‌اندیشی، اشتراک‌گذاری و نظرات': 'Collaboration, Sharing & Comments Center',
  '🤝 فضای اشتراک و نظردهی مقاله': '🤝 Paper Sharing & Discussion Space',
  '📥 مقالات اشتراکی با من': '📥 Papers Shared With Me',
  'انتخاب مقاله برای مدیریت اشتراک و هم‌اندیشی': 'Select a paper to manage sharing & comments',
  '🔗 مدیریت اشتراک‌گذاری (FR-11)': '🔗 Manage Sharing (FR-11)',
  '💬 رشته نظرات و بازخورد علمی (FR-12 و FR-16)': '💬 Scientific Comments & Feedback (FR-12 & FR-16)',
  'همه نظرات': 'All Comments',
  'فقط نظرات کلی': 'General Comments Only',
  'فقط نظرات بخشی (FR-16)': 'Section Comments Only (FR-16)',
  'قدیمی‌ترین': 'Oldest',
  'نوع نظر': 'Comment Type',
  'نظر کلی روی کل مقاله (FR-12)': 'General Paper Comment (FR-12)',
  'نظر روی بخش مشخص مقاله — قابلیت امتیازی (FR-16)': 'Section-Specific Comment — Bonus (FR-16)',
  'امتیاز علمی (اختیاری ۱ تا ۵)': 'Scientific Rating (Optional 1–5)',
  'بدون امتیاز': 'No Rating',
  '★★★★★ (۵ — عالی)': '★★★★★ (5 — Excellent)',
  '★★★★☆ (۴ — خوب)': '★★★★☆ (4 — Good)',
  '★★★☆☆ (۳ — متوسط)': '★★★☆☆ (3 — Average)',
  '★★☆☆☆ (۲ — نیاز به بهبود)': '★★☆☆☆ (2 — Needs Work)',
  '★☆☆☆☆ (۱ — ضعیف)': '★☆☆☆☆ (1 — Poor)',
  'بخش هدف مقاله (target_section — FR-16)': 'Target Paper Section (FR-16)',
  'ثبت نظر': 'Post Comment',
  'مقالاتی که سایر پژوهشگران با شما به اشتراک گذاشته‌اند': 'Papers Shared With You by Other Researchers',
  'داشبورد مدیریت و دسته‌بندی‌های علمی': 'Admin Dashboard & Academic Categories',
  '＋ ایجاد دسته‌بندی جدید': '+ Create New Category',
  'جدول مدیریت دسته‌بندی‌های علمی': 'Academic Categories Management Table',
  'فقط فعال': 'Active Only',
  'فقط غیرفعال': 'Inactive Only',
  'مدیریت کاربران و نظارت بر محتوا': 'User Management & Content Moderation',
  '👥 مدیریت کاربران': '👥 User Management',
  '📚 نظارت بر مقالات': '📚 Paper Moderation',
  '💬 نظارت بر نظرات': '💬 Comment Moderation',
  'فهرست کاربران سامانه': 'System Users Directory',
  'همه نقش‌ها': 'All Roles',
  'پژوهشگر': 'Researcher',
  'مدیر سامانه': 'System Admin',
  'فعال': 'Active',
  'غیرفعال': 'Inactive',
  'فهرست مقالات ثبت‌شده جهت نظارت': 'Registered Papers for Moderation',
  'فهرست نظرات ثبت‌شده جهت نظارت': 'Posted Comments for Moderation',
  'گزارش‌های آماری و تحلیلی مدیر سامانه (FR-14)': 'Admin Statistical & Analytical Reports (FR-14)',
  'RP-01: توزیع مقالات و نرخ تکمیل': 'RP-01: Paper Distribution & Completion Rate',
  'RP-02: فعالیت پژوهشی کاربران': 'RP-02: User Research Activity',
  'RP-03: شبکه هم‌اندیشی و نظرات': 'RP-03: Collaboration & Comments Network',
  'RP-04: فضای فایل‌ها و کیفیت DOI': 'RP-04: Storage & DOI Metadata Quality',
  'از تاریخ ثبت': 'From Date',
  'تا تاریخ ثبت': 'To Date',
  'وضعیت دسته‌بندی': 'Category Status',
  'مرتب‌سازی': 'Sort By',
  'بیشترین تعداد مقاله': 'Most Papers',
  'بیشترین نرخ تکمیل مطالعه': 'Highest Completion Rate',
  'جدول تحلیلی RP-01': 'RP-01 Analytical Table',
  'نمودار تعداد مقالات هر دسته': 'Papers per Category Chart',
  'جست‌وجوی پژوهشگر': 'Search Researcher',
  'از تاریخ فعالیت': 'Activity From',
  'وضعیت حساب': 'Account Status',
  'همه حساب‌ها': 'All Accounts',
  'بیشترین مقاله تمام‌شده': 'Most Completed Papers',
  'بیشترین خلاصه نگارش‌شده': 'Most Written Summaries',
  'بیشترین مقاله ثبت‌شده': 'Most Registered Papers',
  'جدول فعالیت پژوهشگران (RP-02)': 'Researcher Activity Table (RP-02)',
  'مقایسه شاخص خلاصه‌نویسی': 'Summarization Comparison',
  'حداقل تعامل (اشتراک + نظر)': 'Min Interactions (Shares + Comments)',
  'تفکیک نوع نظرات': 'Comment Type Filter',
  'همه نظرات (کلی + بخشی)': 'All Comments (General + Section)',
  'از تاریخ تعامل': 'Interaction From',
  'مقالات پراشتراک و پربازخورد (RP-03)': 'Most Shared & Discussed Papers (RP-03)',
  'نمودار تعامل هم‌اندیشی': 'Collaboration Engagement Chart',
  'نوع فایل': 'File Type',
  'همه فایل‌ها (PDF مقاله + ضمایم)': 'All Files (Paper PDFs + Attachments)',
  'فقط PDF اصلی مقالات': 'Main Paper PDFs Only',
  'فقط فایل‌های ضمیمه خلاصه': 'Summary Attachments Only',
  'وضعیت شناسه DOI': 'DOI Coverage Status',
  'همه مقالات': 'All Papers',
  'دارای DOI معتبر': 'Has Valid DOI',
  'فاقد DOI': 'Missing DOI',
  'مصرف فضا و کیفیت فراداده به تفکیک دسته (RP-04)': 'Storage & Metadata Quality by Category (RP-04)',
  'پوشش شناسه DOI مقالات': 'Paper DOI Coverage',
  'چاپ گزارش': 'Print Report'
};

export const I18n = {
  getLang() {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'en' || saved === 'fa') return saved;
    } catch {
      // ignore
    }
    return 'fa';
  },

  isEn() {
    return this.getLang() === 'en';
  },

  t(key, params = {}) {
    const lang = this.getLang();
    let str = (DICT[lang] && DICT[lang][key]) || DICT.fa[key] || key;
    Object.entries(params).forEach(([k, v]) => {
      str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
    });
    return str;
  },

  /** Helper for bilingual inline text: I18n.pick('فارسی', 'English') */
  pick(faText, enText) {
    return this.isEn() ? enText : faText;
  },

  apply(lang) {
    const valid = lang === 'en' ? 'en' : 'fa';
    const dir = valid === 'en' ? 'ltr' : 'rtl';
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('lang', valid);
      document.documentElement.setAttribute('dir', dir);
      // Swap Bootstrap RTL/LTR if present
      const bsLink = document.querySelector('link[href*="bootstrap"]');
      if (bsLink) {
        const href = bsLink.getAttribute('href') || '';
        if (valid === 'en' && href.includes('bootstrap.rtl.min.css')) {
          bsLink.setAttribute('href', href.replace('bootstrap.rtl.min.css', 'bootstrap.min.css'));
        } else if (valid === 'fa' && href.includes('bootstrap.min.css') && !href.includes('bootstrap.rtl.min.css')) {
          bsLink.setAttribute('href', href.replace('bootstrap.min.css', 'bootstrap.rtl.min.css'));
        }
      }
      this.translateDOM(document);
    }
    try {
      localStorage.setItem(LANG_STORAGE_KEY, valid);
    } catch {
      // ignore
    }
    listeners.forEach((cb) => {
      try { cb(valid, dir); } catch { /* noop */ }
    });
    return valid;
  },

  init() {
    return this.apply(this.getLang());
  },

  toggle() {
    const next = this.getLang() === 'fa' ? 'en' : 'fa';
    return this.apply(next);
  },

  translateDOM(root = document) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = this.t(key);
    });
    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', this.t(key));
    });
    root.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', this.t(key));
    });
    root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria');
      if (key) el.setAttribute('aria-label', this.t(key));
    });
    // Auto-translate static headings, labels, tabs, buttons, and options across internal pages
    const isEn = this.isEn();
    root.querySelectorAll('h1,h2,h3,label,button,th,option,a,span').forEach((el) => {
      if (el.hasAttribute('data-i18n') || el.children.length > 0) return;
      const orig = el.getAttribute('data-orig-fa') || el.textContent.trim();
      if (PHRASE_MAP_FA_TO_EN[orig]) {
        if (!el.hasAttribute('data-orig-fa')) el.setAttribute('data-orig-fa', orig);
        el.textContent = isEn ? PHRASE_MAP_FA_TO_EN[orig] : orig;
      }
    });
  },

  onChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }
};
