/**
 * PEYVAND Centralized PermissionService & AccessControl (FR-02, NFR-02)
 * Enforces BR-01, BR-03, BR-04, BR-05, BR-11, BR-12 consistently across the Frontend,
 * integrates RBAC role checks for Admin Panel access, and guards bfcache/Back navigation after logout.
 * Note: UI-level access control only; server-side authorization is mandatory in Phase 3.
 */

import { ROLES, resolvePath } from '../config/constants.js';
import { DataRepository } from './storage.js';
import { SessionService } from './session.js';

const ADMIN_PANEL_PERMS = [
  'users.view',
  'roles.view',
  'categories.create',
  'categories.edit',
  'categories.delete',
  'reports.view',
  'settings.view',
  'papers.approve'
];

function getRbacRoleForUser(user) {
  if (!user) return null;
  const assigns = DataRepository.getAll('roleAssignments') || [];
  const roles = DataRepository.getAll('roles') || [];
  const assignment = assigns.find((a) => Number(a.user_id) === Number(user.id));
  if (assignment) {
    const found = roles.find((r) => Number(r.id) === Number(assignment.role_id));
    if (found) return found;
  }
  const fallbackSlug = user.role === ROLES.ADMIN ? 'super_admin' : 'researcher';
  return roles.find((r) => r.slug === fallbackSlug) || null;
}

export const PermissionService = {
  isAdmin(user) {
    if (!user) return false;
    if (user.role === ROLES.ADMIN) return true;
    const rbacRole = getRbacRoleForUser(user);
    return Boolean(rbacRole && (rbacRole.base_role === ROLES.ADMIN || rbacRole.slug === 'super_admin' || rbacRole.slug === 'admin'));
  },

  /**
   * Determines whether a user has permission to enter the Admin Panel
   * (either base ADMIN role, RBAC admin role, or explicit administrative permissions).
   */
  canAccessAdminPanel(user) {
    if (!user || !user.is_active) return false;
    if (this.isAdmin(user)) return true;
    const rbacRole = getRbacRoleForUser(user);
    if (!rbacRole || !Array.isArray(rbacRole.permissions)) return false;
    return ADMIN_PANEL_PERMS.some((p) => rbacRole.permissions.includes(p));
  },

  hasRbacPermission(user, permKey) {
    if (!user || !user.is_active) return false;
    const rbacRole = getRbacRoleForUser(user);
    if (rbacRole && Array.isArray(rbacRole.permissions)) {
      return rbacRole.permissions.includes(permKey);
    }
    return user.role === ROLES.ADMIN;
  },

  isResearcher(user) {
    return Boolean(user && user.role === ROLES.USER);
  },

  isPaperOwner(user, paper) {
    return Boolean(user && paper && Number(paper.owner_id) === Number(user.id));
  },

  hasActiveShare(user, paperId) {
    if (!user || !paperId) return false;
    const shares = DataRepository.getAll('shares');
    return shares.some(
      (s) =>
        Number(s.paper_id) === Number(paperId) &&
        Number(s.recipient_id) === Number(user.id) &&
        !s.is_revoked
    );
  },

  /**
   * BR-01 & BR-03: Owner, active share recipient, or Admin (for moderation overview)
   */
  canViewPaper(user, paper) {
    if (!user || !paper) return false;
    if (this.isAdmin(user)) return true;
    if (this.isPaperOwner(user, paper)) return true;
    return this.hasActiveShare(user, paper.id);
  },

  /**
   * BR-05, BR-11, BR-12: Strictly Paper Owner ONLY (Recipient and Admin CANNOT edit scientific content)
   */
  canEditPaper(user, paper) {
    return this.isPaperOwner(user, paper);
  },

  /**
   * BR-10, BR-11, BR-12: Paper Owner OR Admin (moderation of violating content)
   */
  canDeletePaper(user, paper) {
    if (!user || !paper) return false;
    return this.isPaperOwner(user, paper) || this.isAdmin(user);
  },

  /**
   * BR-05, BR-11, BR-12: Strictly Paper Owner ONLY
   */
  canManageSummary(user, paper) {
    return this.isPaperOwner(user, paper);
  },

  /**
   * BR-05, BR-06: Strictly Paper Owner ONLY (Recipients CANNOT re-share with 3rd parties)
   */
  canSharePaper(user, paper) {
    return this.isPaperOwner(user, paper);
  },

  /**
   * BR-04 & BR-12: Absolute privacy of personal notes — ONLY the author can view/edit/delete
   * Neither Paper Owner, nor other Recipients, nor System Admin can view another user's private notes!
   */
  canAccessPrivateNote(user, note) {
    return Boolean(user && note && Number(note.user_id) === Number(user.id));
  },

  /**
   * FR-12 & FR-16: Owner or Active Share Recipient
   */
  canCommentOnPaper(user, paper) {
    if (!user || !paper || this.isAdmin(user)) return false;
    return this.isPaperOwner(user, paper) || this.hasActiveShare(user, paper.id);
  },

  /**
   * BR-11: Only comment author can edit text
   */
  canEditComment(user, comment) {
    return Boolean(user && comment && Number(comment.user_id) === Number(user.id));
  },

  /**
   * BR-11: Comment author OR Paper Owner OR Admin can delete comment
   */
  canDeleteComment(user, comment, paper) {
    if (!user || !comment) return false;
    if (Number(comment.user_id) === Number(user.id)) return true;
    if (paper && this.isPaperOwner(user, paper)) return true;
    if (this.isAdmin(user)) return true;
    return false;
  },

  /**
   * Contextual role label for a specific paper
   */
  getPaperRoleLabel(user, paper) {
    if (!user || !paper) return '';
    if (this.isPaperOwner(user, paper)) return 'صاحب مقاله';
    if (this.hasActiveShare(user, paper.id)) return 'گیرنده اشتراک (فقط خواندنی + نظر)';
    if (this.isAdmin(user)) return 'ناظر سامانه (ادمین)';
    return 'بدون دسترسی';
  }
};

let guardListenersAttached = false;

export const AccessControl = {
  /**
   * Guard executed at page startup AND on browser Back/bfcache restore (pageshow)
   * and cross-tab logout (storage event).
   * @param {string|string[]|null} allowedRoles - null (any logged-in user), 'USER', 'ADMIN', or ['USER','ADMIN']
   * @param {string|null} requiredPermission - optional granular RBAC permission key
   */
  requireAuth(allowedRoles = null, requiredPermission = null) {
    const check = () => {
      const sessionUser = SessionService.getCurrentUser();
      if (!sessionUser) {
        const returnUrl = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.replace(resolvePath(`pages/public/auth.html?next=${returnUrl}`));
        return null;
      }

      const storedUser = DataRepository.getById('users', sessionUser.id);
      if (!storedUser || !storedUser.is_active || storedUser.role !== sessionUser.role) {
        SessionService.clearSession();
        window.location.replace(resolvePath('pages/public/403.html'));
        return null;
      }

      if (allowedRoles) {
        const list = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
        const isAdminOnlyRoute = list.length === 1 && list[0] === ROLES.ADMIN;
        if (isAdminOnlyRoute) {
          if (!PermissionService.canAccessAdminPanel(storedUser)) {
            window.location.replace(resolvePath('pages/public/403.html?reason=admin_required'));
            return null;
          }
        } else if (!list.includes(storedUser.role) && !(list.includes(ROLES.USER) && PermissionService.canAccessAdminPanel(storedUser))) {
          window.location.replace(resolvePath('pages/public/403.html'));
          return null;
        }
      }

      if (requiredPermission && !PermissionService.hasRbacPermission(storedUser, requiredPermission)) {
        window.location.replace(resolvePath('pages/public/403.html?reason=permission_denied'));
        return null;
      }

      const { password_hash, ...safeUser } = storedUser;
      return safeUser;
    };

    const user = check();
    if (!user) return null;

    // Attach bfcache (Back button after logout) & cross-tab session guard once per page
    if (!guardListenersAttached && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      guardListenersAttached = true;
      window.addEventListener('pageshow', (e) => {
        if (e.persisted || !SessionService.getCurrentUser()) {
          check();
        }
      });
      window.addEventListener('storage', (e) => {
        if (e.key === 'peyvand_session_v1') {
          check();
        }
      });
    }

    return user;
  },

  denyWith403() {
    window.location.replace(resolvePath('pages/public/403.html'));
  }
};
