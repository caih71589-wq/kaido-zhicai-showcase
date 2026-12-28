import { isValidUSCC } from '@kaido/shared';

export interface MaskResult {
  maskedText: string;
  mapping: Map<string, string>;
  maskedCount: number;
  breakdown: Record<string, number>;
}

function luhnValid(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

/**
 * 02 §8 六类敏感实体脱敏器（支持 100% 无损反脱敏还原）
 */
export function maskSensitiveText(
  text: string,
  opts?: { orgNames?: string[]; policy?: 'mask_cloud' | 'local_only' | 'raw_cloud' }
): MaskResult {
  const mapping = new Map<string, string>();
  const breakdown: Record<string, number> = {
    phone: 0,
    idCard: 0,
    amount: 0,
    uscc: 0,
    orgName: 0,
    bankAccount: 0,
  };

  if (opts?.policy === 'raw_cloud') {
    return { maskedText: text, mapping, maskedCount: 0, breakdown };
  }

  let out = text;
  const reverse = new Map<string, string>();

  const register = (category: keyof typeof breakdown, label: string, raw: string): string => {
    const existing = reverse.get(raw);
    if (existing) return existing;
    breakdown[category] += 1;
    const token = `〔${label}${breakdown[category]}〕`;
    reverse.set(raw, token);
    mapping.set(token, raw);
    return token;
  };

  // 1. 企业名称词典（长名称优先）
  const orgList = [...(opts?.orgNames ?? [])]
    .filter((n) => n && n.length >= 4)
    .sort((a, b) => b.length - a.length);
  for (const name of orgList) {
    if (out.includes(name)) {
      const token = register('orgName', '企业', name);
      out = out.split(name).join(token);
    }
  }

  // 2. 统一社会信用代码（18 位校验通过）
  out = out.replace(/\b[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}\b/g, (m) =>
    isValidUSCC(m) ? register('uscc', '信用代码', m) : m
  );

  // 3. 18 位中国居民身份证号
  out = out.replace(/\b[1-9]\d{5}(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3}[\dXx]\b/g, (m) =>
    register('idCard', '身份证', m)
  );

  // 4. 银行账号（16-19 位且 Luhn 校验通过）
  out = out.replace(/\b\d{16,19}\b/g, (m) =>
    luhnValid(m) ? register('bankAccount', '账号', m) : m
  );

  // 5. 手机号
  out = out.replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, (m) => register('phone', '手机', m));

  // 6. 报价 / 金额
  out = out.replace(/(?:¥\s*[\d,]+(?:\.\d+)?|\b[\d,]+(?:\.\d+)?\s*(?:万元|亿元|元))/g, (m) =>
    register('amount', '金额', m)
  );

  const maskedCount = Object.values(breakdown).reduce((a, b) => a + b, 0);
  return { maskedText: out, mapping, maskedCount, breakdown };
}

export function unmaskSensitiveText(text: string, mapping: Map<string, string>): string {
  let out = text;
  for (const [token, original] of mapping.entries()) {
    out = out.split(token).join(original);
  }
  return out;
}
