/**
 * PEYVAND Favorites / Bookmarks Service
 * Stored separately in localStorage so the finalized 12 JSON schema files remain 100% untouched.
 */

const FAV_STORAGE_KEY = 'peyvand_favorites_v1';

function readMap() {
  try {
    const raw = localStorage.getItem(FAV_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeMap(map) {
  try {
    localStorage.setItem(FAV_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export const FavoriteService = {
  getIds(userId) {
    const map = readMap();
    const list = map[String(userId)];
    return Array.isArray(list) ? list : [];
  },

  isFavorite(userId, paperId) {
    return this.getIds(userId).includes(Number(paperId));
  },

  toggle(userId, paperId) {
    const map = readMap();
    const key = String(userId);
    const pid = Number(paperId);
    const current = Array.isArray(map[key]) ? map[key] : [];
    const exists = current.includes(pid);
    map[key] = exists ? current.filter((id) => id !== pid) : [...current, pid];
    writeMap(map);
    return !exists;
  },

  count(userId) {
    return this.getIds(userId).length;
  },

  clearAll() {
    try {
      localStorage.removeItem(FAV_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
};
