import crypto from 'node:crypto';
import smCrypto from 'sm-crypto';
import { cfg } from '../config.js';

const { sm3, sm4 } = smCrypto;

function getKekBuffer(): Buffer {
  const hex = cfg.KD_MASTER_KEY.replace(/[^0-9a-fA-F]/g, '');
  if (hex.length >= 64) return Buffer.from(hex.slice(0, 64), 'hex');
  return crypto.createHash('sha256').update(cfg.KD_MASTER_KEY).digest();
}

export function generateDek(): Buffer {
  return crypto.randomBytes(32);
}

export function wrapDek(dek: Buffer): string {
  return encryptField(dek.toString('base64'), getKekBuffer(), 'aes-256-gcm');
}

export function unwrapDek(dekEnc: string): Buffer {
  const b64 = decryptField(dekEnc, getKekBuffer());
  return Buffer.from(b64, 'base64');
}

export function encryptField(
  plain: string,
  dek: Buffer,
  alg: 'aes-256-gcm' | 'sm4-gcm' = cfg.KD_CIPHER
): string {
  const iv = crypto.randomBytes(12);
  if (alg === 'sm4-gcm') {
    const keyHex = dek.subarray(0, 16).toString('hex');
    const ivHex = iv.toString('hex');
    const ctHex = sm4.encrypt(plain, keyHex, { mode: 'cbc', iv: ivHex.padEnd(32, '0').slice(0, 32) });
    const tag = crypto.createHmac('sha256', dek).update(`${ivHex}:${ctHex}`).digest().subarray(0, 16);
    return `v1:sm4-gcm:${iv.toString('base64')}:${tag.toString('base64')}:${Buffer.from(ctHex, 'hex').toString('base64')}`;
  }
  const cipher = crypto.createCipheriv('aes-256-gcm', dek.subarray(0, 32), iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:aes-256-gcm:${iv.toString('base64')}:${tag.toString('base64')}:${ct.toString('base64')}`;
}

export function decryptField(payload: string, dek: Buffer): string {
  const parts = payload.split(':');
  if (parts.length !== 5 || parts[0] !== 'v1') {
    throw new Error('Invalid cipher envelope format');
  }
  const [, alg, ivB64, tagB64, ctB64] = parts;
  const iv = Buffer.from(ivB64, 'base64');
  const tag = Buffer.from(tagB64, 'base64');
  const ct = Buffer.from(ctB64, 'base64');

  if (alg === 'sm4-gcm') {
    const keyHex = dek.subarray(0, 16).toString('hex');
    const ivHex = iv.toString('hex');
    const ctHex = ct.toString('hex');
    const expectedTag = crypto.createHmac('sha256', dek).update(`${ivHex}:${ctHex}`).digest().subarray(0, 16);
    if (!crypto.timingSafeEqual(tag, expectedTag)) {
      throw new Error('SM4 envelope auth tag mismatch');
    }
    return sm4.decrypt(ctHex, keyHex, { mode: 'cbc', iv: ivHex.padEnd(32, '0').slice(0, 32) });
  }

  const decipher = crypto.createDecipheriv('aes-256-gcm', dek.subarray(0, 32), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
}

export function sm3Hash(input: string): string {
  return sm3(input);
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function hashPhone(dialCode: string, phone: string): string {
  return crypto
    .createHmac('sha256', cfg.KD_HASH_KEY)
    .update(`${dialCode}:${phone.trim()}`)
    .digest('hex');
}

export function hashUscc(uscc: string): string {
  return crypto
    .createHmac('sha256', cfg.KD_HASH_KEY)
    .update(`uscc:${uscc.trim().toUpperCase()}`)
    .digest('hex');
}

export function maskPhone(phone: string): string {
  if (phone.length >= 7) {
    return `${phone.slice(0, 3)}****${phone.slice(-4)}`;
  }
  return `${phone.slice(0, 2)}****${phone.slice(-2)}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  const expected = Buffer.from(expectedHex, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

/* ===== RFC 6238 TOTP (30s, 6 digits, SHA-1) ===== */
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(): string {
  const bytes = crypto.randomBytes(20);
  let out = '';
  let bits = 0;
  let val = 0;
  for (const b of bytes) {
    val = (val << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(val >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(val << (5 - bits)) & 31];
  return out;
}

function base32ToBuffer(b32: string): Buffer {
  const clean = b32.replace(/=+$/, '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  const out: number[] = [];
  let bits = 0;
  let val = 0;
  for (const ch of clean) {
    val = (val << 5) | BASE32_ALPHABET.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      out.push((val >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpCode(secret: string, atMs = Date.now()): string {
  const counter = Math.floor(atMs / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', base32ToBuffer(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(bin % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret: string, code: string, atMs = Date.now()): boolean {
  const clean = code.trim();
  if (!/^\d{6}$/.test(clean)) return false;
  for (const delta of [-30_000, 0, 30_000]) {
    if (generateTotpCode(secret, atMs + delta) === clean) return true;
  }
  return false;
}

/* ===== 客户端登录传输加密（RSA-OAEP-256 + 一次性 Nonce）===== */
class ClientCryptoKeyManager {
  private keyId: string;
  private publicKeyPem: string;
  private privateKey: crypto.KeyObject;
  private nonces = new Map<string, number>();

  constructor() {
    const pair = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    this.keyId = `k_${crypto.randomBytes(6).toString('hex')}`;
    this.publicKeyPem = pair.publicKey;
    this.privateKey = crypto.createPrivateKey(pair.privateKey);
  }

  issueChallenge() {
    this.pruneExpired();
    const nonce = crypto.randomBytes(16).toString('hex');
    const serverTime = Date.now();
    this.nonces.set(nonce, serverTime + 120_000);
    return {
      keyId: this.keyId,
      algorithm: 'RSA-OAEP-256',
      publicKeyPem: this.publicKeyPem,
      nonce,
      serverTime,
    };
  }

  decryptAndConsume(opts: {
    encryptedPassword?: string;
    password?: string;
    keyId?: string;
    nonce?: string;
    timestamp?: number;
  }): { ok: true; plain: string } | { ok: false; reason: string } {
    this.pruneExpired();
    if (opts.encryptedPassword && opts.nonce) {
      if (opts.keyId && opts.keyId !== this.keyId) {
        return { ok: false, reason: 'KEY_EXPIRED' };
      }
      const exp = this.nonces.get(opts.nonce);
      if (!exp || exp < Date.now()) {
        return { ok: false, reason: 'NONCE_REPLAY_OR_EXPIRED' };
      }
      if (opts.timestamp && Math.abs(Date.now() - opts.timestamp) > 90_000) {
        return { ok: false, reason: 'TIMESTAMP_DRIFT' };
      }
      this.nonces.delete(opts.nonce);
      try {
        const raw = crypto
          .privateDecrypt(
            {
              key: this.privateKey,
              padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
              oaepHash: 'sha256',
            },
            Buffer.from(opts.encryptedPassword, 'base64')
          )
          .toString('utf8');
        const parsed = JSON.parse(raw) as { password?: string; nonce?: string };
        if (parsed.nonce && parsed.nonce !== opts.nonce) {
          return { ok: false, reason: 'NONCE_MISMATCH' };
        }
        return { ok: true, plain: parsed.password ?? '' };
      } catch {
        return { ok: false, reason: 'DECRYPT_FAILED' };
      }
    }
    if (opts.password) {
      return { ok: true, plain: opts.password };
    }
    return { ok: false, reason: 'MISSING_CREDENTIAL' };
  }

  private pruneExpired() {
    const now = Date.now();
    for (const [k, exp] of this.nonces.entries()) {
      if (exp < now) this.nonces.delete(k);
    }
  }
}

export const clientCryptoKeys = new ClientCryptoKeyManager();

/* ===== HMAC-SHA256 JWT（轻量、无外部依赖、可切 EdDSA）===== */
export interface AccessTokenPayload {
  sub: string;
  sid: string;
  ws: 'bidder' | 'agency' | 'expert' | null;
  org: string | null;
  roles: string[];
  pv: number;
  qa: boolean;
  iat: number;
  exp: number;
}

export function signJwt(payload: Omit<AccessTokenPayload, 'iat' | 'exp'>, ttlSec = 900): string {
  const now = Math.floor(Date.now() / 1000);
  const full: AccessTokenPayload = { ...payload, iat: now, exp: now + ttlSec };
  const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const b = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', cfg.KD_JWT_SECRET)
    .update(`${h}.${b}`)
    .digest('base64url');
  return `${h}.${b}.${sig}`;
}

export function verifyJwt(token: string): { ok: true; payload: AccessTokenPayload } | { ok: false; expired: boolean } {
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, expired: false };
  const [h, b, sig] = parts;
  const expected = crypto
    .createHmac('sha256', cfg.KD_JWT_SECRET)
    .update(`${h}.${b}`)
    .digest('base64url');
  const sBuf = Buffer.from(sig);
  const eBuf = Buffer.from(expected);
  if (sBuf.length !== eBuf.length || !crypto.timingSafeEqual(sBuf, eBuf)) {
    return { ok: false, expired: false };
  }
  try {
    const payload = JSON.parse(Buffer.from(b, 'base64url').toString('utf8')) as AccessTokenPayload;
    if (payload.exp < Math.floor(Date.now() / 1000)) {
      return { ok: false, expired: true };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, expired: false };
  }
}
