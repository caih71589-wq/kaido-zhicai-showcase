import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import {
  isValidUSCC,
  memberCreateSchema,
  orgApplySchema,
  orgSecurityPolicySchema,
  PERMS,
  ROLE_LABELS,
  type RoleCode,
} from '@kaido/shared';
import { cfg } from '../../config.js';
import {
  encryptField,
  generateDek,
  hashPassword,
  hashPhone,
  hashUscc,
  maskPhone,
  wrapDek,
} from '../../crypto/envelope.js';
import { DEFAULT_ORG_POLICY, store, type DbOrg, type DbOrgMember, type DbUser } from '../../db/store.js';
import { authenticate, requirePerm, sendError } from '../../auth/guard.js';

function randomOrgCode(name: string): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let prefix = '';
  for (let i = 0; i < 4; i++) {
    prefix += letters[crypto.randomInt(letters.length)];
  }
  const num = String(crypto.randomInt(10, 99));
  const candidate = `${prefix}${num}`;
  return store.state.orgs.some((o) => o.code === candidate) ? randomOrgCode(name) : candidate;
}

export async function orgsRoutes(app: FastifyInstance) {
  app.post('/api/v1/orgs/ocr-license', { preHandler: [authenticate] }, async (req) => {
    const body = (req.body || {}) as { fileName?: string };
    return {
      ok: true,
      model: cfg.QWEN_API_KEY ? cfg.QWEN_MODEL_VL : `${cfg.QWEN_MODEL_VL} (离线识别示例)`,
      fields: {
        name: body.fileName?.includes('代理') ? '华东智衡招标代理有限公司' : '江苏云盾智能科技有限公司',
        uscc: '91320100MA2K7P810G',
        legalRep: '林致远',
        address: '江苏省南京市建邺区江东中路 319 号 18 层',
        establishedDate: '2018-06-18',
      },
    };
  });

  app.post('/api/v1/orgs/apply', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    const parsed = orgApplySchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(reply, req, 'VALIDATION_FAILED', parsed.error.issues[0]?.message);
    }
    const data = parsed.data;
    const uscc = data.uscc.trim().toUpperCase();
    if (!isValidUSCC(uscc)) {
      return sendError(reply, req, 'VALIDATION_FAILED', '统一社会信用代码校验位不正确');
    }
    const uHash = hashUscc(uscc);
    if (store.state.orgs.some((o) => o.usccHash === uHash && o.status !== 'REJECTED')) {
      return sendError(reply, req, 'CONFLICT_USCC_EXISTS');
    }

    const dek = generateDek();
    const org: DbOrg = {
      id: `org_${crypto.randomBytes(6).toString('hex')}`,
      type: data.type,
      code: randomOrgCode(data.name),
      name: data.name.trim(),
      usccPlain: uscc,
      usccEnc: encryptField(uscc, dek),
      usccHash: uHash,
      legalRep: data.legalRep.trim(),
      address: data.address.trim(),
      status: cfg.demoMode ? 'ACTIVE' : 'PENDING',
      dekEnc: wrapDek(dek),
      keyVersion: 1,
      policy: { ...DEFAULT_ORG_POLICY },
      aiTokenUsedToday: 0,
      createdAt: new Date().toISOString(),
    };
    store.state.orgs.push(org);

    const adminRole: RoleCode = data.type === 'BIDDER' ? 'B_ADMIN' : 'A_ADMIN';
    store.state.members.push({
      id: `m_${crypto.randomBytes(6).toString('hex')}`,
      orgId: org.id,
      userId: v.userId,
      employeeNo: `${org.code}-001`,
      role: adminRole,
      department: '管理中心',
      status: 'ACTIVE',
      joinedAt: new Date().toISOString(),
    });
    store.save();

    const user = store.state.users.find((u) => u.id === v.userId)!;
    store.appendAudit({
      orgId: org.id,
      actorUserId: user.id,
      actorName: user.name,
      actorWs: data.type === 'BIDDER' ? 'bidder' : 'agency',
      action: 'org.apply.created',
      targetType: 'org',
      targetId: org.id,
      ip: req.ip,
      ua: String(req.headers['user-agent'] || ''),
      isQaActor: v.isQaActor,
      detail: { orgCode: org.code, type: org.type, status: org.status },
    });

    return {
      ok: true,
      org: {
        id: org.id,
        code: org.code,
        name: org.name,
        type: org.type,
        status: org.status,
      },
      workspaces: store.getWorkspacesForUser(user),
    };
  });

  app.get('/api/v1/org/profile', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    if (!v.orgId) return sendError(reply, req, 'FORBIDDEN');
    const org = store.state.orgs.find((o) => o.id === v.orgId);
    if (!org) return sendError(reply, req, 'NOT_FOUND');
    return {
      org: {
        id: org.id,
        type: org.type,
        code: org.code,
        name: org.name,
        uscc: org.usccPlain,
        legalRep: org.legalRep,
        address: org.address,
        status: org.status,
        keyVersion: org.keyVersion,
        aiTokenUsedToday: org.aiTokenUsedToday,
        aiTokenQuotaDaily: org.policy.aiTokenQuotaDaily,
        createdAt: org.createdAt,
      },
    };
  });

  app.get(
    '/api/v1/org/members',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_MEMBER_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      if (!v.orgId) return sendError(reply, req, 'FORBIDDEN');
      const { q = '', status = '', role = '' } = req.query as Record<string, string>;
      const list = store.state.members
        .filter((m) => m.orgId === v.orgId)
        .map((m) => {
          const u = store.state.users.find((x) => x.id === m.userId);
          return {
            id: m.id,
            userId: m.userId,
            employeeNo: m.employeeNo,
            name: u?.name ?? '未知员工',
            phoneMasked: u ? maskPhone(u.phonePlain) : '-',
            department: m.department,
            role: m.role,
            roleLabel: ROLE_LABELS[m.role] ?? m.role,
            status: m.status,
            totpEnabled: Boolean(u?.totpSecretEnc),
            joinedAt: m.joinedAt,
            lastLoginAt: m.lastLoginAt ?? m.joinedAt,
            isSelf: m.userId === v.userId,
          };
        })
        .filter((item) => {
          if (status && item.status !== status) return false;
          if (role && item.role !== role) return false;
          if (q) {
            const kw = q.toLowerCase();
            return (
              item.name.toLowerCase().includes(kw) ||
              item.employeeNo.toLowerCase().includes(kw) ||
              item.department.toLowerCase().includes(kw)
            );
          }
          return true;
        });

      return { members: list, total: list.length };
    }
  );

  app.post(
    '/api/v1/org/members',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_MEMBER_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      if (!v.orgId) return sendError(reply, req, 'FORBIDDEN');
      const parsed = memberCreateSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(reply, req, 'VALIDATION_FAILED', parsed.error.issues[0]?.message);
      }
      const data = parsed.data;
      if (store.state.members.some((m) => m.orgId === v.orgId && m.employeeNo === data.employeeNo)) {
        return sendError(reply, req, 'VALIDATION_FAILED', '该工号在本企业已存在');
      }

      const initialPassword = `Kd#${crypto.randomBytes(4).toString('hex')}9A`;
      const pHash = hashPhone(data.dialCode, data.phone);
      let user = store.state.users.find((u) => u.phoneHash === pHash);
      if (!user) {
        const pwdHash = hashPassword(initialPassword);
        user = {
          id: `u_${crypto.randomBytes(6).toString('hex')}`,
          dialCode: data.dialCode,
          phonePlain: data.phone,
          phoneHash: pHash,
          phoneEnc: encryptField(data.phone, generateDek()),
          name: data.name.trim(),
          passwordHash: pwdHash,
          passwordHistory: [pwdHash],
          passwordChangedAt: new Date().toISOString(),
          mustChangePassword: true,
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
        store.state.users.push(user);
      }

      const member: DbOrgMember = {
        id: `m_${crypto.randomBytes(6).toString('hex')}`,
        orgId: v.orgId,
        userId: user.id,
        employeeNo: data.employeeNo.trim(),
        role: data.role as RoleCode,
        department: data.department.trim(),
        status: 'ACTIVE',
        joinedAt: new Date().toISOString(),
      };
      store.state.members.push(member);
      store.save();

      const actor = store.state.users.find((u) => u.id === v.userId);
      store.appendAudit({
        orgId: v.orgId,
        actorUserId: v.userId,
        actorName: actor?.name ?? '管理员',
        actorWs: v.ws,
        action: 'org.member.create',
        targetType: 'org_member',
        targetId: member.id,
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        detail: { employeeNo: member.employeeNo, role: member.role },
      });

      return { ok: true, member, initialPassword };
    }
  );

  app.post(
    '/api/v1/org/members/import',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_MEMBER_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      if (!v.orgId) return sendError(reply, req, 'FORBIDDEN');
      const { rows = [] } = req.body as {
        rows?: Array<{ employeeNo: string; name: string; phone: string; department?: string; role: string }>;
      };
      let created = 0;
      const errors: Array<{ row: number; reason: string }> = [];
      rows.forEach((r, idx) => {
        if (!r.employeeNo || !r.name || !r.phone || !r.role) {
          errors.push({ row: idx + 1, reason: '工号/姓名/手机号/角色不可为空' });
          return;
        }
        if (store.state.members.some((m) => m.orgId === v.orgId && m.employeeNo === r.employeeNo)) {
          errors.push({ row: idx + 1, reason: `工号 ${r.employeeNo} 重复` });
          return;
        }
        const pHash = hashPhone('+86', r.phone);
        let u: DbUser | undefined = store.state.users.find((x) => x.phoneHash === pHash);
        if (!u) {
          const pwdHash = hashPassword('Kaido@2026');
          u = {
            id: `u_${crypto.randomBytes(6).toString('hex')}`,
            dialCode: '+86',
            phonePlain: r.phone,
            phoneHash: pHash,
            phoneEnc: encryptField(r.phone, generateDek()),
            name: r.name,
            passwordHash: pwdHash,
            passwordHistory: [pwdHash],
            passwordChangedAt: new Date().toISOString(),
            mustChangePassword: true,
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
          store.state.users.push(u);
        }
        store.state.members.push({
          id: `m_${crypto.randomBytes(6).toString('hex')}`,
          orgId: v.orgId!,
          userId: u.id,
          employeeNo: r.employeeNo,
          role: r.role as RoleCode,
          department: r.department || '业务部',
          status: 'ACTIVE',
          joinedAt: new Date().toISOString(),
        });
        created += 1;
      });
      store.save();
      return { ok: true, created, errors };
    }
  );

  app.patch(
    '/api/v1/org/members/:id',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_MEMBER_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const body = req.body as { role?: RoleCode; department?: string; status?: 'ACTIVE' | 'DISABLED'; reason?: string };
      const member = store.state.members.find((m) => m.id === id && m.orgId === v.orgId);
      if (!member) return sendError(reply, req, 'NOT_FOUND');
      if (member.userId === v.userId && body.status === 'DISABLED') {
        return sendError(reply, req, 'VALIDATION_FAILED', '管理员不可禁用自己的账户');
      }
      const user = store.state.users.find((u) => u.id === member.userId);
      if (body.role && body.role !== member.role) {
        member.role = body.role;
        if (user) user.permVersion += 1;
      }
      if (body.department) member.department = body.department;
      if (body.status && body.status !== member.status) {
        member.status = body.status;
        if (body.status === 'DISABLED' && user) {
          user.permVersion += 1;
          const nowIso = new Date().toISOString();
          for (const s of store.state.sessions) {
            if (s.userId === user.id && !s.revokedAt) s.revokedAt = nowIso;
          }
        }
      }
      store.save();

      const actor = store.state.users.find((u) => u.id === v.userId);
      store.appendAudit({
        orgId: v.orgId,
        actorUserId: v.userId,
        actorName: actor?.name ?? '管理员',
        actorWs: v.ws,
        action: body.status === 'DISABLED' ? 'org.member.disable' : 'org.member.role_change',
        targetType: 'org_member',
        targetId: member.id,
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        detail: { role: member.role, status: member.status, reason: body.reason },
      });

      return { ok: true, member };
    }
  );

  app.post(
    '/api/v1/org/members/:id/kick',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_MEMBER_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const member = store.state.members.find((m) => m.id === id && m.orgId === v.orgId);
      if (!member) return sendError(reply, req, 'NOT_FOUND');
      const nowIso = new Date().toISOString();
      for (const s of store.state.sessions) {
        if (s.userId === member.userId && !s.revokedAt) s.revokedAt = nowIso;
      }
      store.save();
      return { ok: true, message: '已强制下线该员工全部会话' };
    }
  );

  app.post(
    '/api/v1/org/members/:id/reset-password',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_MEMBER_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const member = store.state.members.find((m) => m.id === id && m.orgId === v.orgId);
      if (!member) return sendError(reply, req, 'NOT_FOUND');
      const user = store.state.users.find((u) => u.id === member.userId);
      if (!user) return sendError(reply, req, 'NOT_FOUND');
      const tempPassword = `Kd#${crypto.randomBytes(4).toString('hex')}8B`;
      user.passwordHash = hashPassword(tempPassword);
      user.mustChangePassword = true;
      user.permVersion += 1;
      for (const s of store.state.sessions) {
        if (s.userId === user.id && !s.revokedAt) s.revokedAt = new Date().toISOString();
      }
      store.save();
      return { ok: true, tempPassword };
    }
  );

  app.post(
    '/api/v1/org/members/:id/handover',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_MEMBER_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const { targetMemberId } = req.body as { targetMemberId?: string };
      const source = store.state.members.find((m) => m.id === id && m.orgId === v.orgId);
      const target = store.state.members.find((m) => m.id === targetMemberId && m.orgId === v.orgId);
      if (!source || !target) return sendError(reply, req, 'NOT_FOUND', '请选择有效的交接接收人');
      const targetUser = store.state.users.find((u) => u.id === target.userId);
      let transferred = 0;
      for (const bid of store.state.bidProjects) {
        if (bid.orgId !== v.orgId) continue;
        for (const sec of bid.sections) {
          if (sec.assigneeId === source.userId) {
            sec.assigneeId = target.userId;
            sec.assigneeName = targetUser?.name ?? '接收人';
            transferred += 1;
          }
        }
      }
      store.save();
      return { ok: true, transferredSections: transferred };
    }
  );

  app.delete(
    '/api/v1/org/members/:id',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_MEMBER_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const idx = store.state.members.findIndex((m) => m.id === id && m.orgId === v.orgId);
      if (idx < 0) return sendError(reply, req, 'NOT_FOUND');
      const member = store.state.members[idx];
      if (member.userId === v.userId) {
        return sendError(reply, req, 'VALIDATION_FAILED', '管理员不可移出自己');
      }
      const isAdmin = member.role === 'B_ADMIN' || member.role === 'A_ADMIN';
      if (isAdmin) {
        const remainingAdmins = store.state.members.filter(
          (m) => m.orgId === v.orgId && m.id !== member.id && m.status === 'ACTIVE' && (m.role === 'B_ADMIN' || m.role === 'A_ADMIN')
        );
        if (remainingAdmins.length < 1) {
          return sendError(reply, req, 'VALIDATION_FAILED', '企业至少须保留 1 名有效管理员');
        }
      }
      const u = store.state.users.find((x) => x.id === member.userId);
      if (u) u.permVersion += 1;
      store.state.members.splice(idx, 1);
      store.save();
      return { ok: true };
    }
  );

  app.get(
    '/api/v1/org/security-policy',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_POLICY_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const org = store.state.orgs.find((o) => o.id === v.orgId);
      if (!org) return sendError(reply, req, 'NOT_FOUND');
      return {
        policy: org.policy,
        aiTokenUsedToday: org.aiTokenUsedToday,
        cipher: cfg.KD_CIPHER,
        keyVersion: org.keyVersion,
      };
    }
  );

  app.put(
    '/api/v1/org/security-policy',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_POLICY_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const org = store.state.orgs.find((o) => o.id === v.orgId);
      if (!org) return sendError(reply, req, 'NOT_FOUND');
      const parsed = orgSecurityPolicySchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(reply, req, 'VALIDATION_FAILED', parsed.error.issues[0]?.message);
      }
      org.policy = parsed.data;
      store.save();
      const actor = store.state.users.find((u) => u.id === v.userId);
      store.appendAudit({
        orgId: v.orgId,
        actorUserId: v.userId,
        actorName: actor?.name ?? '管理员',
        actorWs: v.ws,
        action: 'org.policy.update',
        targetType: 'org',
        targetId: org.id,
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        detail: { aiOutboundPolicy: org.policy.aiOutboundPolicy, watermarkEnabled: org.policy.watermarkEnabled },
      });
      return { ok: true, policy: org.policy };
    }
  );

  app.get(
    '/api/v1/org/audit',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_AUDIT_READ)] },
    async (req, reply) => {
      const v = req.viewer!;
      if (!v.orgId) return sendError(reply, req, 'FORBIDDEN');
      const { action = '' } = req.query as { action?: string };
      const logs = store.listAudits({ orgId: v.orgId, action, limit: 200 });
      const verify = store.verifyAuditChain(v.orgId);
      return { logs, verify };
    }
  );

  app.post(
    '/api/v1/org/audit/verify',
    { preHandler: [authenticate, requirePerm(PERMS.ORG_AUDIT_READ)] },
    async (req, reply) => {
      const v = req.viewer!;
      if (!v.orgId) return sendError(reply, req, 'FORBIDDEN');
      return store.verifyAuditChain(v.orgId);
    }
  );
}
