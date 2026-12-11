/**
 * PEYVAND Notification Center Service
 * Supports unread badge counts, mark as read, mark all read, and persistent user alerts.
 */

const NOTIF_STORAGE_KEY = 'peyvand_notifications_v1';

function getSeedNotifications() {
  return [
    {
      id: 1,
      user_id: 1,
      type: 'info',
      icon: 'share-network',
      title_fa: 'اشتراک‌گذاری مقاله جدید',
      title_en: 'New Shared Paper',
      body_fa: 'علی رضایی یک دیدگاه جدید روی مقاله مشترک «معماری‌های ریزسرویس» ثبت کرد.',
      body_en: 'Ali Rezaei posted a new comment on the shared paper "Microservice Architectures".',
      link: 'pages/researcher/collaboration.html',
      read: false,
      created_at: '2026-10-12T09:15:00Z'
    },
    {
      id: 2,
      user_id: 1,
      type: 'success',
      icon: 'check-circle',
      title_fa: 'تکمیل خلاصه مقاله',
      title_en: 'Paper Summary Saved',
      body_fa: 'خلاصه ساختاریافته مقاله «یادگیری عمیق برای تحلیل متون فارسی» با موفقیت ذخیره شد.',
      body_en: 'Structured summary for "Deep Learning for Persian Text Analysis" was saved.',
      link: 'pages/researcher/paper-detail.html?id=101',
      read: false,
      created_at: '2026-10-11T16:40:00Z'
    },
    {
      id: 3,
      user_id: 2,
      type: 'info',
      icon: 'file-pdf',
      title_fa: 'مقاله جدید با شما به اشتراک گذاشته شد',
      title_en: 'A Paper Was Shared With You',
      body_fa: 'سارا احمدی مقاله «یادگیری عمیق برای تحلیل متون فارسی» را با شما به اشتراک گذاشت.',
      body_en: 'Sara Ahmadi shared "Deep Learning for Persian Text Analysis" with you.',
      link: 'pages/researcher/collaboration.html',
      read: false,
      created_at: '2026-10-10T11:20:00Z'
    },
    {
      id: 4,
      user_id: 3,
      type: 'warning',
      icon: 'chat-circle-dots',
      title_fa: 'درخواست بازخورد استاد راهنما',
      title_en: 'Advisor Feedback Requested',
      body_fa: 'دانشجو سارا احمدی مقاله خود را برای هم‌اندیشی علمی به اشتراک گذاشته است.',
      body_en: 'Researcher Sara Ahmadi shared a paper for academic feedback.',
      link: 'pages/researcher/collaboration.html',
      read: false,
      created_at: '2026-10-09T14:00:00Z'
    },
    {
      id: 5,
      user_id: 5,
      type: 'info',
      icon: 'chart-line-up',
      title_fa: 'گزارش‌های تحلیلی به‌روزرسانی شد',
      title_en: 'Analytical Reports Updated',
      body_fa: 'شاخص‌های گزارش‌های مدیریتی RP-01 تا RP-04 بر اساس آخرین فعالیت‌ها آماده مشاهده است.',
      body_en: 'Management reports RP-01 to RP-04 are up to date with recent activity.',
      link: 'pages/admin/reports.html',
      read: false,
      created_at: '2026-10-12T08:00:00Z'
    }
  ];
}

function readAll() {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  const seed = getSeedNotifications();
  writeAll(seed);
  return seed;
}

function writeAll(items) {
  try {
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export const NotificationService = {
  getForUser(userId) {
    return readAll()
      .filter((n) => n.user_id === Number(userId))
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  getUnreadCount(userId) {
    return this.getForUser(userId).filter((n) => !n.read).length;
  },

  add({ userId, type = 'info', icon = 'bell', title_fa, title_en, body_fa, body_en, link = '' }) {
    const all = readAll();
    const nextId = all.reduce((m, x) => Math.max(m, x.id || 0), 0) + 1;
    const item = {
      id: nextId,
      user_id: Number(userId),
      type,
      icon,
      title_fa,
      title_en: title_en || title_fa,
      body_fa,
      body_en: body_en || body_fa,
      link,
      read: false,
      created_at: new Date().toISOString()
    };
    all.unshift(item);
    writeAll(all.slice(0, 100));
    return item;
  },

  markRead(notifId) {
    const all = readAll();
    const target = all.find((n) => n.id === Number(notifId));
    if (target) {
      target.read = true;
      writeAll(all);
    }
  },

  markAllRead(userId) {
    const all = readAll();
    all.forEach((n) => {
      if (n.user_id === Number(userId)) n.read = true;
    });
    writeAll(all);
  },

  reset() {
    writeAll(getSeedNotifications());
  }
};
