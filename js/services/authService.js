/**
 * PEYVAND AuthService & UserService (FR-01, FR-02, FR-13)
 * Simulated frontend authentication + unified user identity, unique username,
 * research interests, privacy settings, and admin account management.
 */

import { ROLES } from '../config/constants.js';
import { DataRepository } from '../core/storage.js';
import { SessionService } from '../core/session.js';
import { hashPasswordDemo, normalizeText } from '../utils/helpers.js';
import { isValidEmail, isStrongPassword } from '../utils/validation.js';

const USERNAME_RE = /^[a-zA-Z0-9_]{3,30}$/;

function generateUniqueUsername(email, fullName) {
  const base = (email.split('@')[0] || fullName || 'user')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 22) || 'researcher';
  const existing = new Set(DataRepository.getAll('users').map((u) => (u.username || '').toLowerCase()));
  let candidate = base.length >= 3 ? base : `${base}_usr`;
  let idx = 1;
  while (existing.has(candidate)) {
    candidate = `${base}_${idx++}`;
  }
  return candidate;
}

export const AuthService = {
  /**
   * Supports login with Email OR @username (cleanly validated).
   */
  login(identifier, password) {
    const cleanInput = (identifier || '').trim().toLowerCase().replace(/^@/, '');
    if (!cleanInput) {
      return { ok: false, error: 'لطفاً ایمیل یا نام کاربری خود را وارد کنید.' };
    }
    const looksLikeEmail = cleanInput.includes('@');
    if (looksLikeEmail && !isValidEmail(cleanInput)) {
      return { ok: false, error: 'لطفاً یک نشانی ایمیل معتبر وارد کنید.' };
    }
    if (!password) {
      return { ok: false, error: 'لطفاً رمز عبور خود را وارد کنید.' };
    }

    const users = DataRepository.getAll('users');
    const user = users.find(
      (u) =>
        (u.email && u.email.toLowerCase() === cleanInput) ||
        (u.username && u.username.toLowerCase() === cleanInput)
    );
    if (!user) {
      return { ok: false, error: 'ایمیل/نام کاربری یا رمز عبور نادرست است.' };
    }
    if (!user.is_active) {
      return { ok: false, error: 'حساب کاربری شما غیرفعال شده است. لطفاً با مدیر سامانه تماس بگیرید.' };
    }

    const expectedHash = hashPasswordDemo(password);
    if (user.password_hash !== expectedHash) {
      return { ok: false, error: 'ایمیل/نام کاربری یا رمز عبور نادرست است.' };
    }

    SessionService.createSession(user);
    DataRepository.logActivity(user.id, 'USER_LOGIN', 'User', user.id, `ورود کاربر «${user.full_name}» به سامانه`);
    const { password_hash, ...safeUser } = user;
    return { ok: true, user: safeUser };
  },

  register({ firstName = '', lastName = '', fullName = '', username = '', email, password, confirmPassword }) {
    const cleanFirst = (firstName || '').trim();
    const cleanLast = (lastName || '').trim();
    const combinedName = (fullName || `${cleanFirst} ${cleanLast}`).trim();
    const cleanEmail = (email || '').trim().toLowerCase();
    const rawUsername = (username || '').trim().replace(/^@/, '').toLowerCase();

    if (cleanFirst && cleanFirst.length < 2) {
      return { ok: false, field: 'firstName', error: 'نام باید حداقل ۲ کاراکتر باشد.' };
    }
    if (cleanLast && cleanLast.length < 2) {
      return { ok: false, field: 'lastName', error: 'نام خانوادگی باید حداقل ۲ کاراکتر باشد.' };
    }
    if (combinedName.length < 3) {
      return { ok: false, field: 'fullName', error: 'نام و نام خانوادگی باید حداقل ۳ کاراکتر باشد.' };
    }
    if (rawUsername && !USERNAME_RE.test(rawUsername)) {
      return {
        ok: false,
        field: 'username',
        error: 'نام کاربری باید ۳ تا ۳۰ کاراکتر و فقط شامل حروف انگلیسی، عدد و خط زیر (_) باشد.'
      };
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

    const allUsers = DataRepository.getAll('users');
    const existingEmail = allUsers.find((u) => u.email.toLowerCase() === cleanEmail);
    if (existingEmail) {
      return { ok: false, field: 'email', error: 'این نشانی ایمیل قبلاً در سامانه ثبت شده است.' };
    }

    const finalUsername = rawUsername || generateUniqueUsername(cleanEmail, combinedName);
    const existingUsername = allUsers.find((u) => (u.username || '').toLowerCase() === finalUsername);
    if (existingUsername) {
      return { ok: false, field: 'username', error: 'این نام کاربری قبلاً انتخاب شده است. لطفاً نام کاربری دیگری وارد کنید.' };
    }

    const parts = combinedName.split(/\s+/);
    const derivedFirst = cleanFirst || parts[0] || combinedName;
    const derivedLast = cleanLast || parts.slice(1).join(' ') || '';
    const nowIso = new Date().toISOString();

    const newUser = DataRepository.insert('users', {
      first_name: derivedFirst,
      last_name: derivedLast,
      full_name: combinedName,
      username: finalUsername,
      email: cleanEmail,
      password_hash: hashPasswordDemo(password),
      role: ROLES.USER,
      bio: '',
      research_interests: [],
      privacy_settings: { show_interests_public: true, show_email_to_peers: false },
      is_active: true,
      created_at: nowIso,
      updated_at: nowIso
    });

    // Assign default Researcher RBAC role (role_id: 3)
    const roles = DataRepository.getAll('roles') || [];
    const researcherRole = roles.find((r) => r.slug === 'researcher');
    if (researcherRole) {
      DataRepository.insert('roleAssignments', {
        user_id: newUser.id,
        role_id: researcherRole.id,
        assigned_by: newUser.id,
        assigned_at: nowIso
      });
    }

    // Create default reading list for the new researcher (ERD ReadingList is_default)
    DataRepository.insert('readingLists', {
      user_id: newUser.id,
      title: 'فهرست مطالعه پیش‌فرض',
      description: 'فهرست پیش‌فرض مقالات شخصی من.',
      is_default: true,
      created_at: nowIso
    });

    DataRepository.logActivity(newUser.id, 'USER_REGISTERED', 'User', newUser.id, `ثبت‌نام کاربر جدید «${combinedName}» (@${finalUsername})`);
    SessionService.createSession(newUser);
    const { password_hash, ...safeUser } = newUser;
    return { ok: true, user: safeUser };
  },

  logout() {
    const current = SessionService.getCurrentUser();
    if (current) {
      DataRepository.logActivity(current.id, 'USER_LOGOUT', 'User', current.id, `خروج کاربر «${current.full_name}» از حساب کاربری`);
    }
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
      list = list.filter(
        (u) =>
          normalizeText(u.full_name).includes(q) ||
          normalizeText(u.email).includes(q) ||
          normalizeText(u.username || '').includes(q)
      );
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

  /**
   * Unified profile update — supports both structured fields (firstName, lastName, username,
   * email, bio, researchInterests, privacySettings) and legacy { fullName }.
   * Propagates immediately across the entire app via single-source-of-truth DataRepository.
   */
  updateProfile(userId, payload = {}) {
    const existingUser = DataRepository.getById('users', userId);
    if (!existingUser) return { ok: false, error: 'کاربر مورد نظر یافت نشد.' };

    const patch = { updated_at: new Date().toISOString() };

    // Name handling
    if (payload.firstName !== undefined || payload.lastName !== undefined) {
      const fn = (payload.firstName ?? existingUser.first_name ?? '').trim();
      const ln = (payload.lastName ?? existingUser.last_name ?? '').trim();
      if (fn.length < 2) {
        return { ok: false, field: 'firstName', error: 'نام باید حداقل ۲ کاراکتر باشد.' };
      }
      if (ln.length < 2) {
        return { ok: false, field: 'lastName', error: 'نام خانوادگی باید حداقل ۲ کاراکتر باشد.' };
      }
      patch.first_name = fn;
      patch.last_name = ln;
      patch.full_name = `${fn} ${ln}`.trim();
    } else if (payload.fullName !== undefined) {
      const name = (payload.fullName || '').trim();
      if (name.length < 3) {
        return { ok: false, field: 'fullName', error: 'نام نمایشی باید حداقل ۳ کاراکتر باشد.' };
      }
      const parts = name.split(/\s+/);
      patch.full_name = name;
      patch.first_name = parts[0] || name;
      patch.last_name = parts.slice(1).join(' ') || existingUser.last_name || '';
    }

    // Username handling (unique)
    if (payload.username !== undefined) {
      const cleanUname = (payload.username || '').trim().replace(/^@/, '').toLowerCase();
      if (!USERNAME_RE.test(cleanUname)) {
        return {
          ok: false,
          field: 'username',
          error: 'نام کاربری باید ۳ تا ۳۰ کاراکتر و فقط شامل حروف انگلیسی، عدد و _ باشد.'
        };
      }
      const dupUname = DataRepository.getAll('users').some(
        (u) => Number(u.id) !== Number(userId) && (u.username || '').toLowerCase() === cleanUname
      );
      if (dupUname) {
        return { ok: false, field: 'username', error: 'این نام کاربری قبلاً توسط کاربر دیگری ثبت شده است.' };
      }
      patch.username = cleanUname;
    }

    // Email handling (unique)
    if (payload.email !== undefined) {
      const cleanEmail = (payload.email || '').trim().toLowerCase();
      if (!isValidEmail(cleanEmail)) {
        return { ok: false, field: 'email', error: 'فرمت نشانی ایمیل معتبر نیست.' };
      }
      const dupEmail = DataRepository.getAll('users').some(
        (u) => Number(u.id) !== Number(userId) && (u.email || '').toLowerCase() === cleanEmail
      );
      if (dupEmail) {
        return { ok: false, field: 'email', error: 'این نشانی ایمیل قبلاً در سامانه ثبت شده است.' };
      }
      patch.email = cleanEmail;
    }

    // Bio
    if (payload.bio !== undefined) {
      patch.bio = String(payload.bio || '').trim().slice(0, 400);
    }

    // Research Interests (array of valid category IDs)
    if (payload.researchInterests !== undefined) {
      const validIds = new Set(DataRepository.getAll('categories').map((c) => Number(c.id)));
      const cleaned = Array.from(
        new Set((Array.isArray(payload.researchInterests) ? payload.researchInterests : []).map(Number).filter((id) => validIds.has(id)))
      );
      patch.research_interests = cleaned;
    }

    // Privacy settings
    if (payload.privacySettings !== undefined && typeof payload.privacySettings === 'object') {
      patch.privacy_settings = {
        ...(existingUser.privacy_settings || { show_interests_public: true, show_email_to_peers: false }),
        ...payload.privacySettings
      };
    }

    const updated = DataRepository.update('users', userId, patch);
    if (!updated) return { ok: false, error: 'ذخیره تغییرات با خطا مواجه شد.' };

    // Sync active session if editing own profile
    const active = SessionService.getRawSession();
    if (active && Number(active.userId) === Number(userId)) {
      SessionService.syncCurrentSession();
    }

    DataRepository.logActivity(userId, 'PROFILE_UPDATED', 'User', userId, `به‌روزرسانی اطلاعات پروفایل «${updated.full_name}»`);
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

    DataRepository.update('users', userId, {
      password_hash: hashPasswordDemo(newPassword),
      updated_at: new Date().toISOString()
    });
    return { ok: true };
  },

  /**
   * Admin toggle active status — SC-04 Alt Flow 3-b prevents admin from deactivating own account
   */
  toggleUserStatus(adminUser, targetUserId) {
    if (!adminUser || (adminUser.role !== ROLES.ADMIN && !DataRepository.getAll('roleAssignments').some((a) => Number(a.user_id) === Number(adminUser.id) && Number(a.role_id) <= 2))) {
      return { ok: false, error: 'فقط مدیر سامانه مجاز به تغییر وضعیت حساب کاربران است.' };
    }
    const assigns = DataRepository.getAll('roleAssignments');
    const roles = DataRepository.getAll('roles');
    const targetAssign = assigns.find((a) => Number(a.user_id) === Number(targetUserId));
    const targetRole = targetAssign ? roles.find((r) => Number(r.id) === Number(targetAssign.role_id)) : null;
    if (targetRole && targetRole.slug === 'super_admin') {
      return { ok: false, error: 'حساب مدیر ارشد (Super Admin) قابل غیرفعال‌سازی یا حذف نیست.' };
    }
    if (Number(adminUser.id) === Number(targetUserId)) {
      return { ok: false, error: 'امکان غیرفعال‌سازی حساب کاربری خود مدیر سامانه وجود ندارد.' };
    }
    const target = DataRepository.getById('users', targetUserId);
    if (!target) return { ok: false, error: 'کاربر مورد نظر یافت نشد.' };

    const nextState = !target.is_active;
    DataRepository.update('users', targetUserId, { is_active: nextState, updated_at: new Date().toISOString() });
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
