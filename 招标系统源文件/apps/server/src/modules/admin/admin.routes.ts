import type { FastifyInstance } from 'fastify';
import { cfg } from '../../config.js';
import { store } from '../../db/store.js';
import { authenticate, requireAdminRole, sendError } from '../../auth/guard.js';

export async function adminRoutes(app: FastifyInstance) {
  /* ===== SYS_ADMIN：企业/专家审核与运行态势（严禁读取业务明文）===== */
  app.get(
    '/api/v1/admin/sys/overview',
    { preHandler: [authenticate, requireAdminRole('SYS_ADMIN')] },
    async () => {
      return {
        stats: {
          activeOrgs: store.state.orgs.filter((o) => o.status === 'ACTIVE').length,
          pendingOrgs: store.state.orgs.filter((o) => o.status === 'PENDING').length,
          activeUsers: store.state.users.filter((u) => u.status === 'ACTIVE').length,
          aiCallsTotal: store.state.aiCallLogs.length,
          kekVersion: store.state.kekVersion,
        },
        pendingOrgs: store.state.orgs
          .filter((o) => o.status === 'PENDING')
          .map((o) => ({
            id: o.id,
            code: o.code,
            name: o.name,
            type: o.type,
            uscc: o.usccPlain,
            legalRep: o.legalRep,
            createdAt: o.createdAt,
          })),
        pendingExperts: store.state.users
          .filter((u) => u.expertProfile?.status === 'PENDING')
          .map((u) => ({
            userId: u.id,
            name: u.name,
            workUnit: u.expertProfile!.workUnit,
            certNo: u.expertProfile!.certNo,
            specialties: u.expertProfile!.specialties,
          })),
      };
    }
  );

  app.post(
    '/api/v1/admin/orgs/:id/review',
    { preHandler: [authenticate, requireAdminRole('SYS_ADMIN')] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const { approve, reason } = req.body as { approve: boolean; reason?: string };
      const org = store.state.orgs.find((o) => o.id === id);
      if (!org) return sendError(reply, req, 'NOT_FOUND');
      org.status = approve ? 'ACTIVE' : 'REJECTED';
      store.save();
      const actor = store.state.users.find((u) => u.id === v.userId);
      store.appendAudit({
        orgId: null,
        actorUserId: v.userId,
        actorName: actor?.name ?? 'SYS_ADMIN',
        actorWs: 'admin:SYS_ADMIN',
        action: approve ? 'admin.org.approve' : 'admin.org.reject',
        targetType: 'org',
        targetId: org.id,
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        detail: { orgName: org.name, reason },
      });
      return { ok: true, status: org.status };
    }
  );

  /* ===== SEC_ADMIN：风控熔断与主密钥轮换（严禁审批入驻/改审计）===== */
  app.get(
    '/api/v1/admin/security/risks',
    { preHandler: [authenticate, requireAdminRole('SEC_ADMIN')] },
    async () => {
      return {
        kekVersion: store.state.kekVersion,
        cipher: cfg.KD_CIPHER,
        blockedIps: store.state.blockedIps,
        lockedAccounts: store.state.users
          .filter((u) => u.failedLoginCount >= 3 || (u.lockedUntil && new Date(u.lockedUntil).getTime() > Date.now()))
          .map((u) => ({ id: u.id, name: u.name, failedLoginCount: u.failedLoginCount, lockedUntil: u.lockedUntil })),
      };
    }
  );

  app.post(
    '/api/v1/admin/security/block-ip',
    { preHandler: [authenticate, requireAdminRole('SEC_ADMIN')] },
    async (req) => {
      const v = req.viewer!;
      const { ip, action = 'block' } = req.body as { ip: string; action?: 'block' | 'unblock' };
      if (action === 'block' && ip && !store.state.blockedIps.includes(ip)) {
        store.state.blockedIps.push(ip);
      } else if (action === 'unblock') {
        store.state.blockedIps = store.state.blockedIps.filter((x) => x !== ip);
      }
      store.save();
      store.appendAudit({
        orgId: null,
        actorUserId: v.userId,
        actorName: 'SEC_ADMIN',
        actorWs: 'admin:SEC_ADMIN',
        action: `admin.security.ip_${action}`,
        targetType: 'ip',
        targetId: ip,
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        detail: { ip, action },
      });
      return { ok: true, blockedIps: store.state.blockedIps };
    }
  );

  app.post(
    '/api/v1/admin/security/rotate-kek',
    { preHandler: [authenticate, requireAdminRole('SEC_ADMIN')] },
    async (req) => {
      const v = req.viewer!;
      store.state.kekVersion += 1;
      for (const org of store.state.orgs) {
        org.keyVersion = store.state.kekVersion;
      }
      store.save();
      store.appendAudit({
        orgId: null,
        actorUserId: v.userId,
        actorName: 'SEC_ADMIN',
        actorWs: 'admin:SEC_ADMIN',
        action: 'admin.security.rotate_kek',
        targetType: 'kms',
        targetId: `kek_v${store.state.kekVersion}`,
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        detail: { newKekVersion: store.state.kekVersion },
      });
      return { ok: true, kekVersion: store.state.kekVersion };
    }
  );

  /* ===== AUD_ADMIN：全平台 SM3 审计链只读巡检 ===== */
  app.get(
    '/api/v1/admin/audit/global',
    { preHandler: [authenticate, requireAdminRole('AUD_ADMIN')] },
    async () => {
      const logs = store.listAudits({ includeAll: true, limit: 200 });
      const verify = store.verifyAuditChain();
      return { logs, verify };
    }
  );

  app.post(
    '/api/v1/admin/audit/verify',
    { preHandler: [authenticate, requireAdminRole('AUD_ADMIN')] },
    async () => {
      return store.verifyAuditChain();
    }
  );

  /* ===== ROOT QA 灰盒测试探针与重置 ===== */
  app.get('/api/v1/ops/qa/probe', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    if (!cfg.enableRootQa || !v.isQaActor) return sendError(reply, req, 'FORBIDDEN');
    const verify = store.verifyAuditChain();
    return {
      viewer: v,
      cipher: cfg.KD_CIPHER,
      qwenConfigured: Boolean(cfg.QWEN_API_KEY),
      aiFallback: cfg.AI_FALLBACK,
      auditVerify: verify,
      recentAiCalls: store.state.aiCallLogs.slice(0, 8),
    };
  });

  app.post('/api/v1/ops/reset-seed', { preHandler: [authenticate] }, async (req, reply) => {
    const v = req.viewer!;
    if (!cfg.enableRootQa || !v.isQaActor) return sendError(reply, req, 'FORBIDDEN');
    store.resetSeed();
    return { ok: true, message: '演示种子数据与 SM3 审计链已重置' };
  });
}
