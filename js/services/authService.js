/**
 * PEYVAND AuthService & UserService (FR-01, FR-02, FR-13)
 * Simulated frontend authentication + user profile & admin account management.
 */

import { ROLES } from '../config/constants.js';
import { DataRepository } from '../core/storage.js';
import { SessionService } from '../core/session.js';
import { hashPasswordDemo, normalizeText } from '../utils/helpers.js';
import { isValidEmail, isStrongPassword } from '../utils/validation.js';

export const AuthService = {
  login(email, password) {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      return { ok: false, error: 'لطفاً یک نشانی ایمیل معتبر وارد کنید.' };
    }
    if (!password) {
      return { ok: false, error: 'لطفاً رمز عبور خود را وارد کنید.' };
    }

    const users = DataRepository.getAll('users');
    const user = users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user) {
      return { ok: false, error: 'ایمیل یا رمز عبور نادرست است.' };
    }
    if (!user.is_active) {
      return { ok: false, error: 'حساب کاربری شما غیرفعال شده است. لطفاً با مدیر سامانه تماس بگیرید.' };
    }

    const expectedHash = hashPasswordDemo(password);
    if (user.password_hash !== expectedHash) {
      return { ok: false, error: 'ایمیل یا رمز عبور نادرست است.' };
    }

    SessionService.createSession(user);
    const { password_hash, ...safeUser } = user;
    return { ok: true, user: safeUser };
  },

  register({ fullName, email, password, confirmPassword }) {
    const name = (fullName || '').trim();
    const cleanEmail = (email || '').trim().toLowerCase();

    if (name.length < 3) {
      return { ok: false, field: 'fullName', error: 'نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد.' };
    }
    if (!isValidEmail(cleanEmail)) {
      return { ok: false, field: 'email', error: 'فرمت نشانی ایمیل معتبر نیست.' };
    }
    if (!isStrongPassword(password)) {
      return {
        ok: false,
        field: 'password',
        error: 'رمز عبور باید حداقل ۸ کاراکتر و شامل حروف انگلیسی و عدد باشد.'
      };
    }
    if (password !== confirmPassword) {
      return { ok: false, field: 'confirmPassword', error: 'رمز عبور و تکرار آن یکسان نیستند.' };
    }

    const existing = DataRepository.getAll('users').find((u) => u.email.toLowerCase() === cleanEmail);
    if (existing) {
      return { ok: false, field: 'email', error: 'این نشانی ایمیل قبلاً در سامانه ثبت شده است.' };
    }

    const newUser = DataRepository.insert('users', {
      full_name: name,
      email: cleanEmail,
      password_hash: hashPasswordDemo(password),
      role: ROLES.USER,
      is_active: true,
      created_at: new Date().toISOString()
    });

    // Create default reading list for the new researcher (ERD ReadingList is_default)
    DataRepository.insert('readingLists', {
      user_id: newUser.id,
      title: 'فهرست مطالعه پیش‌فرض',
      description: 'فهرست پیش‌فرض مقالات شخصی من.',
      is_default: true,
      created_at: new Date().toISOString()
    });

    DataRepository.logActivity(newUser.id, 'USER_REGISTERED', 'User', newUser.id, `ثبت‌نام کاربر جدید «${name}»`);
    SessionService.createSession(newUser);
    const { password_hash, ...safeUser } = newUser;
    return { ok: true, user: safeUser };
  },

  logout() {
    SessionService.clearSession();
  }
};

export const UserService = {
  /**
   * Returns sanitized user objects (never exposes password_hash)
   */
  getAllUsers({ search = '', role = '', status = '' } = {}) {
    let list = DataRepository.getAll('users').map(({ password_hash, ...u }) => u);
    if (search.trim()) {
      const q = normalizeText(search);
      list = list.filter((u) => normalizeText(u.full_name).includes(q) || normalizeText(u.email).includes(q));
    }
    if (role) {
      list = list.filter((u) => u.role === role);
    }
    if (status === 'active') {
      list = list.filter((u) => u.is_active);
    } else if (status === 'inactive') {
      list = list.filter((u) => !u.is_active);
    }
    return list;
  },

  getUserById(id) {
    const u = DataRepository.getById('users', id);
    if (!u) return null;
    const { password_hash, ...safe } = u;
    return safe;
  },

  getShareableResearchers(excludeUserId) {
    return this.getAllUsers({ role: ROLES.USER, status: 'active' }).filter(
      (u) => Number(u.id) !== Number(excludeUserId)
    );
  },

  updateProfile(userId, { fullName }) {
    const name = (fullName || '').trim();
    if (name.length < 3) {
      return { ok: false, error: 'نام نمایشی باید حداقل ۳ کاراکتر باشد.' };
    }
    const updated = DataRepository.update('users', userId, { full_name: name });
    if (!updated) return { ok: false, error: 'کاربر مورد نظر یافت نشد.' };
    const { password_hash, ...safe } = updated;
    return { ok: true, user: safe };
  },

  changePassword(userId, { currentPassword, newPassword, confirmPassword }) {
    const user = DataRepository.getById('users', userId);
    if (!user) return { ok: false, error: 'کاربر یافت نشد.' };

    if (user.password_hash !== hashPasswordDemo(currentPassword || '')) {
      return { ok: false, error: 'رمز عبور فعلی نادرست است.' };
    }
    if (!isStrongPassword(newPassword)) {
      return { ok: false, error: 'رمز عبور جدید باید حداقل ۸ کاراکتر و شامل حروف انگلیسی و عدد باشد.' };
    }
    if (newPassword !== confirmPassword) {
      return { ok: false, error: 'رمز عبور جدید و تکرار آن مطابقت ندارند.' };
    }

    DataRepository.update('users', userId, { password_hash: hashPasswordDemo(newPassword) });
    return { ok: true };
  },

  /**
   * Admin toggle active status — SC-04 Alt Flow 3-b prevents admin from deactivating own account
   */
  toggleUserStatus(adminUser, targetUserId) {
    if (!adminUser || adminUser.role !== ROLES.ADMIN) {
      return { ok: false, error: 'فقط مدیر سامانه مجاز به تغییر وضعیت حساب کاربران است.' };
    }
    const assigns = DataRepository.getAll('roleAssignments');
    const roles = DataRepository.getAll('roles');
    const targetAssign = assigns.find((a) => a.user_id === Number(targetUserId));
    const targetRole = targetAssign ? roles.find((r) => r.id === targetAssign.role_id) : null;
    if (targetRole && targetRole.slug === 'super_admin') {
      return { ok: false, error: 'حساب مدیر ارشد (Super Admin) قابل غیرفعال‌سازی یا حذف نیست.' };
    }
    if (Number(adminUser.id) === Number(targetUserId)) {
      return { ok: false, error: 'امکان غیرفعال‌سازی حساب کاربری خود مدیر سامانه وجود ندارد.' };
    }
    const target = DataRepository.getById('users', targetUserId);
    if (!target) return { ok: false, error: 'کاربر مورد نظر یافت نشد.' };

    const nextState = !target.is_active;
    DataRepository.update('users', targetUserId, { is_active: nextState });
    DataRepository.logActivity(
      adminUser.id,
      'USER_STATUS_CHANGED',
      'User',
      target.id,
      `${nextState ? 'فعال‌سازی' : 'غیرفعال‌سازی'} حساب کاربر «${target.full_name}»`
    );
    return { ok: true, is_active: nextState };
  }
};
