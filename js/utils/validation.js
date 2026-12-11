/**
 * PEYVAND Client-Side Form & Domain Validation (Persian Error Messages)
 */

import { FILE_RULES } from '../config/constants.js';

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test((email || '').trim());
}

export function isStrongPassword(pw) {
  if (!pw || pw.length < 8) return false;
  return /[A-Za-z]/.test(pw) && /\d/.test(pw);
}

export function isValidUrl(url) {
  if (!url) return true;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidDoi(doi) {
  if (!doi || !doi.trim()) return true;
  const cleaned = doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
  return /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(cleaned);
}

export function isValidYear(year) {
  const num = Number(year);
  const maxYear = new Date().getFullYear() + 1;
  return Number.isInteger(num) && num >= 1900 && num <= maxYear;
}

export function validatePaperFile(file) {
  if (!file) return { valid: true };
  const ext = '.' + file.name.split('.').pop().toLowerCase();
  if (!FILE_RULES.PAPER_EXTENSIONS.includes(ext)) {
    return { valid: false, message: 'فقط فایل با فرمت PDF برای مقاله مجاز است (قانون BR-14).' };
  }
  if (file.type && !FILE_RULES.PAPER_MIMES.includes(file.type)) {
    return { valid: false, message: 'نوع MIME فایل انتخاب‌شده معتبر نیست. لطفاً یک فایل PDF واقعی انتخاب کنید.' };
  }
  const maxBytes = FILE_RULES.PAPER_MAX_MB * 1024 * 1024;
  if (file.size > maxBytes) {
    return { valid: false, message: `حجم فایل مقاله نباید بیشتر از ${FILE_RULES.PAPER_MAX_MB} مگابایت باشد.` };
  }
  return { valid: true };
}

export function validateAttachmentFile(file) {
  if (!file) return { valid: false, message: 'لطفاً یک فایل ضمیمه انتخاب کنید.' };
  const ext = '.' + file.name.split('.').pop().toLowerCase();
  if (!FILE_RULES.ATTACHMENT_EXTENSIONS.includes(ext)) {
    return {
      valid: false,
      message: 'فرمت فایل ضمیمه مجاز نیست. فرمت‌های مجاز: PDF, DOCX, PPTX, PNG, JPG.'
    };
  }
  if (file.type && !FILE_RULES.ATTACHMENT_MIMES.includes(file.type)) {
    return {
      valid: false,
      message: 'نوع MIME فایل ضمیمه معتبر نیست. لطفاً فایل واقعی با فرمت مجاز (PDF, DOCX, PPTX, PNG, JPG) انتخاب کنید.'
    };
  }
  const maxBytes = FILE_RULES.ATTACHMENT_MAX_MB * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      valid: false,
      message: `حجم فایل ضمیمه نباید بیشتر از ${FILE_RULES.ATTACHMENT_MAX_MB} مگابایت باشد (قانون BR-14).`
    };
  }
  return { valid: true };
}

/**
 * Validates an internal ?next= redirect target to prevent Open Redirect attacks.
 * Accepts ONLY known internal PEYVAND page paths (pages/researcher/... or pages/admin/...).
 * Returns a normalized project-relative path (e.g. 'pages/researcher/papers.html?status=READING') or null.
 */
export function resolveSafeNextPath(rawNext, isAdmin = false) {
  if (!rawNext || typeof rawNext !== 'string') return null;
  const trimmed = rawNext.trim();
  if (!trimmed || trimmed.length > 300) return null;
  // Block absolute URLs, protocol-relative URLs, backslashes, control chars, or script/data schemes
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(trimmed) || trimmed.includes('\\') || /[\r\n\t]/.test(trimmed)) {
    return null;
  }
  if (trimmed.includes('..')) return null;

  const [pathPart, queryPart = ''] = trimmed.split('?');
  const idx = pathPart.indexOf('pages/');
  if (idx === -1) return null;
  const relPath = pathPart.slice(idx);

  // Only allow valid internal researcher/admin HTML pages (never loop back to auth/403/404)
  if (!/^pages\/(?:researcher|admin)\/[a-z0-9-]+\.html$/i.test(relPath)) {
    return null;
  }
  // Prevent USER from being bounced into admin pages after login
  if (relPath.startsWith('pages/admin/') && !isAdmin) {
    return null;
  }
  return queryPart ? `${relPath}?${queryPart}` : relPath;
}

/**
 * Displays inline field error inside a form
 */
export function showFieldError(inputElOrId, message) {
  const inputEl = typeof inputElOrId === 'string' ? document.getElementById(inputElOrId) : inputElOrId;
  if (!inputEl) return;
  inputEl.classList.add('is-invalid');
  const formGroup = (typeof inputEl.closest === 'function' && inputEl.closest('.pv-form-group')) || inputEl.parentElement;
  if (inputEl.id) {
    const dedicated = (formGroup && formGroup.querySelector(`[data-error-for="${inputEl.id}"]`)) || document.querySelector(`[data-error-for="${inputEl.id}"]`);
    if (dedicated) {
      dedicated.textContent = message;
      dedicated.setAttribute('role', 'alert');
      return;
    }
  }
  const host = formGroup || inputEl.parentElement;
  let errEl = host.querySelector('.pv-error-text');
  if (!errEl) {
    errEl = document.createElement('div');
    errEl.className = 'pv-error-text';
    errEl.setAttribute('role', 'alert');
    host.appendChild(errEl);
  }
  errEl.textContent = message;
}

export function clearFormErrors(formEl) {
  if (!formEl) return;
  formEl.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
  formEl.querySelectorAll('.pv-error-text').forEach((el) => el.remove());
  formEl.querySelectorAll('[data-error-for]').forEach((el) => { el.textContent = ''; });
}

export const isValidPassword = isStrongPassword;
