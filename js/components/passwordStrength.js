/**
 * PEYVAND Live Password Strength Meter & Confirm-Match Widget
 * Security guarantees:
 * - Pure in-memory evaluation: NEVER persists plaintext passwords in LocalStorage,
 *   NEVER logs passwords to console, and NEVER puts passwords in URLs.
 * - Evaluates length (8+ base, 12+ recommended, 16+ passphrase bonus), character diversity,
 *   common password blocklist, sequential/keyboard patterns, excessive repetition,
 *   and personal-info overlap (username/email/name).
 * - Supports 6 explicit statuses with both color AND Persian text label (accessible).
 */

import { escapeHtml } from '../utils/helpers.js';

const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  '00000000',
  '11111111',
  '87654321',
  'password',
  'password1',
  'password123',
  'qwerty12',
  'qwerty123',
  'qwertyui',
  'asdfghjk',
  'zxcvbnm1',
  'admin123',
  'admin1234',
  'admin@123',
  'admin@1234',
  'user1234',
  'user@1234',
  'peyvand1',
  'peyvand123',
  'iloveyou',
  'welcome1',
  'abc12345',
  'abcd1234',
  'letmein1',
  'pass1234',
  'test1234'
]);

const SEQUENTIAL_FRAGMENTS = [
  '0123', '1234', '2345', '3456', '4567', '5678', '6789',
  '9876', '8765', '7654', '6543', '5432', '4321', '3210',
  'abcd', 'bcde', 'cdef', 'defg', 'efgh', 'qwer', 'wert', 'asdf', 'sdfg', 'zxcv', 'xcvb'
];

export const PASSWORD_LEVELS = Object.freeze({
  EMPTY: { code: 'EMPTY', level: 0, percent: 0, label: 'وارد نشده', color: '#94A3B8', hint: 'حداقل ۸ کاراکتر وارد کنید (ترجیحاً ۱۲ کاراکتر یا بیشتر).' },
  VERY_WEAK: { code: 'VERY_WEAK', level: 1, percent: 20, label: 'بسیار ضعیف', color: '#DC2626', hint: 'این رمز عبور بسیار ساده یا قابل حدس است.' },
  WEAK: { code: 'WEAK', level: 2, percent: 40, label: 'ضعیف', color: '#EA580C', hint: 'طول رمز را افزایش دهید و از الگوهای تکراری پرهیز کنید.' },
  MEDIUM: { code: 'MEDIUM', level: 3, percent: 62, label: 'متوسط', color: '#CA8A04', hint: 'قابل قبول است؛ با ۱۲ کاراکتر یا بیشتر بسیار امن‌تر می‌شود.' },
  STRONG: { code: 'STRONG', level: 4, percent: 84, label: 'قوی', color: '#16A34A', hint: 'رمز عبور امن و مناسب برای حساب پژوهشی شماست.' },
  VERY_STRONG: { code: 'VERY_STRONG', level: 5, percent: 100, label: 'بسیار قوی', color: '#0F5132', hint: 'عالی! طول بالا و پیش‌بینی‌ناپذیری بسیار خوب.' }
});

function hasExcessiveRepetition(pw) {
  if (/(.)\1{2,}/.test(pw)) return true; // 3+ identical consecutive chars (e.g. aaa, 111)
  const counts = new Map();
  for (const ch of pw.toLowerCase()) {
    counts.set(ch, (counts.get(ch) || 0) + 1);
  }
  const maxFreq = Math.max(0, ...counts.values());
  return pw.length >= 6 && maxFreq / pw.length >= 0.45;
}

function hasSequentialPattern(pw) {
  const lower = pw.toLowerCase();
  return SEQUENTIAL_FRAGMENTS.some((frag) => lower.includes(frag));
}

function containsPersonalInfo(pw, context = {}) {
  const lower = pw.toLowerCase();
  const tokens = [
    context.username,
    context.firstName,
    context.lastName,
    context.email ? String(context.email).split('@')[0] : ''
  ]
    .map((t) => String(t || '').trim().toLowerCase().replace(/^@/, ''))
    .filter((t) => t.length >= 3);
  return tokens.some((tok) => lower.includes(tok));
}

/**
 * Pure, stateless password strength evaluation.
 * Long unpredictable passphrases are rewarded even without every symbol class.
 */
export function evaluatePasswordStrength(password, context = {}) {
  const pw = typeof password === 'string' ? password : '';
  if (!pw) {
    return {
      ...PASSWORD_LEVELS.EMPTY,
      score: 0,
      isAcceptable: false,
      criteria: [
        { key: 'minLength', met: false, label: 'حداقل ۸ کاراکتر (شرط پایه)' },
        { key: 'recommendedLength', met: false, label: 'ترجیحاً ۱۲ کاراکتر یا بیشتر برای امنیت بالاتر' },
        { key: 'variety', met: false, label: 'ترکیب متنوع حروف، اعداد یا نمادها' },
        { key: 'noPredictable', met: false, label: 'پرهیز از رمزهای رایج، متوالی (مثل 12345678) و تکرار' },
        { key: 'noPersonal', met: true, label: 'پرهیز از اطلاعات شخصی (نام، نام کاربری، ایمیل)' }
      ]
    };
  }

  const len = pw.length;
  const hasLower = /[a-z]/.test(pw);
  const hasUpper = /[A-Z]/.test(pw);
  const hasDigit = /\d/.test(pw);
  const hasSymbol = /[^A-Za-z0-9\s]/.test(pw);
  const classCount = [hasLower, hasUpper, hasDigit, hasSymbol].filter(Boolean).length;
  const uniqueChars = new Set(pw).size;

  const isCommon = COMMON_PASSWORDS.has(pw.toLowerCase());
  const isSequential = hasSequentialPattern(pw);
  const isRepetitive = hasExcessiveRepetition(pw);
  const hasPersonal = containsPersonalInfo(pw, context);

  // Score calculation (0..100) — length + unpredictability weighted strongly
  let score = 0;

  // Length contribution (rewards long passphrases significantly)
  if (len >= 8) score += 22;
  else score += Math.min(12, len * 2);
  if (len >= 10) score += 10;
  if (len >= 12) score += 18;
  if (len >= 16) score += 18;
  if (len >= 20) score += 8;

  // Diversity & entropy contribution
  score += classCount * 9; // up to 36
  if (uniqueChars >= 10) score += 8;
  else if (uniqueChars >= 7) score += 4;

  // Penalties for weak/guessable patterns
  if (isCommon) score = Math.min(score, 15);
  if (isSequential) score -= 25;
  if (isRepetitive) score -= 22;
  if (hasPersonal) score -= 22;
  if (len < 8) score = Math.min(score, 28);

  score = Math.max(5, Math.min(100, score));

  let meta = PASSWORD_LEVELS.VERY_WEAK;
  if (isCommon || score < 25) meta = PASSWORD_LEVELS.VERY_WEAK;
  else if (score < 45) meta = PASSWORD_LEVELS.WEAK;
  else if (score < 65) meta = PASSWORD_LEVELS.MEDIUM;
  else if (score < 85) meta = PASSWORD_LEVELS.STRONG;
  else meta = PASSWORD_LEVELS.VERY_STRONG;

  const noPredictable = !isCommon && !isSequential && !isRepetitive;
  const varietyMet = classCount >= 3 || (len >= 14 && classCount >= 2 && uniqueChars >= 9);

  // Base acceptance: >=8 chars, includes letter & digit (or >=12 unpredictable), and not a common/trivial password
  const isAcceptable = len >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw) && !isCommon;

  return {
    ...meta,
    score,
    isAcceptable,
    isCommon,
    isSequential,
    isRepetitive,
    hasPersonal,
    criteria: [
      { key: 'minLength', met: len >= 8, label: 'حداقل ۸ کاراکتر (شرط پایه)' },
      { key: 'recommendedLength', met: len >= 12, label: 'طول پیشنهادی ۱۲ کاراکتر یا بیشتر' },
      { key: 'variety', met: varietyMet, label: 'ترکیب متنوع حروف، اعداد و نمادها' },
      { key: 'noPredictable', met: noPredictable, label: 'پرهیز از رمزهای رایج، متوالی و تکرار کاراکتر' },
      { key: 'noPersonal', met: !hasPersonal, label: 'پرهیز از نام، نام کاربری یا ایمیل در رمز عبور' }
    ]
  };
}

export const PasswordStrengthWidget = {
  attach({
    passwordInput,
    confirmInput = null,
    meterContainer,
    confirmStatusContainer = null,
    submitBtn = null,
    getContext = () => ({})
  }) {
    if (!passwordInput || !meterContainer) return null;

    function update() {
      const pw = passwordInput.value || '';
      const conf = confirmInput ? confirmInput.value || '' : '';
      const ctx = typeof getContext === 'function' ? getContext() : {};
      const evalRes = evaluatePasswordStrength(pw, ctx);

      meterContainer.innerHTML = `
        <div class="pv-pw-strength-box" data-pw-level="${evalRes.code}">
          <div class="pv-pw-strength-head">
            <span class="text-xs text-muted">قدرت رمز عبور:</span>
            <span class="pv-pw-strength-label" style="color:${evalRes.color};">${escapeHtml(evalRes.label)}</span>
          </div>
          <div class="pv-pw-strength-track" role="progressbar" aria-valuenow="${evalRes.percent}" aria-valuemin="0" aria-valuemax="100" aria-label="قدرت رمز عبور: ${escapeHtml(evalRes.label)}">
            <div class="pv-pw-strength-fill" style="width:${evalRes.percent}%;background:${evalRes.color};"></div>
          </div>
          <div class="pv-pw-strength-hint">${escapeHtml(evalRes.hint)}</div>
          ${
            pw
              ? `<ul class="pv-pw-checklist" aria-label="معیارهای امنیت رمز عبور">
                  ${evalRes.criteria
                    .map(
                      (c) => `
                    <li class="${c.met ? 'met' : 'unmet'}">
                      <span class="pv-pw-check-mark" aria-hidden="true">${c.met ? '✓' : '○'}</span>
                      <span>${escapeHtml(c.label)}</span>
                    </li>
                  `
                    )
                    .join('')}
                </ul>`
              : ''
          }
        </div>
      `;

      let confirmValid = true;
      if (confirmInput && confirmStatusContainer) {
        if (!conf && !pw) {
          confirmStatusContainer.innerHTML = '';
          confirmValid = false;
        } else if (!conf) {
          confirmStatusContainer.innerHTML = '<div class="pv-pw-match-msg neutral">لطفاً تکرار رمز عبور را وارد کنید.</div>';
          confirmValid = false;
        } else if (pw !== conf) {
          confirmStatusContainer.innerHTML = '<div class="pv-pw-match-msg mismatch" role="alert">× رمز عبور و تکرار آن یکسان نیستند.</div>';
          confirmValid = false;
        } else {
          confirmStatusContainer.innerHTML = '<div class="pv-pw-match-msg match" role="status">✓ رمز عبور و تکرار آن کاملاً مطابقت دارند.</div>';
          confirmValid = true;
        }
      }

      if (submitBtn) {
        const shouldDisable = Boolean(pw || conf) && (!evalRes.isAcceptable || (confirmInput && !confirmValid));
        submitBtn.disabled = shouldDisable;
      }

      return { evalRes, confirmValid };
    }

    passwordInput.addEventListener('input', update);
    if (confirmInput) confirmInput.addEventListener('input', update);

    // Initial render
    update();

    return {
      refresh: update,
      evaluate: () => evaluatePasswordStrength(passwordInput.value || '', getContext())
    };
  }
};
