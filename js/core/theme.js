/**
 * PEYVAND Theme Manager (Light / Dark Mode)
 * Persists preference in localStorage and synchronizes UI toggles across all pages.
 */

const THEME_STORAGE_KEY = 'peyvand_theme';
const listeners = new Set();

export const ThemeService = {
  get() {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage restrictions
    }
    return 'light';
  },

  apply(theme) {
    const valid = theme === 'dark' ? 'dark' : 'light';
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', valid);
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, valid);
    } catch {
      // ignore
    }
    listeners.forEach((cb) => {
      try { cb(valid); } catch { /* noop */ }
    });
    return valid;
  },

  init() {
    return this.apply(this.get());
  },

  toggle() {
    const next = this.get() === 'dark' ? 'light' : 'dark';
    return this.apply(next);
  },

  isDark() {
    return this.get() === 'dark';
  },

  onChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }
};
