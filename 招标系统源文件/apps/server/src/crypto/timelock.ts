import crypto from 'node:crypto';
import { cfg } from '../config.js';
import { decryptField, encryptField } from './envelope.js';

export class TimelockError extends Error {
  statusCode = 423;
  code = 'TIMELOCK_NOT_REACHED' as const;
  constructor(public openingAt: string) {
    super(`未到开标时间（${openingAt}），封标内容不可解密`);
  }
}

function deriveTimeLockKey(projectId: string, openingAtIso: string): Buffer {
  const kek = crypto.createHash('sha256').update(cfg.KD_MASTER_KEY).digest();
  const info = Buffer.from(`kaido-timelock:${projectId}:${openingAtIso}`, 'utf8');
  const salt = Buffer.from('kaido-v1-timelock-salt', 'utf8');
  return Buffer.from(crypto.hkdfSync('sha256', kek, salt, info, 32));
}

export function encryptTimeLock(plain: string, projectId: string, openingAt: Date): string {
  const iso = openingAt.toISOString();
  const key = deriveTimeLockKey(projectId, iso);
  return encryptField(plain, key, 'aes-256-gcm');
}

export function decryptTimeLock(
  cipher: string,
  projectId: string,
  openingAt: Date,
  now = new Date()
): string {
  if (now.getTime() < openingAt.getTime()) {
    throw new TimelockError(openingAt.toISOString());
  }
  const key = deriveTimeLockKey(projectId, openingAt.toISOString());
  return decryptField(cipher, key);
}
