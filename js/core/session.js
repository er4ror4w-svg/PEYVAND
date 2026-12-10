/**
 * PEYVAND SessionService
 * Manages simulated client-side authentication session with 24h TTL (NFR-01 simulation).
 * Note: Frontend-only simulation; real JWT/HttpOnly Cookie authentication belongs in Phase 3 Backend.
 */

import { SESSION_STORAGE_KEY, SESSION_TTL_MS } from '../config/constants.js';
import { DataRepository } from './storage.js';

export const SessionService = {
  createSession(user) {
    const now = Date.now();
    const payload = {
      userId: user.id,
      role: user.role,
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

  getCurrentUser() {
    const session = this.getRawSession();
    if (!session) return null;
    if (this.isExpired(session)) {
      this.clearSession();
      return null;
    }
    const user = DataRepository.getById('users', session.userId);
    if (!user || !user.is_active) {
      this.clearSession();
      return null;
    }
    // Never expose password_hash to UI consumers
    const { password_hash, ...safeUser } = user;
    return safeUser;
  },

  clearSession() {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  }
};
