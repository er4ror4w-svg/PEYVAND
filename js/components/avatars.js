/**
 * PEYVAND Minimal Local SVG Avatar System (16 Original Academic & Islamic-Geometric Avatars)
 * Completely replaces letter-initial circles across topbar, sidebar, profile, comments,
 * landing page, and admin tables. Zero external dependencies; persisted in localStorage.
 */

const AVATAR_STORAGE_KEY = 'peyvand_user_avatars_v1';

export const AVATAR_CATALOG = [
  // 1-4: Minimal Academic Scholars (soft vector lines, gender-neutral & clean)
  {
    id: 'scholar-emerald',
    name_fa: 'پژوهشگر زمردی',
    name_en: 'Emerald Scholar',
    style: 'minimal',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#E8F3EE"/><circle cx="32" cy="24" r="11" fill="#174D38"/><path d="M14 56c2-11 9-17 18-17s16 6 18 17" fill="#087F5B"/><path d="M23 23h18" stroke="#C8A45D" stroke-width="2" stroke-linecap="round"/><circle cx="27" cy="24" r="3" stroke="#F4F1E8" stroke-width="1.6"/><circle cx="37" cy="24" r="3" stroke="#F4F1E8" stroke-width="1.6"/></svg>`
  },
  {
    id: 'scholar-ivory',
    name_fa: 'پژوهشگر استخوانی',
    name_en: 'Ivory Researcher',
    style: 'minimal',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#F4F1E8"/><circle cx="32" cy="25" r="10.5" fill="#101714"/><path d="M15 56c2-10.5 8.5-16 17-16s15 5.5 17 16" fill="#174D38"/><path d="M24 44l8 6 8-6" stroke="#C8A45D" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
  },
  {
    id: 'scholar-sage',
    name_fa: 'دانش‌پژوه مریم‌گلی',
    name_en: 'Sage Fellow',
    style: 'minimal',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#174D38"/><circle cx="32" cy="24" r="10.5" fill="#F4F1E8"/><path d="M14 56c2.5-11 9-16.5 18-16.5S47.5 45 50 56" fill="#A8D5B8"/><path d="M22 18l10-6 10 6-10 5-10-5Z" fill="#C8A45D"/></svg>`
  },
  {
    id: 'scholar-charcoal',
    name_fa: 'استاد مشاور',
    name_en: 'Academic Advisor',
    style: 'minimal',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#101714"/><circle cx="32" cy="25" r="10.5" fill="#A8D5B8"/><path d="M15 56c2-10 8.5-15.5 17-15.5S47 46 49 56" fill="#087F5B"/><circle cx="32" cy="25" r="13.5" stroke="#C8A45D" stroke-width="1.5" stroke-dasharray="3 3"/></svg>`
  },

  // 5-8: Islamic Geometric & 8-Pointed Star (Rub el Hizb / Girih)
  {
    id: 'girih-star-emerald',
    name_fa: 'ستاره هشت‌پر زمردی',
    name_en: 'Emerald 8-Star',
    style: 'islamic',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#101714"/><rect x="17" y="17" width="30" height="30" rx="2" fill="#087F5B" stroke="#C8A45D" stroke-width="2"/><rect x="17" y="17" width="30" height="30" rx="2" transform="rotate(45 32 32)" fill="#174D38" fill-opacity="0.82" stroke="#C8A45D" stroke-width="2"/><circle cx="32" cy="32" r="7" fill="#F4F1E8"/></svg>`
  },
  {
    id: 'girih-gold-ivory',
    name_fa: 'گره‌چینی طلایی',
    name_en: 'Golden Girih',
    style: 'islamic',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#F4F1E8"/><polygon points="32,8 39,25 56,32 39,39 32,56 25,39 8,32 25,25" fill="#087F5B"/><polygon points="32,16 36,28 48,32 36,36 32,48 28,36 16,32 28,28" fill="#C8A45D"/><circle cx="32" cy="32" r="4.5" fill="#101714"/></svg>`
  },
  {
    id: 'arch-mihrab',
    name_fa: 'قوس کتابخانه',
    name_en: 'Library Arch',
    style: 'islamic',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#174D38"/><path d="M16 54V30c0-10 7-18 16-22 9 4 16 12 16 22v24H16Z" fill="#101714" stroke="#C8A45D" stroke-width="2.2"/><path d="M24 54V34c0-6 3.5-10.5 8-13 4.5 2.5 8 7 8 13v20H24Z" fill="#087F5B"/><circle cx="32" cy="34" r="3.5" fill="#F4F1E8"/></svg>`
  },
  {
    id: 'shamsa-sage',
    name_fa: 'شمسه علمی',
    name_en: 'Academic Shamsa',
    style: 'islamic',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#E8F3EE"/><circle cx="32" cy="32" r="22" fill="#174D38"/><circle cx="32" cy="32" r="16" stroke="#C8A45D" stroke-width="2" stroke-dasharray="4 3"/><polygon points="32,14 36,28 50,32 36,36 32,50 28,36 14,32 28,28" fill="#A8D5B8"/><circle cx="32" cy="32" r="5" fill="#C8A45D"/></svg>`
  },

  // 9-12: Abstract Geometric Portraits
  {
    id: 'geo-hex-emerald',
    name_fa: 'هندسی شش‌ضلعی',
    name_en: 'Hexa Prism',
    style: 'geometric',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#101714"/><polygon points="32,10 51,21 51,43 32,54 13,43 13,21" fill="#087F5B"/><polygon points="32,10 51,21 32,32 13,21" fill="#16A34A"/><polygon points="32,32 51,21 51,43 32,54" fill="#174D38"/><circle cx="32" cy="32" r="6" fill="#C8A45D"/></svg>`
  },
  {
    id: 'geo-duotone-orbit',
    name_fa: 'مدار دانش',
    name_en: 'Knowledge Orbit',
    style: 'geometric',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#F4F1E8"/><circle cx="26" cy="32" r="15" fill="#087F5B" fill-opacity="0.88"/><circle cx="38" cy="32" r="15" fill="#C8A45D" fill-opacity="0.72"/><circle cx="32" cy="32" r="5.5" fill="#101714"/></svg>`
  },
  {
    id: 'geo-diamond-jade',
    name_fa: 'الماس یشمی',
    name_en: 'Jade Diamond',
    style: 'geometric',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#142920"/><polygon points="32,10 54,32 32,54 10,32" fill="#087F5B" stroke="#A8D5B8" stroke-width="2"/><polygon points="32,19 45,32 32,45 19,32" fill="#C8A45D"/><circle cx="32" cy="32" r="4" fill="#FFFFFF"/></svg>`
  },
  {
    id: 'geo-layers',
    name_fa: 'لایه‌های پژوهش',
    name_en: 'Research Layers',
    style: 'geometric',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#E8F3EE"/><rect x="14" y="14" width="24" height="24" rx="6" fill="#174D38"/><rect x="26" y="26" width="24" height="24" rx="6" fill="#087F5B" stroke="#F4F1E8" stroke-width="2"/><circle cx="38" cy="38" r="5" fill="#C8A45D"/></svg>`
  },

  // 13-16: Academic Motifs (Book, Quill, Leaf, Compass)
  {
    id: 'motif-book',
    name_fa: 'کتاب باز',
    name_en: 'Open Volume',
    style: 'academic',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#174D38"/><path d="M14 22c6-3 12-3 18 1v24c-6-3-12-3-18 0V22Z" fill="#F4F1E8"/><path d="M50 22c-6-3-12-3-18 1v24c6-3 12-3 18 0V22Z" fill="#A8D5B8"/><path d="M32 23v24" stroke="#C8A45D" stroke-width="2.2"/></svg>`
  },
  {
    id: 'motif-quill',
    name_fa: 'قلم نگارش',
    name_en: 'Scholar Quill',
    style: 'academic',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#F4F1E8"/><path d="M46 14C34 16 22 28 18 46l12-4c14-6 20-16 16-28Z" fill="#087F5B"/><path d="M16 48l16-16" stroke="#C8A45D" stroke-width="2.4" stroke-linecap="round"/><circle cx="46" cy="46" r="4" fill="#174D38"/></svg>`
  },
  {
    id: 'motif-leaf',
    name_fa: 'برگ سرو',
    name_en: 'Cypress Leaf',
    style: 'academic',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#101714"/><path d="M32 10c11 8 16 19 14 32-5 6-11 9-14 10-3-1-9-4-14-10-2-13 3-24 14-32Z" fill="#087F5B" stroke="#C8A45D" stroke-width="1.8"/><path d="M32 16v34" stroke="#A8D5B8" stroke-width="2" stroke-linecap="round"/></svg>`
  },
  {
    id: 'motif-compass',
    name_fa: 'قطب‌نمای علم',
    name_en: 'Science Compass',
    style: 'academic',
    svg: `<svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#E8F3EE"/><circle cx="32" cy="32" r="20" fill="#101714" stroke="#C8A45D" stroke-width="2"/><polygon points="32,16 37,32 32,48 27,32" fill="#16A34A"/><polygon points="32,16 37,32 27,32" fill="#F4F1E8"/><circle cx="32" cy="32" r="3" fill="#C8A45D"/></svg>`
  }
];

function loadAvatarMap() {
  try {
    const raw = localStorage.getItem(AVATAR_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveAvatarMap(map) {
  try {
    localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage error
  }
}

export const AvatarService = {
  getCatalog() {
    return AVATAR_CATALOG;
  },

  getDefaultAvatarId(userId) {
    const idx = Math.abs((Number(userId) || 1) - 1) % AVATAR_CATALOG.length;
    return AVATAR_CATALOG[idx].id;
  },

  getAvatarId(userId) {
    if (!userId) return AVATAR_CATALOG[0].id;
    const map = loadAvatarMap();
    const saved = map[String(userId)];
    if (saved && AVATAR_CATALOG.some((a) => a.id === saved)) return saved;
    return this.getDefaultAvatarId(userId);
  },

  setAvatarId(userId, avatarId) {
    if (!userId || !AVATAR_CATALOG.some((a) => a.id === avatarId)) return false;
    const map = loadAvatarMap();
    map[String(userId)] = avatarId;
    saveAvatarMap(map);
    return true;
  },

  getAvatarSvg(avatarId) {
    const found = AVATAR_CATALOG.find((a) => a.id === avatarId) || AVATAR_CATALOG[0];
    return found.svg;
  },

  renderAvatar(userOrId, size = 38, extraClass = '') {
    const uid = typeof userOrId === 'object' && userOrId ? userOrId.id : userOrId;
    const label = typeof userOrId === 'object' && userOrId && userOrId.full_name ? userOrId.full_name : 'Avatar';
    const avatarId = this.getAvatarId(uid);
    const svg = this.getAvatarSvg(avatarId);
    const cls = extraClass ? `pv-avatar-svg ${extraClass}` : 'pv-avatar-svg';
    return `<span class="${cls}" style="width:${size}px;height:${size}px;" role="img" aria-label="${String(label).replace(/"/g, '&quot;')}">${svg}</span>`;
  },

  clearAll() {
    try {
      localStorage.removeItem(AVATAR_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
};
