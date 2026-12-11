/**
 * PEYVAND RBAC Service (Client-Side Simulation for Phase 2 — Ready for Phase 3 REST API)
 * Granular operation-level permissions across 8 domains, custom role CRUD,
 * user-role assignment with strict security guards, Audit Log recording,
 * and strict preservation of BR-04 / BR-12 (private notes are NEVER exposed to any role).
 */

import { ROLES } from '../config/constants.js';
import { DataRepository } from '../core/storage.js';
import { normalizeText, slugify } from '../utils/helpers.js';

export const PERMISSION_DOMAINS = [
  {
    key: 'users',
    label: 'کاربران',
    label_en: 'Users',
    permissions: [
      { key: 'users.view', label: 'مشاهده کاربران', desc: 'مشاهده فهرست و وضعیت حساب کاربران' },
      { key: 'users.create', label: 'ایجاد کاربر', desc: 'افزودن حساب کاربری جدید از پنل مدیریت' },
      { key: 'users.edit', label: 'ویرایش کاربر', desc: 'ویرایش اطلاعات پایه حساب کاربری' },
      { key: 'users.block', label: 'مسدودسازی / فعال‌سازی', desc: 'تغییر وضعیت فعال یا غیرفعال کاربر (به‌جز مدیر ارشد)' },
      { key: 'users.delete', label: 'حذف کاربر', desc: 'حذف حساب‌های غیرحساس (حذف مدیر ارشد مسدود است)' }
    ]
  },
  {
    key: 'roles',
    label: 'نقش‌ها و دسترسی‌ها',
    label_en: 'Roles & Access',
    permissions: [
      { key: 'roles.view', label: 'مشاهده نقش‌ها', desc: 'مشاهده فهرست نقش‌ها، مجوزها و اعضای هر نقش' },
      { key: 'roles.create', label: 'تعریف نقش جدید', desc: 'ساخت نقش سفارشی با مجوزهای انتخابی' },
      { key: 'roles.edit', label: 'ویرایش نقش و مجوزها', desc: 'تغییر نام، توضیحات و ماتریس مجوزهای نقش' },
      { key: 'roles.delete', label: 'حذف نقش سفارشی', desc: 'حذف نقش‌های غیرسیستمی بدون عضو فعال' },
      { key: 'roles.assign', label: 'تخصیص نقش به کاربر', desc: 'تغییر نقش کاربران دیگر با ثبت در Audit Log' }
    ]
  },
  {
    key: 'papers',
    label: 'مقالات علمی',
    label_en: 'Papers',
    permissions: [
      { key: 'papers.view', label: 'مشاهده مقالات مجاز', desc: 'مشاهده مقالات شخصی یا اشتراک‌گذاری‌شده' },
      { key: 'papers.create', label: 'ثبت مقاله جدید', desc: 'افزودن مقاله به کتابخانه شخصی (BR-02, BR-14)' },
      { key: 'papers.edit', label: 'ویرایش مقاله شخصی', desc: 'ویرایش فراداده و خلاصه مقاله متعلق به خود کاربر' },
      { key: 'papers.delete', label: 'حذف مقاله', desc: 'حذف مقاله شخصی یا حذف نظارتی توسط مدیر' },
      { key: 'papers.approve', label: 'تأیید و نظارت مقالات', desc: 'بررسی و تأیید محتوای علمی ثبت‌شده در سامانه' }
    ]
  },
  {
    key: 'categories',
    label: 'دسته‌بندی‌ها',
    label_en: 'Categories',
    permissions: [
      { key: 'categories.view', label: 'مشاهده دسته‌بندی‌ها', desc: 'استفاده از دسته‌بندی‌ها در فیلتر و ثبت مقاله' },
      { key: 'categories.create', label: 'ایجاد دسته‌بندی', desc: 'افزودن دسته‌بندی علمی جدید با نام یکتا' },
      { key: 'categories.edit', label: 'ویرایش دسته‌بندی', desc: 'ویرایش نام، توضیحات یا فعال/غیرفعال‌سازی' },
      { key: 'categories.delete', label: 'حذف دسته‌بندی', desc: 'حذف دسته‌بندی‌های بدون مقاله وابسته' }
    ]
  },
  {
    key: 'shares',
    label: 'اشتراک‌گذاری',
    label_en: 'Sharing',
    permissions: [
      { key: 'shares.view', label: 'مشاهده اشتراک‌ها', desc: 'مشاهده مقالات اشتراکی ورودی و خروجی' },
      { key: 'shares.create', label: 'ایجاد اشتراک', desc: 'اشتراک‌گذاری مقاله شخصی با پژوهشگران دیگر (BR-06)' },
      { key: 'shares.revoke', label: 'لغو اشتراک', desc: 'قطع دسترسی گیرنده اشتراک با حفظ دیدگاه‌ها (BR-09)' }
    ]
  },
  {
    key: 'reports',
    label: 'گزارش‌های مدیریتی',
    label_en: 'Reports',
    permissions: [
      { key: 'reports.view', label: 'مشاهده گزارش‌ها', desc: 'دسترسی به ۴ گزارش تحلیلی RP-01 تا RP-04' },
      { key: 'reports.export', label: 'دریافت خروجی', desc: 'دریافت خروجی CSV و چاپ گزارش‌های آماری' }
    ]
  },
  {
    key: 'settings',
    label: 'تنظیمات سامانه',
    label_en: 'Settings',
    permissions: [
      { key: 'settings.view', label: 'مشاهده تنظیمات', desc: 'مشاهده پیکربندی و وضعیت داده‌های سامانه' },
      { key: 'settings.edit', label: 'تغییر تنظیمات حساس', desc: 'اعمال تغییرات سیستمی و بازنشانی داده‌ها' }
    ]
  },
  {
    key: 'feedback',
    label: 'بازخوردها و دیدگاه‌ها',
    label_en: 'Feedback & Comments',
    permissions: [
      { key: 'feedback.view', label: 'مشاهده دیدگاه‌ها', desc: 'مشاهده نظرات و امتیازهای ثبت‌شده روی مقالات مجاز' },
      { key: 'feedback.handle', label: 'رسیدگی به بازخوردها', desc: 'بررسی و رسیدگی به موارد گزارش‌شده' },
      { key: 'feedback.manage', label: 'مدیریت کامل دیدگاه‌ها', desc: 'حذف دیدگاه‌های نامناسب در پنل نظارت' }
    ]
  }
];

export const ALL_PERMISSION_KEYS = PERMISSION_DOMAINS.flatMap((d) => d.permissions.map((p) => p.key));

function getRolesStore() {
  return DataRepository.getAll('roles');
}

function getAssignmentsStore() {
  return DataRepository.getAll('roleAssignments');
}

function logRbacAudit(actorId, action, targetType, targetId, summary) {
  DataRepository.insert('rbacAuditLogs', {
    actor_id: Number(actorId),
    action,
    target_type: targetType,
    target_id: Number(targetId),
    summary,
    created_at: new Date().toISOString()
  });
  DataRepository.logActivity(actorId, action, targetType, targetId, summary);
}

export const RbacService = {
  getPermissionDomains() {
    return PERMISSION_DOMAINS;
  },

  getAllRoles() {
    const roles = getRolesStore();
    const assignments = getAssignmentsStore();
    return roles.map((r) => ({
      ...r,
      memberCount: assignments.filter((a) => a.role_id === r.id).length
    }));
  },

  getRoleById(roleId) {
    return DataRepository.getById('roles', roleId);
  },

  getRoleBySlug(slug) {
    return getRolesStore().find((r) => r.slug === slug) || null;
  },

  getUserRole(userId) {
    const uid = Number(userId);
    const assign = getAssignmentsStore().find((a) => a.user_id === uid);
    if (assign) {
      const role = this.getRoleById(assign.role_id);
      if (role) return role;
    }
    const u = DataRepository.getById('users', uid);
    if (u && u.role === ROLES.ADMIN) return this.getRoleBySlug('super_admin') || getRolesStore()[0] || null;
    return this.getRoleBySlug('researcher') || getRolesStore()[2] || null;
  },

  getUsersInRole(roleId) {
    const rid = Number(roleId);
    const userIds = new Set(getAssignmentsStore().filter((a) => a.role_id === rid).map((a) => a.user_id));
    return DataRepository.getAll('users').filter((u) => userIds.has(u.id));
  },

  getUserEffectivePermissions(userOrId) {
    const uid = typeof userOrId === 'object' && userOrId ? userOrId.id : Number(userOrId);
    const authUser = DataRepository.getById('users', uid);
    if (!authUser || !authUser.is_active) return [];
    const role = this.getUserRole(uid);
    return role && Array.isArray(role.permissions) ? [...role.permissions] : [];
  },

  isSuperAdmin(userOrId) {
    const uid = typeof userOrId === 'object' && userOrId ? userOrId.id : Number(userOrId);
    const authUser = DataRepository.getById('users', uid);
    if (!authUser || !authUser.is_active) return false;
    const role = this.getUserRole(uid);
    return Boolean(role && role.slug === 'super_admin');
  },

  hasPermission(userOrId, permKey) {
    if (!userOrId || !permKey) return false;
    // BR-04 & BR-12 hard invariant: no permission ever grants access to another user's private notes
    if (permKey === 'notes.view_others') return false;
    const perms = this.getUserEffectivePermissions(userOrId);
    return perms.includes(permKey);
  },

  createRole(actor, { name, description = '', permissions = [], base_role = 'USER' }) {
    if (!this.hasPermission(actor, 'roles.create')) {
      return { ok: false, error: 'شما مجوز تعریف نقش جدید (roles.create) را ندارید.' };
    }
    const cleanName = (name || '').trim();
    if (cleanName.length < 2) {
      return { ok: false, error: 'نام نقش باید حداقل ۲ کاراکتر باشد.' };
    }
    const duplicate = getRolesStore().some((r) => normalizeText(r.name) === normalizeText(cleanName));
    if (duplicate) {
      return { ok: false, error: 'نقشی با این نام قبلاً تعریف شده است.' };
    }
    const validPerms = [...new Set((permissions || []).filter((p) => ALL_PERMISSION_KEYS.includes(p)))];
    if (validPerms.length === 0) {
      return { ok: false, error: 'حداقل یک مجوز عملیاتی برای نقش انتخاب کنید.' };
    }

    const now = new Date().toISOString();
    const role = DataRepository.insert('roles', {
      slug: slugify(cleanName) || `role_${Date.now()}`,
      name: cleanName,
      description: (description || '').trim(),
      base_role: base_role === 'ADMIN' ? 'ADMIN' : 'USER',
      is_system: false,
      permissions: validPerms,
      created_at: now,
      updated_at: now
    });

    logRbacAudit(actor.id, 'ROLE_CREATED', 'Role', role.id, `ایجاد نقش جدید «${role.name}» با ${validPerms.length} مجوز عملیاتی`);
    return { ok: true, role };
  },

  updateRole(actor, roleId, { name, description, permissions }) {
    if (!this.hasPermission(actor, 'roles.edit')) {
      return { ok: false, error: 'شما مجوز ویرایش نقش و مجوزها (roles.edit) را ندارید.' };
    }
    const existing = this.getRoleById(roleId);
    if (!existing) return { ok: false, error: 'نقش مورد نظر یافت نشد.' };

    // Protect Super Admin from losing core role/user management permissions
    if (existing.slug === 'super_admin' && !this.isSuperAdmin(actor)) {
      return { ok: false, error: 'تنها مدیر ارشد مجاز به مشاهده یا مدیریت تنظیمات نقش مدیر ارشد است.' };
    }

    const cleanName = (name ?? existing.name).trim();
    if (cleanName.length < 2) {
      return { ok: false, error: 'نام نقش باید حداقل ۲ کاراکتر باشد.' };
    }
    const dup = getRolesStore().some((r) => r.id !== existing.id && normalizeText(r.name) === normalizeText(cleanName));
    if (dup) return { ok: false, error: 'نقش دیگری با این نام وجود دارد.' };

    let nextPerms = Array.isArray(permissions)
      ? [...new Set(permissions.filter((p) => ALL_PERMISSION_KEYS.includes(p)))]
      : existing.permissions;

    if (existing.slug === 'super_admin') {
      // Ensure Super Admin never locks itself out of RBAC management
      for (const reqPerm of ['roles.view', 'roles.create', 'roles.edit', 'roles.delete', 'roles.assign', 'users.view']) {
        if (!nextPerms.includes(reqPerm)) nextPerms.push(reqPerm);
      }
    }

    const updated = DataRepository.update('roles', existing.id, {
      name: cleanName,
      description: (description ?? existing.description).trim(),
      permissions: nextPerms,
      updated_at: new Date().toISOString()
    });

    logRbacAudit(
      actor.id,
      'ROLE_UPDATED',
      'Role',
      existing.id,
      `ویرایش نقش «${updated.name}» (${nextPerms.length} مجوز فعال)`
    );
    return { ok: true, role: updated };
  },

  deleteRole(actor, roleId) {
    if (!this.hasPermission(actor, 'roles.delete')) {
      return { ok: false, error: 'شما مجوز حذف نقش (roles.delete) را ندارید.' };
    }
    const existing = this.getRoleById(roleId);
    if (!existing) return { ok: false, error: 'نقش مورد نظر یافت نشد.' };
    if (existing.is_system || existing.slug === 'super_admin') {
      return { ok: false, error: 'نقش‌های سیستمی پایه (به‌ویژه مدیر ارشد) قابل حذف نیستند.' };
    }

    const members = this.getUsersInRole(existing.id);
    if (members.length > 0) {
      return {
        ok: false,
        error: `این نقش دارای ${members.length} عضو فعال است. ابتدا نقش این کاربران را تغییر دهید سپس حذف کنید.`
      };
    }

    DataRepository.remove('roles', existing.id);
    logRbacAudit(actor.id, 'ROLE_DELETED', 'Role', existing.id, `حذف نقش سفارشی «${existing.name}»`);
    return { ok: true };
  },

  assignRoleToUser(actor, targetUserId, newRoleId) {
    if (!this.hasPermission(actor, 'roles.assign')) {
      return { ok: false, error: 'شما مجوز تخصیص یا تغییر نقش کاربران (roles.assign) را ندارید.' };
    }
    const targetUser = DataRepository.getById('users', targetUserId);
    if (!targetUser) return { ok: false, error: 'کاربر مورد نظر یافت نشد.' };

    const targetRole = this.getRoleById(newRoleId);
    if (!targetRole) return { ok: false, error: 'نقش انتخاب‌شده معتبر نیست.' };

    // Prevent non-super-admin from promoting anyone (including self) to super_admin
    if (targetRole.slug === 'super_admin' && !this.isSuperAdmin(actor)) {
      return { ok: false, error: 'تنها مدیر ارشد می‌تواند نقش مدیر ارشد را تخصیص دهد.' };
    }

    const currentRole = this.getUserRole(targetUser.id);
    if (currentRole && currentRole.slug === 'super_admin' && targetRole.slug !== 'super_admin') {
      const superAdmins = this.getUsersInRole(currentRole.id).filter((u) => u.is_active);
      if (superAdmins.length <= 1) {
        return { ok: false, error: 'تنها مدیر ارشد فعال سامانه را نمی‌توان تنزل نقش داد.' };
      }
      if (!this.isSuperAdmin(actor)) {
        return { ok: false, error: 'شما مجوز تغییر نقش مدیر ارشد را ندارید.' };
      }
    }

    // Update or insert assignment
    const allAssignments = getAssignmentsStore();
    const idx = allAssignments.findIndex((a) => a.user_id === targetUser.id);
    const now = new Date().toISOString();
    if (idx >= 0) {
      allAssignments[idx] = { user_id: targetUser.id, role_id: targetRole.id, assigned_by: actor.id, assigned_at: now };
      DataRepository.replaceAll('roleAssignments', allAssignments);
    } else {
      DataRepository.insert('roleAssignments', {
        user_id: targetUser.id,
        role_id: targetRole.id,
        assigned_by: actor.id,
        assigned_at: now
      });
    }

    // Keep base_role synchronized on user record only if transitioning between ADMIN/USER domain
    const nextBase = targetRole.base_role === 'ADMIN' ? ROLES.ADMIN : ROLES.USER;
    if (targetUser.role !== nextBase) {
      DataRepository.update('users', targetUser.id, { role: nextBase });
    }

    logRbacAudit(
      actor.id,
      'USER_ROLE_CHANGED',
      'User',
      targetUser.id,
      `تغییر نقش «${targetUser.full_name}» از «${currentRole ? currentRole.name : '—'}» به «${targetRole.name}»`
    );
    return { ok: true, role: targetRole };
  },

  getAuditLogs() {
    return [...DataRepository.getAll('rbacAuditLogs')].sort(
      (a, b) => new Date(b.created_at) - new Date(a.created_at)
    );
  }
};
