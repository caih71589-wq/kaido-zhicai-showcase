import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import {
  evalPasswordStrength,
  loginSchema,
  registerSchema,
  validatePhoneByDial,
  validateRealName,
  type RoleCode,
  type WorkspaceOption,
  type WorkspaceType,
} from '@kaido/shared';
import { cfg } from '../../config.js';
import {
  clientCryptoKeys,
  decryptField,
  encryptField,
  generateDek,
  generateTotpSecret,
  hashPassword,
  hashPhone,
  sha256Hex,
  signJwt,
  verifyPassword,
  verifyTotpCode,
  wrapDek,
} from '../../crypto/envelope.js';
import { store, type DbSession, type DbUser } from '../../db/store.js';
import { authenticate, sendError } from '../../auth/guard.js';

const captchaStore = new Map<string, { code: string; exp: number }>();
const smsStore = new Map<string, { code: string; exp: number; tries: number }>();
const pending2faStore = new Map<
  string,
  { userId: string; ws: WorkspaceType | null; orgId: string | null; roles: RoleCode[]; exp: number }
>();

function makeCaptchaSvg(code: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" viewBox="0 0 120 40">
    <rect width="120" height="40" fill="#F8F5ED" stroke="#15120F" stroke-opacity="0.22"/>
    <line x1="8" y1="28" x2="112" y2="12" stroke="#C8321C" stroke-opacity="0.32" stroke-width="1"/>
    <line x1="12" y1="10" x2="108" y2="30" stroke="#15120F" stroke-opacity="0.2" stroke-width="1"/>
    <text x="60" y="27" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="20" font-weight="700" letter-spacing="5" fill="#15120F">${code}</text>
  </svg>`;
}

function resolveUserRolesForWorkspace(
  user: DbUser,
  ws: WorkspaceType | null,
  orgId: string | null,
  workspaces: WorkspaceOption[]
): RoleCode[] {
  const roles: RoleCode[] = [];
  if (ws) {
    const match = workspaces.find((w) => w.ws === ws && (ws === 'expert' || w.orgId === orgId));
    if (match) roles.push(match.role);
  }
  for (const ar of user.adminRoles) roles.push(ar);
  if (user.isQaActor && cfg.enableRootQa) roles.push('ROOT_QA');
  return Array.from(new Set(roles));
}

function issueSessionAndToken(
  user: DbUser,
  ws: WorkspaceType | null,
  orgId: string | null,
  roles: RoleCode[],
  reqIp: string,
  ua: string,
  deviceFp: string,
  trustDevice?: boolean
): { accessToken: string; refreshToken: string; csrfToken: string; session: DbSession } {
  const refreshToken = crypto.randomBytes(32).toString('hex');
  const csrfToken = crypto.randomBytes(16).toString('hex');
  const now = new Date();
  const session: DbSession = {
    id: `ses_${crypto.randomBytes(8).toString('hex')}`,
    userId: user.id,
    familyId: `fam_${crypto.randomBytes(8).toString('hex')}`,
    refreshHash: sha256Hex(refreshToken),
    ws,
    orgId,
    deviceName: ua.includes('Mac')
      ? 'macOS Desktop Browser'
      : ua.includes('Windows')
        ? 'Windows Desktop Browser'
        : 'Web Client',
    deviceFp,
    ip: reqIp,
    city: '南京市',
    trustedUntil: trustDevice ? new Date(now.getTime() + 30 * 86400_000).toISOString() : null,
    lastActiveAt: now.toISOString(),
    revokedAt: null,
    expiresAt: new Date(now.getTime() + 7 * 86400_000).toISOString(),
  };

  if (orgId) {
    const org = store.state.orgs.find((o) => o.id === orgId);
    if (org?.policy.singleSession) {
      for (const s of store.state.sessions) {
        if (s.userId === user.id && !s.revokedAt) s.revokedAt = now.toISOString();
      }
    }
  }

  store.state.sessions.push(session);
  store.save();

  const accessToken = signJwt({
    sub: user.id,
    sid: session.id,
    ws,
    org: orgId,
    roles,
    pv: user.permVersion,
    qa: user.isQaActor && cfg.enableRootQa,
  });

  return { accessToken, refreshToken, csrfToken, session };
}

export async function authRoutes(app: FastifyInstance) {
  app.get('/api/v1/system/time', async () => {
    const now = new Date();
    return {
      iso: now.toISOString(),
      epochMs: now.getTime(),
      displayDate: now.toISOString().slice(0, 10).replace(/-/g, '.'),
      demoMode: cfg.demoMode,
      enableRootQa: cfg.enableRootQa,
    };
  });

  app.get('/api/v1/auth/crypto-key', async () => {
    return clientCryptoKeys.issueChallenge();
  });

  app.get('/api/v1/auth/resolve-tenant', async (req) => {
    const { orgCode, phone } = req.query as { orgCode?: string; phone?: string };
    if (orgCode) {
      const code = orgCode.trim().toUpperCase();
      if (code === 'ROOT00' && cfg.enableRootQa) {
        return { ws: null, orgDisplayName: 'KaiDo 全局灰盒测试' };
      }
      if (code === 'SYS000' && cfg.enableRootQa) {
        return { ws: 'agency', orgDisplayName: '平台三员分立管理后台' };
      }
      const org = store.state.orgs.find((o) => o.code === code && o.status === 'ACTIVE');
      if (org) {
        return {
          ws: org.type === 'BIDDER' ? 'bidder' : 'agency',
          orgDisplayName: org.name,
        };
      }
      return { ws: null, orgDisplayName: null };
    }
    // 仅对明确测试短号返回空间归属提示（不暴露真实生产手机号注册态）
    if (phone && cfg.demoMode) {
      const p = phone.trim();
      if (p === '11111111' || p === '13800000001') return { ws: 'bidder', orgDisplayName: '华信智联科技有限公司' };
      if (p === '22222222' || p === '13800000002') return { ws: 'agency', orgDisplayName: '正衡招标代理有限公司' };
      if (p === '33333333' || p === '13800000003') return { ws: 'expert', orgDisplayName: '综合评标专家库' };
    }
    return { ws: null, orgDisplayName: null };
  });

  app.get('/api/v1/auth/captcha', async () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[crypto.randomInt(chars.length)];
    }
    const captchaId = `cap_${crypto.randomBytes(6).toString('hex')}`;
    captchaStore.set(captchaId, { code, exp: Date.now() + 60_000 });
    return {
      captchaId,
      svg: makeCaptchaSvg(code),
      ...(cfg.demoMode ? { devHint: code } : {}),
    };
  });

  app.post('/api/v1/auth/sms', async (req, reply) => {
    const body = req.body as {
      dialCode?: string;
      phone?: string;
      captchaId?: string;
      captchaCode?: string;
      scene?: string;
    };
    const dialCode = body.dialCode || '+86';
    const phone = (body.phone || '').trim();
    const check = validatePhoneByDial(dialCode, phone, cfg.demoMode);
    if (!check.ok) {
      return sendError(reply, req, 'VALIDATION_FAILED', check.msg || '请输入有效号码');
    }
    if (body.captchaId) {
      const cap = captchaStore.get(body.captchaId);
      if (!cap || cap.exp < Date.now() || cap.code !== (body.captchaCode || '').trim().toUpperCase()) {
        return sendError(reply, req, 'VALIDATION_FAILED', '图形验证码错误或已过期');
      }
      captchaStore.delete(body.captchaId);
    }
    const code = String(crypto.randomInt(100000, 999999));
    smsStore.set(`${dialCode}:${phone}`, { code, exp: Date.now() + 300_000, tries: 5 });
    req.log.info({ phone: `${dialCode}***${phone.slice(-4)}`, scene: body.scene, code }, '[SMS_CONSOLE] Verification code');
    return {
      ok: true,
      ttlSec: 300,
      ...(cfg.SMS_PROVIDER === 'console' ? { devCode: code } : {}),
    };
  });

  app.post('/api/v1/auth/register', async (req, reply) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(reply, req, 'VALIDATION_FAILED', parsed.error.issues[0]?.message);
    }
    const data = parsed.data;
    const phoneCheck = validatePhoneByDial(data.dialCode, data.phone, false);
    if (!phoneCheck.ok) {
      return sendError(reply, req, 'VALIDATION_FAILED', phoneCheck.msg || '请输入有效号码');
    }
    const nameCheck = validateRealName(data.name);
    if (!nameCheck.ok) {
      return sendError(reply, req, 'VALIDATION_FAILED', nameCheck.msg);
    }
    const smsKey = `${data.dialCode}:${data.phone}`;
    const sms = smsStore.get(smsKey);
    if (!sms || sms.exp < Date.now() || (sms.code !== data.smsCode && !(cfg.demoMode && data.smsCode === '123456'))) {
      if (sms) {
        sms.tries -= 1;
        if (sms.tries <= 0) smsStore.delete(smsKey);
      }
      return sendError(reply, req, 'VALIDATION_FAILED', '短信验证码错误或已过期');
    }
    smsStore.delete(smsKey);

    const dec = clientCryptoKeys.decryptAndConsume({
      encryptedPassword: data.encryptedPassword,
      password: data.password,
      keyId: data.keyId,
      nonce: data.nonce,
      timestamp: data.timestamp,
    });
    if (!dec.ok) {
      return sendError(reply, req, 'REPLAY_DETECTED');
    }
    const strength = evalPasswordStrength(dec.plain, { phone: data.phone });
    if (!strength.passed) {
      return sendError(reply, req, 'VALIDATION_FAILED', strength.label || '密码强度不足');
    }

    const pHash = hashPhone(data.dialCode, data.phone);
    if (store.state.users.some((u) => u.phoneHash === pHash && u.status !== 'DELETED')) {
      return sendError(reply, req, 'CONFLICT_PHONE_EXISTS');
    }

    const pwdHash = hashPassword(dec.plain);
    const dek = generateDek();
    const newUser: DbUser = {
      id: `u_${crypto.randomBytes(6).toString('hex')}`,
      dialCode: data.dialCode,
      phonePlain: data.phone,
      phoneHash: pHash,
      phoneEnc: encryptField(data.phone, dek),
      name: data.name.trim(),
      passwordHash: pwdHash,
      passwordHistory: [pwdHash],
      passwordChangedAt: new Date().toISOString(),
      mustChangePassword: false,
      totpSecretEnc: null,
      recoveryCodes: [],
      status: 'ACTIVE',
      failedLoginCount: 0,
      lockedUntil: null,
      deleteRequestedAt: null,
      permVersion: 1,
      isQaActor: false,
      adminRoles: [],
      expertProfile: null,
      createdAt: new Date().toISOString(),
    };
    store.state.users.push(newUser);
    store.save();

    const { accessToken, refreshToken, csrfToken } = issueSessionAndToken(
      newUser,
      null,
      null,
      [],
      req.ip,
      String(req.headers['user-agent'] || ''),
      'web-register'
    );

    reply.setCookie('kd_refresh', refreshToken, {
      httpOnly: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: 7 * 86400,
    });
    reply.setCookie('kd_csrf', csrfToken, {
      httpOnly: false,
      sameSite: 'strict',
      path: '/',
      maxAge: 7 * 86400,
    });

    store.appendAudit({
      orgId: null,
      actorUserId: newUser.id,
      actorName: newUser.name,
      actorWs: null,
      action: 'user.register',
      targetType: 'user',
      targetId: newUser.id,
      ip: req.ip,
      ua: String(req.headers['user-agent'] || ''),
      isQaActor: false,
      detail: { dialCode: data.dialCode },
    });

    return {
      accessToken,
      csrfToken,
      user: store.toUserSummary(newUser),
      workspaces: [],
      activeWorkspace: null,
    };
  });

  app.post('/api/v1/auth/login', async (req, reply) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(reply, req, 'VALIDATION_FAILED', parsed.error.issues[0]?.message);
    }
    const data = parsed.data;
    if (store.state.blockedIps.includes(req.ip)) {
      return sendError(reply, req, 'FORBIDDEN', '当前来源 IP 已被风控熔断');
    }

    let user: DbUser | undefined;
    let preferredOrgId: string | null = null;
    let preferredWs: WorkspaceType | null = null;

    if (data.type === 'employee') {
      const orgCode = (data.orgCode || '').trim().toUpperCase();
      const empNo = (data.employeeNo || '').trim();
      if (orgCode === 'ROOT00' && empNo === 'root') {
        if (!cfg.enableRootQa) return sendError(reply, req, 'AUTH_INVALID_CREDENTIALS');
        user = store.state.users.find((u) => u.id === 'u_root');
      } else if (orgCode === 'SYS000' && empNo === 'root-admin') {
        if (!cfg.enableRootQa) return sendError(reply, req, 'AUTH_INVALID_CREDENTIALS');
        user = store.state.users.find((u) => u.id === 'u_sys_admin');
      } else {
        const org = store.state.orgs.find((o) => o.code === orgCode && o.status === 'ACTIVE');
        if (org) {
          const member = store.state.members.find(
            (m) => m.orgId === org.id && m.employeeNo.toLowerCase() === empNo.toLowerCase() && m.status === 'ACTIVE'
          );
          if (member) {
            user = store.state.users.find((u) => u.id === member.userId);
            preferredOrgId = org.id;
            preferredWs = org.type === 'BIDDER' ? 'bidder' : 'agency';
          }
        }
      }
    } else {
      const phone = (data.phone || '').trim();
      const pHash = hashPhone(data.dialCode, phone);
      user = store.state.users.find((u) => u.phoneHash === pHash);
    }

    if (!user || user.status === 'DELETED') {
      return sendError(reply, req, 'AUTH_INVALID_CREDENTIALS');
    }

    if (user.isQaActor && !cfg.enableRootQa) {
      return sendError(reply, req, 'AUTH_INVALID_CREDENTIALS');
    }

    if (user.status === 'DELETING' && user.deleteRequestedAt) {
      return sendError(
        reply,
        req,
        'ACCOUNT_LOCKED',
        `账户注销冷静期中，如需撤销请联系支持或使用撤销入口`,
        { deleting: true, userId: user.id }
      );
    }

    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now() && data.type !== 'sms') {
      const mins = Math.max(1, Math.ceil((new Date(user.lockedUntil).getTime() - Date.now()) / 60_000));
      return sendError(
        reply,
        req,
        'ACCOUNT_LOCKED',
        `账户已临时锁定，请 ${mins} 分钟后再试或通过短信验证码登录`
      );
    }

    if (data.type === 'sms') {
      const smsKey = `${data.dialCode}:${(data.phone || '').trim()}`;
      const sms = smsStore.get(smsKey);
      if (!sms || sms.exp < Date.now() || (sms.code !== data.smsCode && !(cfg.demoMode && data.smsCode === '123456'))) {
        return sendError(reply, req, 'VALIDATION_FAILED', '短信验证码错误或已过期');
      }
      smsStore.delete(smsKey);
    } else {
      if (user.failedLoginCount >= 3 && data.captchaId) {
        const cap = captchaStore.get(data.captchaId);
        if (!cap || cap.exp < Date.now() || cap.code !== (data.captchaCode || '').trim().toUpperCase()) {
          return sendError(reply, req, 'VALIDATION_FAILED', '图形验证码错误或已过期');
        }
        captchaStore.delete(data.captchaId);
      }
      const dec = clientCryptoKeys.decryptAndConsume({
        encryptedPassword: data.encryptedPassword,
        password: data.password,
        keyId: data.keyId,
        nonce: data.nonce,
        timestamp: data.timestamp,
      });
      if (!dec.ok) {
        return sendError(reply, req, 'REPLAY_DETECTED');
      }
      if (!verifyPassword(dec.plain, user.passwordHash)) {
        user.failedLoginCount += 1;
        if (user.failedLoginCount >= 5) {
          user.lockedUntil = new Date(Date.now() + 15 * 60_000).toISOString();
        }
        store.save();
        store.appendAudit({
          orgId: preferredOrgId,
          actorUserId: user.id,
          actorName: user.name,
          actorWs: preferredWs,
          action: 'auth.login.failed',
          targetType: 'user',
          targetId: user.id,
          ip: req.ip,
          ua: String(req.headers['user-agent'] || ''),
          isQaActor: user.isQaActor,
          detail: { failedLoginCount: user.failedLoginCount, type: data.type },
        });
        return sendError(reply, req, 'AUTH_INVALID_CREDENTIALS', '账号或密码错误', {
          needCaptcha: user.failedLoginCount >= 3,
          remainingAttempts: Math.max(0, 5 - user.failedLoginCount),
        });
      }
    }

    user.failedLoginCount = 0;
    user.lockedUntil = null;
    const workspaces = store.getWorkspacesForUser(user);

    // 单空间账户自动锁定进入；多空间账户仅保留默认或待选；企业员工登录优先锁进所登录企业
    let activeWs: WorkspaceOption | null = null;
    if (preferredWs && preferredOrgId) {
      activeWs = workspaces.find((w) => w.ws === preferredWs && w.orgId === preferredOrgId) ?? null;
    } else if (workspaces.length === 1) {
      activeWs = workspaces[0];
    }

    const roles = resolveUserRolesForWorkspace(
      user,
      activeWs?.ws ?? null,
      activeWs?.orgId ?? null,
      workspaces
    );

    if (user.totpSecretEnc) {
      const trusted = store.state.sessions.some(
        (s) =>
          s.userId === user!.id &&
          !s.revokedAt &&
          s.deviceFp === data.deviceFp &&
          s.trustedUntil &&
          new Date(s.trustedUntil).getTime() > Date.now()
      );
      if (!trusted) {
        const ticket = `tfa_${crypto.randomBytes(12).toString('hex')}`;
        pending2faStore.set(ticket, {
          userId: user.id,
          ws: activeWs?.ws ?? null,
          orgId: activeWs?.orgId ?? null,
          roles,
          exp: Date.now() + 300_000,
        });
        return {
          need2fa: true,
          ticket,
          user: store.toUserSummary(user),
          workspaces,
        };
      }
    }

    const { accessToken, refreshToken, csrfToken } = issueSessionAndToken(
      user,
      activeWs?.ws ?? null,
      activeWs?.orgId ?? null,
      roles,
      req.ip,
      String(req.headers['user-agent'] || ''),
      data.deviceFp,
      data.trustDevice
    );

    reply.setCookie('kd_refresh', refreshToken, {
      httpOnly: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: 7 * 86400,
    });
    reply.setCookie('kd_csrf', csrfToken, {
      httpOnly: false,
      sameSite: 'strict',
      path: '/',
      maxAge: 7 * 86400,
    });

    store.appendAudit({
      orgId: activeWs?.orgId ?? null,
      actorUserId: user.id,
      actorName: user.name,
      actorWs: activeWs?.ws ?? null,
      action: 'auth.login.success',
      targetType: 'user',
      targetId: user.id,
      ip: req.ip,
      ua: String(req.headers['user-agent'] || ''),
      isQaActor: user.isQaActor,
      detail: { type: data.type, ws: activeWs?.ws ?? 'multi_or_none' },
    });

    return {
      accessToken,
      csrfToken,
      user: store.toUserSummary(user),
      workspaces,
      activeWorkspace: activeWs,
      roles,
      mustChangePassword: user.mustChangePassword,
    };
  });

  app.post('/api/v1/auth/2fa/verify', async (req, reply) => {
    const body = req.body as { ticket?: string; code?: string; trustDevice?: boolean; deviceFp?: string };
    const pending = body.ticket ? pending2faStore.get(body.ticket) : undefined;
    if (!pending || pending.exp < Date.now()) {
      return sendError(reply, req, 'AUTH_REQUIRED', '二次验证会话已过期，请重新登录');
    }
    const user = store.state.users.find((u) => u.id === pending.userId);
    if (!user || !user.totpSecretEnc) {
      return sendError(reply, req, 'AUTH_REQUIRED');
    }
    const secret = decryptField(user.totpSecretEnc, crypto.createHash('sha256').update(cfg.KD_MASTER_KEY).digest());
    const code = (body.code || '').trim();
    const totpOk = verifyTotpCode(secret, code);
    const recoveryIdx = user.recoveryCodes.findIndex((h) => h === sha256Hex(code));
    if (!totpOk && recoveryIdx < 0) {
      return sendError(reply, req, 'VALIDATION_FAILED', '动态验证码或恢复码错误');
    }
    if (recoveryIdx >= 0) {
      user.recoveryCodes.splice(recoveryIdx, 1);
      store.save();
    }
    pending2faStore.delete(body.ticket!);

    const workspaces = store.getWorkspacesForUser(user);
    const activeWs =
      workspaces.find((w) => w.ws === pending.ws && (w.ws === 'expert' || w.orgId === pending.orgId)) ?? null;
    const { accessToken, refreshToken, csrfToken } = issueSessionAndToken(
      user,
      pending.ws,
      pending.orgId,
      pending.roles,
      req.ip,
      String(req.headers['user-agent'] || ''),
      body.deviceFp || 'web-2fa',
      body.trustDevice
    );

    reply.setCookie('kd_refresh', refreshToken, {
      httpOnly: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: 7 * 86400,
    });
    reply.setCookie('kd_csrf', csrfToken, {
      httpOnly: false,
      sameSite: 'strict',
      path: '/',
      maxAge: 7 * 86400,
    });

    return {
      accessToken,
      csrfToken,
      user: store.toUserSummary(user),
      workspaces,
      activeWorkspace: activeWs,
      roles: pending.roles,
    };
  });

  app.post('/api/v1/auth/refresh', async (req, reply) => {
    const refreshCookie = req.cookies.kd_refresh;
    const csrfCookie = req.cookies.kd_csrf;
    const csrfHeader = req.headers['x-csrf-token'];
    if (!refreshCookie) {
      return sendError(reply, req, 'AUTH_REQUIRED');
    }
    if (csrfCookie && csrfHeader && csrfCookie !== csrfHeader) {
      return sendError(reply, req, 'FORBIDDEN', 'CSRF 校验失败');
    }

    const hash = sha256Hex(refreshCookie);
    const session = store.state.sessions.find((s) => s.refreshHash === hash);
    if (!session) {
      return sendError(reply, req, 'AUTH_REQUIRED');
    }

    // 检测到旧 Refresh Token 重放：吊销整个会话族
    if (session.revokedAt) {
      const nowIso = new Date().toISOString();
      for (const s of store.state.sessions) {
        if (s.familyId === session.familyId && !s.revokedAt) {
          s.revokedAt = nowIso;
        }
      }
      store.save();
      return sendError(reply, req, 'REPLAY_DETECTED', '检测到异常令牌重放，已吊销全部关联会话');
    }

    if (new Date(session.expiresAt).getTime() < Date.now()) {
      return sendError(reply, req, 'AUTH_REQUIRED');
    }

    const user = store.state.users.find((u) => u.id === session.userId);
    if (!user || user.status !== 'ACTIVE') {
      return sendError(reply, req, 'AUTH_REQUIRED');
    }

    const workspaces = store.getWorkspacesForUser(user);
    const validWs = workspaces.find(
      (w) => w.ws === session.ws && (w.ws === 'expert' || w.orgId === session.orgId)
    );
    const ws = validWs?.ws ?? null;
    const orgId = validWs?.orgId ?? null;
    const roles = resolveUserRolesForWorkspace(user, ws, orgId, workspaces);

    // 轮换：标记旧会话已轮换，签发同 familyId 新会话
    session.revokedAt = new Date().toISOString();
    const newRefresh = crypto.randomBytes(32).toString('hex');
    const newCsrf = crypto.randomBytes(16).toString('hex');
    const nextSession: DbSession = {
      ...session,
      id: `ses_${crypto.randomBytes(8).toString('hex')}`,
      refreshHash: sha256Hex(newRefresh),
      ws,
      orgId,
      lastActiveAt: new Date().toISOString(),
      revokedAt: null,
    };
    store.state.sessions.push(nextSession);
    store.save();

    const accessToken = signJwt({
      sub: user.id,
      sid: nextSession.id,
      ws,
      org: orgId,
      roles,
      pv: user.permVersion,
      qa: user.isQaActor && cfg.enableRootQa,
    });

    reply.setCookie('kd_refresh', newRefresh, {
      httpOnly: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: 7 * 86400,
    });
    reply.setCookie('kd_csrf', newCsrf, {
      httpOnly: false,
      sameSite: 'strict',
      path: '/',
      maxAge: 7 * 86400,
    });

    return {
      accessToken,
      csrfToken: newCsrf,
      user: store.toUserSummary(user),
      workspaces,
      activeWorkspace: validWs ?? null,
      roles,
    };
  });

  app.post('/api/v1/auth/logout', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const session = store.state.sessions.find((s) => s.id === v.sessionId);
    if (session) session.revokedAt = new Date().toISOString();
    store.save();
    reply.clearCookie('kd_refresh', { path: '/api/v1/auth' });
    reply.clearCookie('kd_csrf', { path: '/' });
    return { ok: true };
  });

  app.post('/api/v1/auth/switch-workspace', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const body = req.body as { ws: WorkspaceType; orgId?: string | null };
    const user = store.state.users.find((u) => u.id === v.userId);
    if (!user) return sendError(reply, req, 'AUTH_REQUIRED');

    const workspaces = store.getWorkspacesForUser(user);
    const target = workspaces.find(
      (w) => w.ws === body.ws && (body.ws === 'expert' || !body.orgId || w.orgId === body.orgId)
    );
    if (!target) {
      return sendError(reply, req, 'FORBIDDEN', '您尚未获得目标工作台的访问权限');
    }

    const session = store.state.sessions.find((s) => s.id === v.sessionId);
    if (session) {
      session.ws = target.ws;
      session.orgId = target.orgId;
    }
    store.save();

    const roles = resolveUserRolesForWorkspace(user, target.ws, target.orgId, workspaces);
    const accessToken = signJwt({
      sub: user.id,
      sid: v.sessionId,
      ws: target.ws,
      org: target.orgId,
      roles,
      pv: user.permVersion,
      qa: user.isQaActor && cfg.enableRootQa,
    });

    return {
      accessToken,
      activeWorkspace: target,
      roles,
      workspaces,
    };
  });

  app.post('/api/v1/auth/forgot', async (req, reply) => {
    const body = req.body as {
      dialCode?: string;
      phone?: string;
      smsCode?: string;
      encryptedNewPassword?: string;
      newPassword?: string;
      keyId?: string;
      nonce?: string;
      timestamp?: number;
    };
    const dialCode = body.dialCode || '+86';
    const phone = (body.phone || '').trim();
    const smsKey = `${dialCode}:${phone}`;
    const sms = smsStore.get(smsKey);
    if (!sms || sms.exp < Date.now() || (sms.code !== body.smsCode && !(cfg.demoMode && body.smsCode === '123456'))) {
      return sendError(reply, req, 'VALIDATION_FAILED', '短信验证码错误或已过期');
    }
    smsStore.delete(smsKey);

    const dec = clientCryptoKeys.decryptAndConsume({
      encryptedPassword: body.encryptedNewPassword,
      password: body.newPassword,
      keyId: body.keyId,
      nonce: body.nonce,
      timestamp: body.timestamp,
    });
    if (!dec.ok) return sendError(reply, req, 'REPLAY_DETECTED');
    const strength = evalPasswordStrength(dec.plain, { phone });
    if (!strength.passed) return sendError(reply, req, 'VALIDATION_FAILED', strength.label);

    const user = store.state.users.find((u) => u.phoneHash === hashPhone(dialCode, phone));
    if (!user) return sendError(reply, req, 'NOT_FOUND', '未找到对应账户');

    const newHash = hashPassword(dec.plain);
    user.passwordHash = newHash;
    user.passwordHistory = [newHash, ...user.passwordHistory].slice(0, 5);
    user.passwordChangedAt = new Date().toISOString();
    user.mustChangePassword = false;
    user.permVersion += 1;
    for (const s of store.state.sessions) {
      if (s.userId === user.id && !s.revokedAt) s.revokedAt = new Date().toISOString();
    }
    store.save();
    return { ok: true, message: '密码已重置，请使用新密码登录' };
  });

  /* ===== 个人中心 /me ===== */
  app.get('/api/v1/me', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const user = store.state.users.find((u) => u.id === v.userId);
    if (!user) return sendError(reply, req, 'AUTH_REQUIRED');
    const workspaces = store.getWorkspacesForUser(user);
    const activeWorkspace =
      workspaces.find((w) => w.ws === v.ws && (w.ws === 'expert' || w.orgId === v.orgId)) ?? null;
    const activeOrg = v.orgId ? store.state.orgs.find((o) => o.id === v.orgId) : null;
    return {
      user: store.toUserSummary(user),
      workspaces,
      activeWorkspace,
      roles: v.roles,
      orgPolicy: activeOrg?.policy ?? null,
    };
  });

  app.patch('/api/v1/me/profile', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const { name } = req.body as { name?: string };
    const user = store.state.users.find((u) => u.id === v.userId);
    if (!user) return sendError(reply, req, 'AUTH_REQUIRED');
    if (name) {
      const check = validateRealName(name);
      if (!check.ok) return sendError(reply, req, 'VALIDATION_FAILED', check.msg);
      user.name = name.trim();
      store.save();
    }
    return { user: store.toUserSummary(user) };
  });

  app.patch('/api/v1/me/password', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const body = req.body as {
      oldPassword?: string;
      newPassword?: string;
      encryptedOldPassword?: string;
      encryptedNewPassword?: string;
      keyId?: string;
      nonce?: string;
      timestamp?: number;
    };
    const user = store.state.users.find((u) => u.id === v.userId);
    if (!user) return sendError(reply, req, 'AUTH_REQUIRED');

    const oldPlain = body.oldPassword || '';
    if (!verifyPassword(oldPlain, user.passwordHash)) {
      return sendError(reply, req, 'VALIDATION_FAILED', '原密码不正确');
    }
    const dec = clientCryptoKeys.decryptAndConsume({
      encryptedPassword: body.encryptedNewPassword,
      password: body.newPassword,
      keyId: body.keyId,
      nonce: body.nonce,
      timestamp: body.timestamp,
    });
    if (!dec.ok) return sendError(reply, req, 'REPLAY_DETECTED');
    const strength = evalPasswordStrength(dec.plain, { phone: user.phonePlain });
    if (!strength.passed) return sendError(reply, req, 'VALIDATION_FAILED', strength.label);

    for (const prevHash of user.passwordHistory.slice(0, 5)) {
      if (verifyPassword(dec.plain, prevHash)) {
        return sendError(reply, req, 'VALIDATION_FAILED', '新密码不得与最近 5 次使用过的密码重复');
      }
    }

    const nextHash = hashPassword(dec.plain);
    user.passwordHash = nextHash;
    user.passwordHistory = [nextHash, ...user.passwordHistory].slice(0, 5);
    user.passwordChangedAt = new Date().toISOString();
    user.mustChangePassword = false;
    // 吊销除当前会话外的所有会话
    const nowIso = new Date().toISOString();
    for (const s of store.state.sessions) {
      if (s.userId === user.id && s.id !== v.sessionId && !s.revokedAt) {
        s.revokedAt = nowIso;
      }
    }
    store.save();

    store.appendAudit({
      orgId: v.orgId,
      actorUserId: user.id,
      actorName: user.name,
      actorWs: v.ws,
      action: 'user.password.change',
      targetType: 'user',
      targetId: user.id,
      ip: req.ip,
      ua: String(req.headers['user-agent'] || ''),
      isQaActor: v.isQaActor,
      detail: { kickedOtherSessions: true },
    });

    return { ok: true, message: '密码修改成功，其余设备已强制下线' };
  });

  app.post('/api/v1/me/2fa/setup', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const user = store.state.users.find((u) => u.id === v.userId);
    if (!user) return sendError(reply, req, 'AUTH_REQUIRED');
    const secret = generateTotpSecret();
    const otpauthUrl = `otpauth://totp/KaiDo:${encodeURIComponent(user.name)}?secret=${secret}&issuer=KaiDo`;
    return { secret, otpauthUrl };
  });

  app.post('/api/v1/me/2fa/enable', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const { secret, code } = req.body as { secret?: string; code?: string };
    const user = store.state.users.find((u) => u.id === v.userId);
    if (!user || !secret || !code) return sendError(reply, req, 'VALIDATION_FAILED');
    if (!verifyTotpCode(secret, code)) {
      return sendError(reply, req, 'VALIDATION_FAILED', '动态验证码不正确');
    }
    const kek = crypto.createHash('sha256').update(cfg.KD_MASTER_KEY).digest();
    user.totpSecretEnc = encryptField(secret, kek);
    const plainCodes = Array.from({ length: 10 }, () => crypto.randomBytes(4).toString('hex').toUpperCase());
    user.recoveryCodes = plainCodes.map((c) => sha256Hex(c));
    store.save();
    return { ok: true, recoveryCodes: plainCodes };
  });

  app.post('/api/v1/me/2fa/disable', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const user = store.state.users.find((u) => u.id === v.userId);
    if (!user) return sendError(reply, req, 'AUTH_REQUIRED');
    user.totpSecretEnc = null;
    user.recoveryCodes = [];
    store.save();
    return { ok: true };
  });

  app.get('/api/v1/me/sessions', { preHandler: [authenticate] }, async (req) => {
    const v = req.viewer!;
    return {
      sessions: store.state.sessions
        .filter((s) => s.userId === v.userId && !s.revokedAt)
        .map((s) => ({
          id: s.id,
          deviceName: s.deviceName,
          ip: s.ip.replace(/(\d+\.\d+)\.\d+\.\d+/, '$1.*.*'),
          city: s.city,
          lastActiveAt: s.lastActiveAt,
          current: s.id === v.sessionId,
        })),
    };
  });

  app.delete('/api/v1/me/sessions/:id', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const { id } = req.params as { id: string };
    const s = store.state.sessions.find((x) => x.id === id && x.userId === v.userId);
    if (!s) return sendError(reply, req, 'NOT_FOUND');
    s.revokedAt = new Date().toISOString();
    store.save();
    return { ok: true };
  });

  app.post('/api/v1/me/expert-apply', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const body = req.body as { specialties?: string[]; workUnit?: string; certNo?: string };
    const user = store.state.users.find((u) => u.id === v.userId);
    if (!user) return sendError(reply, req, 'AUTH_REQUIRED');
    if (!body.workUnit || !body.certNo) {
      return sendError(reply, req, 'VALIDATION_FAILED', '请完整填写工作单位与专家证书编号');
    }
    user.expertProfile = {
      specialties: body.specialties?.length ? body.specialties : ['智慧城市', '信息化工程'],
      workUnit: body.workUnit.trim(),
      certNo: body.certNo.trim(),
      status: cfg.demoMode ? 'ACTIVE' : 'PENDING',
    };
    store.save();
    return { ok: true, expertProfile: user.expertProfile, workspaces: store.getWorkspacesForUser(user) };
  });

  app.post('/api/v1/me/delete', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const { confirmText } = req.body as { confirmText?: string };
    const user = store.state.users.find((u) => u.id === v.userId);
    if (!user) return sendError(reply, req, 'AUTH_REQUIRED');

    // 前置检查
    const soloAdminOrgs = store.state.members
      .filter((m) => m.userId === user.id && m.status === 'ACTIVE' && (m.role === 'B_ADMIN' || m.role === 'A_ADMIN'))
      .filter(
        (m) =>
          store.state.members.filter(
            (other) => other.orgId === m.orgId && other.status === 'ACTIVE' && (other.role === 'B_ADMIN' || other.role === 'A_ADMIN')
          ).length <= 1
      );
    const activeReviews = store.state.reviewAssignments.filter(
      (a) => a.expertUserId === user.id && a.status !== 'SEALED'
    );
    const checks = {
      notSoleAdmin: soloAdminOrgs.length === 0,
      noActiveReviews: activeReviews.length === 0,
      noPendingApprovals: true,
    };

    if (confirmText !== '确认注销') {
      return { ok: false, checks, message: '请输入“确认注销”完成前置校验' };
    }
    if (!checks.notSoleAdmin || !checks.noActiveReviews) {
      return sendError(reply, req, 'VALIDATION_FAILED', '存在未移交的企业唯一管理员身份或进行中评审任务', { checks });
    }
    user.status = 'DELETING';
    user.deleteRequestedAt = new Date().toISOString();
    for (const s of store.state.sessions) {
      if (s.userId === user.id && !s.revokedAt) s.revokedAt = new Date().toISOString();
    }
    store.save();
    return { ok: true, checks, coolingDays: 15, message: '已进入 15 天注销冷静期，期间可随时撤销' };
  });

  app.post('/api/v1/me/delete/cancel', async (req, reply) => {
    const { dialCode = '+86', phone } = req.body as { dialCode?: string; phone?: string };
    if (!phone) return sendError(reply, req, 'VALIDATION_FAILED');
    const user = store.state.users.find((u) => u.phoneHash === hashPhone(dialCode, phone));
    if (!user || user.status !== 'DELETING') return sendError(reply, req, 'NOT_FOUND');
    user.status = 'ACTIVE';
    user.deleteRequestedAt = null;
    store.save();
    return { ok: true, message: '已撤销注销申请，账户恢复正常' };
  });

  app.get('/api/v1/me/notifications', { preHandler: [authenticate] }, async (req) => {
    const v = req.viewer!;
    return {
      items: store.state.notifications.filter((n) => n.userId === v.userId),
    };
  });

  app.post('/api/v1/me/notifications/:id/read', { preHandler: [authenticate] }, async (req) => {
    const v = req.viewer!;
    const { id } = req.params as { id: string };
    const n = store.state.notifications.find((x) => x.id === id && x.userId === v.userId);
    if (n) {
      n.read = true;
      store.save();
    }
    return { ok: true };
  });
}
