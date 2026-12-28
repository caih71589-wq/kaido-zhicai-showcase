import type { ApiErrorBody, ErrorCode } from '@kaido/shared';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode | string,
    message: string,
    public requestId?: string,
    public details?: Record<string, unknown>
  ) {
    super(message);
  }
}

let accessTokenMem: string | null = null;
let csrfTokenMem: string | null = null;
let refreshingPromise: Promise<boolean> | null = null;
let onAuthLostCallback: (() => void) | null = null;

export function setAccessToken(token: string | null, csrf?: string | null) {
  accessTokenMem = token;
  if (csrf !== undefined) csrfTokenMem = csrf;
}

export function getAccessToken(): string | null {
  return accessTokenMem;
}

export function setOnAuthLost(cb: () => void) {
  onAuthLostCallback = cb;
}

function readCsrfCookie(): string | null {
  if (csrfTokenMem) return csrfTokenMem;
  const match = document.cookie.match(/(?:^|;\s*)kd_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function silentRefresh(): Promise<boolean> {
  if (refreshingPromise) return refreshingPromise;
  refreshingPromise = (async () => {
    try {
      const csrf = readCsrfCookie();
      const res = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
        body: '{}',
      });
      if (!res.ok) return false;
      const data = await res.json();
      setAccessToken(data.accessToken, data.csrfToken);
      return true;
    } catch {
      return false;
    } finally {
      refreshingPromise = null;
    }
  })();
  return refreshingPromise;
}

export async function apiFetch<T = unknown>(
  path: string,
  opts: RequestInit & { skipAuthRefresh?: boolean } = {}
): Promise<T> {
  const { skipAuthRefresh, headers: extraHeaders, body, ...rest } = opts;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(extraHeaders as Record<string, string> | undefined),
  };
  if (accessTokenMem) {
    headers.Authorization = `Bearer ${accessTokenMem}`;
  }
  const csrf = readCsrfCookie();
  if (csrf) headers['X-CSRF-Token'] = csrf;

  const res = await fetch(`/api/v1${path}`, {
    ...rest,
    body,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && !skipAuthRefresh) {
    let errBody: Partial<ApiErrorBody> = {};
    try {
      errBody = await res.clone().json();
    } catch {
      // ignore
    }
    if (errBody.code === 'AUTH_TOKEN_EXPIRED' || errBody.code === 'AUTH_PERM_CHANGED') {
      const ok = await silentRefresh();
      if (ok) {
        return apiFetch<T>(path, { ...opts, skipAuthRefresh: true });
      }
      setAccessToken(null);
      onAuthLostCallback?.();
    }
  }

  if (!res.ok) {
    let errBody: Partial<ApiErrorBody> = {};
    try {
      errBody = await res.json();
    } catch {
      // ignore
    }
    throw new ApiError(
      res.status,
      errBody.code || 'VALIDATION_FAILED',
      errBody.message || `请求失败 (${res.status})`,
      errBody.requestId,
      errBody.details
    );
  }

  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.blob()) as unknown as T;
}

export interface StreamDoneMeta {
  citations?: Array<{ page: number; anchor?: string; label?: string }>;
  masked?: number;
  fallback?: boolean;
  model?: string;
  latencyMs?: number;
}

export async function streamPost(
  path: string,
  body: Record<string, unknown>,
  onDelta: (chunk: string) => void,
  onDone?: (meta: StreamDoneMeta) => void,
  signal?: AbortSignal
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (accessTokenMem) headers.Authorization = `Bearer ${accessTokenMem}`;
  const res = await fetch(`/api/v1${path}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    credentials: 'include',
    signal,
  });
  if (!res.ok || !res.body) {
    throw new ApiError(res.status, 'AI_UPSTREAM_ERROR', '流式请求失败');
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let currentEvent = 'delta';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('event:')) {
        currentEvent = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        const jsonStr = line.slice(5).trim();
        try {
          const payload = JSON.parse(jsonStr);
          if (currentEvent === 'delta' && payload.t) onDelta(payload.t);
          else if (currentEvent === 'done') onDone?.(payload);
          else if (currentEvent === 'error') {
            throw new ApiError(502, payload.code || 'AI_UPSTREAM_ERROR', payload.message || 'AI 生成失败');
          }
        } catch (err) {
          if (err instanceof ApiError) throw err;
        }
      }
    }
  }
}

/* ===== 客户端 RSA-OAEP-256 密码加密封装（防明文传输与重放）===== */
function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem.replace(/-----BEGIN PUBLIC KEY-----|-----END PUBLIC KEY-----|\s+/g, '');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export async function encryptPasswordPayload(plainPassword: string): Promise<{
  encryptedPassword?: string;
  password?: string;
  keyId?: string;
  nonce?: string;
  timestamp?: number;
}> {
  try {
    const keyInfo = await apiFetch<{
      keyId: string;
      publicKeyPem: string;
      nonce: string;
      serverTime: number;
    }>('/auth/crypto-key', { skipAuthRefresh: true });

    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const pubKey = await crypto.subtle.importKey(
        'spki',
        pemToArrayBuffer(keyInfo.publicKeyPem),
        { name: 'RSA-OAEP', hash: 'SHA-256' },
        false,
        ['encrypt']
      );
      const data = new TextEncoder().encode(
        JSON.stringify({ password: plainPassword, nonce: keyInfo.nonce })
      );
      const encrypted = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, pubKey, data);
      return {
        encryptedPassword: arrayBufferToBase64(encrypted),
        keyId: keyInfo.keyId,
        nonce: keyInfo.nonce,
        timestamp: keyInfo.serverTime,
      };
    }
  } catch {
    // 非 HTTPS 局域网测试环境无 crypto.subtle 时安全降级
  }
  return { password: plainPassword };
}
