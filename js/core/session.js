/**
 * PEYVAND SessionService
 * Unified client-side authentication & session manager with 24h TTL (NFR-01 simulation).
 * Note: Frontend-only simulation (LocalStorage); real JWT/HttpOnly Cookie authentication
 * and server-side route protection belong in Phase 3 Backend.
 */

import { SESSION_STORAGE_KEY, SESSION_TTL_MS } from '../config/constants.js';
import { DataRepository } from './storage.js';

function generateSessionToken() {
  return `pv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export const SessionService = {
  createSession(user) {
    // Always clear any previous session first to avoid cross-account residue
    this.clearSession();
    const now = Date.now();
    const payload = {
      sessionToken: generateSessionToken(),
      userId: Number(user.id),
      role: user.role,
      username: user.username || '',
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS
    };
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
    return payload;
  },

  getRawSession() {
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  isExpired(session) {
    if (!session || !session.expiresAt) return true;
    return Date.now() > session.expiresAt;
  },

  isAuthenticated() {
    return Boolean(this.getCurrentUser());
  },

  /**
   * Returns the live, sanitized user record from DataRepository so profile/role/name/username
   * updates are always reflected consistently across every page and after Refresh.
   */
  getCurrentUser() {
    const session = this.getRawSession();
    if (!session || !session.userId) return null;
    if (this.isExpired(session)) {
      this.clearSession();
      return null;
    }
    const user = DataRepository.getById('users', session.userId);
    if (!user || !user.is_active) {
      this.clearSession();
      return null;
    }
    // Tamper guard: if stored role was modified in LocalStorage session payload, invalidate
    if (session.role && session.role !== user.role) {
      this.clearSession();
      return null;
    }
    // Never expose password_hash to UI consumers
    const { password_hash, ...safeUser } = user;
    return safeUser;
  },

  /**
   * Synchronizes lightweight session metadata (e.g. after username update) without altering role.
   */
  syncCurrentSession() {
    const session = this.getRawSession();
    if (!session) return null;
    const user = DataRepository.getById('users', session.userId);
    if (!user || !user.is_active) {
      this.clearSession();
      return null;
    }
    session.username = user.username || '';
    session.role = user.role;
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    return session;
  },

  clearSession() {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  },

  /**
   * Alias for clearSession() — preserves other users' stored data in DataRepository.
   */
  logout() {
    this.clearSession();
  }
};
