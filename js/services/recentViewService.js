/**
 * RecentViewService — Client-side Recently Viewed Papers History (LocalStorage)
 * Preserves the 12 finalized JSON schemas untouched while giving researchers
 * instant access to recently opened papers on the Dashboard and Quick Search.
 */

const RECENT_KEY = 'peyvand_recent_views_v1';
const MAX_RECENT = 8;

function loadMap() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveMap(map) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export const RecentViewService = {
  record(userId, paperId) {
    if (!userId || !paperId) return;
    const map = loadMap();
    const key = String(userId);
    const list = Array.isArray(map[key]) ? map[key] : [];
    const filtered = list.filter((item) => item.paperId !== Number(paperId));
    filtered.unshift({ paperId: Number(paperId), viewedAt: new Date().toISOString() });
    map[key] = filtered.slice(0, MAX_RECENT);
    saveMap(map);
  },

  getRecent(userId) {
    return this.getForUser(userId);
  },

  getForUser(userId) {
    if (!userId) return [];
    const map = loadMap();
    return Array.isArray(map[String(userId)]) ? map[String(userId)] : [];
  },

  clearAll() {
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {
      // Ignore
    }
  }
};
