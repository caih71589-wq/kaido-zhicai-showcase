import type { DialCountry, PasswordEvalResult, PasswordRuleItem } from './types.js';

export const DIAL_CODES: DialCountry[] = [
  { code: '+61', zh: '澳大利亚', en: 'Australia', min: 9, max: 9 },
  { code: '+43', zh: '奥地利', en: 'Austria', min: 10, max: 11 },
  { code: '+32', zh: '比利时', en: 'Belgium', min: 8, max: 9 },
  { code: '+55', zh: '巴西', en: 'Brazil', min: 10, max: 11 },
  { code: '+1', zh: '加拿大', en: 'Canada', min: 10, max: 10 },
  { code: '+86', zh: '中国大陆', en: 'China', min: 11, max: 11, cn: true },
  { code: '+45', zh: '丹麦', en: 'Denmark', min: 8, max: 8 },
  { code: '+358', zh: '芬兰', en: 'Finland', min: 7, max: 10 },
  { code: '+33', zh: '法国', en: 'France', min: 9, max: 9 },
  { code: '+49', zh: '德国', en: 'Germany', min: 10, max: 11 },
  { code: '+852', zh: '中国香港', en: 'Hong Kong', min: 8, max: 8 },
  { code: '+91', zh: '印度', en: 'India', min: 10, max: 10 },
  { code: '+62', zh: '印度尼西亚', en: 'Indonesia', min: 9, max: 12 },
  { code: '+353', zh: '爱尔兰', en: 'Ireland', min: 9, max: 9 },
  { code: '+39', zh: '意大利', en: 'Italy', min: 9, max: 10 },
  { code: '+81', zh: '日本', en: 'Japan', min: 10, max: 11 },
  { code: '+853', zh: '中国澳门', en: 'Macau', min: 8, max: 8 },
  { code: '+60', zh: '马来西亚', en: 'Malaysia', min: 9, max: 10 },
  { code: '+52', zh: '墨西哥', en: 'Mexico', min: 10, max: 10 },
  { code: '+31', zh: '荷兰', en: 'Netherlands', min: 9, max: 9 },
  { code: '+64', zh: '新西兰', en: 'New Zealand', min: 8, max: 10 },
  { code: '+47', zh: '挪威', en: 'Norway', min: 8, max: 8 },
  { code: '+63', zh: '菲律宾', en: 'Philippines', min: 10, max: 10 },
  { code: '+48', zh: '波兰', en: 'Poland', min: 9, max: 9 },
  { code: '+7', zh: '俄罗斯', en: 'Russia', min: 10, max: 10 },
  { code: '+966', zh: '沙特阿拉伯', en: 'Saudi Arabia', min: 9, max: 9 },
  { code: '+65', zh: '新加坡', en: 'Singapore', min: 8, max: 8 },
  { code: '+82', zh: '韩国', en: 'South Korea', min: 9, max: 11 },
  { code: '+34', zh: '西班牙', en: 'Spain', min: 9, max: 9 },
  { code: '+46', zh: '瑞典', en: 'Sweden', min: 7, max: 10 },
  { code: '+41', zh: '瑞士', en: 'Switzerland', min: 9, max: 9 },
  { code: '+886', zh: '中国台湾', en: 'Taiwan', min: 9, max: 9 },
  { code: '+66', zh: '泰国', en: 'Thailand', min: 9, max: 9 },
  { code: '+971', zh: '阿联酋', en: 'United Arab Emirates', min: 9, max: 9 },
  { code: '+44', zh: '英国', en: 'United Kingdom', min: 10, max: 10 },
  { code: '+1', zh: '美国', en: 'United States', min: 10, max: 10 },
  { code: '+84', zh: '越南', en: 'Vietnam', min: 9, max: 10 },
].sort((a, b) => a.en.localeCompare(b.en));

export const QA_SHORT_ACCOUNTS = new Set(['11111111', '22222222', '33333333']);

export function getDialMatches(raw: string): DialCountry[] {
  const q = raw.trim().replace(/^\+/, '').toLowerCase();
  if (!q) return DIAL_CODES;
  return DIAL_CODES.filter(
    (d) =>
      d.code.includes('+' + q) ||
      d.code.slice(1).startsWith(q) ||
      d.en.toLowerCase().includes(q) ||
      d.zh.includes(q)
  );
}

export function resolveDialCode(raw: string, prevCode: string): string {
  const cleaned = raw.trim();
  if (!cleaned || cleaned === '+') return prevCode;
  const normalized = cleaned.startsWith('+') ? cleaned : '+' + cleaned;
  const exact = DIAL_CODES.find((d) => d.code === normalized);
  if (exact) return exact.code;
  const matches = getDialMatches(cleaned);
  return matches.length > 0 ? matches[0].code : prevCode;
}

export function validatePhoneByDial(
  dialCode: string,
  phone: string,
  allowTestAccounts = false
): { ok: boolean; msg: string } {
  const digits = phone.trim();
  if (!digits) return { ok: false, msg: '' };
  if (/[^\d]/.test(digits)) return { ok: false, msg: '仅支持输入数字' };
  if (allowTestAccounts && QA_SHORT_ACCOUNTS.has(digits)) {
    return { ok: true, msg: '' };
  }
  const country = DIAL_CODES.find((d) => d.code === dialCode) ?? {
    code: dialCode,
    zh: '国际',
    en: 'Intl',
    min: 7,
    max: 15,
    cn: false,
  };
  if (country.cn) {
    if (digits.length !== 11 || !/^1[3-9]\d{9}$/.test(digits)) {
      return { ok: false, msg: '请输入有效号码' };
    }
    return { ok: true, msg: '' };
  }
  if (digits.length < country.min || digits.length > country.max) {
    return { ok: false, msg: '请输入有效号码' };
  }
  return { ok: true, msg: '' };
}

export function validateRealName(raw: string): { ok: boolean; msg: string } {
  const v = raw.trim();
  if (!v) return { ok: false, msg: '' };
  if (!/^[\u4e00-\u9fa5·A-Za-z ]+$/.test(v)) {
    return { ok: false, msg: '仅中文或英文姓名' };
  }
  const hasZh = /[\u4e00-\u9fa5]/.test(v);
  const hasEn = /[A-Za-z]/.test(v);
  if (hasZh && hasEn) return { ok: false, msg: '仅中文或英文姓名' };
  if (hasZh && (v.length < 2 || v.length > 20)) return { ok: false, msg: '仅中文或英文姓名' };
  if (hasEn && (v.length < 2 || v.length > 40 || /\s{2,}/.test(v))) {
    return { ok: false, msg: '仅中文或英文姓名' };
  }
  return { ok: true, msg: '' };
}

const WEAK_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'qwerty123',
  'admin123',
  'abc12345',
  '11111111',
  '00000000',
  'iloveyou',
]);

function hasSeqOrRepeat4(pwd: string): boolean {
  const lower = pwd.toLowerCase();
  for (let i = 0; i <= lower.length - 4; i++) {
    const a = lower.charCodeAt(i);
    const b = lower.charCodeAt(i + 1);
    const c = lower.charCodeAt(i + 2);
    const d = lower.charCodeAt(i + 3);
    if (a === b && b === c && c === d) return true;
    if (b === a + 1 && c === b + 1 && d === c + 1) return true;
    if (b === a - 1 && c === b - 1 && d === c - 1) return true;
  }
  return false;
}

export function evalPasswordStrength(
  pwd: string,
  opts?: { phone?: string; orgCode?: string }
): PasswordEvalResult {
  const hasLen = pwd.length >= 8;
  const noSpace = !/\s/.test(pwd);
  const cats =
    (/[a-z]/.test(pwd) ? 1 : 0) +
    (/[A-Z]/.test(pwd) ? 1 : 0) +
    (/\d/.test(pwd) ? 1 : 0) +
    (/[^A-Za-z0-9\s]/.test(pwd) ? 1 : 0);
  const notWeak =
    !WEAK_PASSWORDS.has(pwd.toLowerCase()) &&
    !hasSeqOrRepeat4(pwd) &&
    (!opts?.phone || opts.phone.length < 6 || !pwd.includes(opts.phone)) &&
    (!opts?.orgCode || opts.orgCode.length < 4 || !pwd.toLowerCase().includes(opts.orgCode.toLowerCase()));

  const rules: PasswordRuleItem[] = [
    { key: 'len', label: '至少 8 位字符', ok: hasLen },
    { key: 'cat', label: '包含大小写字母、数字、符号至少三类', ok: cats >= 3 },
    { key: 'space', label: '不含空白字符', ok: noSpace && pwd.length > 0 },
    { key: 'weak', label: '不含连续 4 位字符或常见弱密码', ok: pwd.length > 0 && notWeak },
  ];

  if (!pwd) return { score: 0, label: '', passed: false, rules };
  if (!hasLen || !noSpace || cats < 2) {
    return { score: 1, label: '请输入 8 位及以上字符', passed: false, rules };
  }
  if (cats === 2 || !notWeak) {
    return { score: 2, label: '强度偏弱', passed: false, rules };
  }
  if (pwd.length >= 12 && cats === 4) {
    return { score: 4, label: '高强安全', passed: true, rules };
  }
  return { score: 3, label: '安全通过', passed: true, rules };
}
