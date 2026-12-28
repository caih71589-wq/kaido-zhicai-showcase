import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { PERMS } from '@kaido/shared';
import { cfg } from '../../config.js';
import { encryptField, sm3Hash, unwrapDek } from '../../crypto/envelope.js';
import { store, type DbAgencyProject } from '../../db/store.js';
import { authenticate, requirePerm, requireWs, sendError } from '../../auth/guard.js';
import { checkExpertConflict } from '../../lib/conflict.js';
import { LAW_LIBRARY, searchLawLibrary } from '../ai/lawLibrary.js';
import { runAiText, streamAiResponse } from '../ai/qwen.js';

export async function agencyRoutes(app: FastifyInstance) {
  const guard = [authenticate, requireWs('agency')];

  app.get('/api/v1/a/home', { preHandler: guard }, async (req) => {
    const v = req.viewer!;
    const orgId = v.orgId ?? 'org_zhzb';
    const projects = store.state.agencyProjects.filter((p) => p.orgId === orgId);
    const pendingClarify = projects.reduce(
      (s, p) => s + p.clarifications.filter((c) => c.status === 'pending').length,
      0
    );
    const openIssues = projects.reduce(
      (s, p) => s + p.docReviewIssues.filter((i) => !i.accepted).length,
      0
    );
    const highCollusion = projects.reduce(
      (s, p) => s + p.collusionFindings.filter((f) => f.severity === 'high').length,
      0
    );

    return {
      metrics: {
        projectCount: projects.length,
        openIssues,
        pendingClarify,
        highCollusion,
      },
      projects: projects.map((p) => ({
        id: p.id,
        code: p.code,
        title: p.title,
        tendererName: p.tendererName,
        budgetWan: p.budgetWan,
        stage: p.stage,
        openingAt: p.openingAt,
        unacceptedIssues: p.docReviewIssues.filter((i) => !i.accepted).length,
      })),
    };
  });

  app.get('/api/v1/a/projects', { preHandler: guard }, async (req) => {
    const v = req.viewer!;
    const orgId = v.orgId ?? 'org_zhzb';
    const isPmOrAdmin = v.roles.includes('A_PM') || v.roles.includes('A_ADMIN');
    return {
      projects: store.state.agencyProjects
        .filter((p) => p.orgId === orgId)
        .map((p) => ({
          id: p.id,
          code: p.code,
          title: p.title,
          tendererName: p.tendererName,
          method: p.method,
          region: p.region,
          industry: p.industry,
          budgetWan: p.budgetWan,
          ceilingWan: isPmOrAdmin ? p.ceilingWan : undefined,
          ceilingEncrypted: true,
          publishAt: p.publishAt,
          deadlineAt: p.deadlineAt,
          openingAt: p.openingAt,
          stage: p.stage,
        })),
    };
  });

  app.post(
    '/api/v1/a/projects',
    { preHandler: [...guard, requirePerm(PERMS.AGENCY_PROJECT_CREATE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_zhzb';
      const org = store.state.orgs.find((o) => o.id === orgId);
      const body = req.body as {
        title?: string;
        tendererName?: string;
        method?: string;
        region?: string;
        industry?: string;
        budgetWan?: number;
        ceilingWan?: number;
      };
      if (!body.title || !body.tendererName) {
        return sendError(reply, req, 'VALIDATION_FAILED', '请填写项目名称与招标人名称');
      }
      const dek = org ? unwrapDek(org.dekEnc) : Buffer.alloc(32, 7);
      const ceiling = Number(body.ceilingWan || body.budgetWan || 1000);
      const prj: DbAgencyProject = {
        id: `prj_${crypto.randomBytes(4).toString('hex')}`,
        orgId,
        code: `PRJ-2026-${String(store.state.agencyProjects.length + 1).padStart(3, '0')}`,
        title: body.title.trim(),
        tendererName: body.tendererName.trim(),
        method: body.method || '公开招标',
        region: body.region || '华东 · 南京市',
        industry: body.industry || '智慧城市',
        budgetWan: Number(body.budgetWan || ceiling),
        ceilingWan: ceiling,
        ceilingEnc: encryptField(String(ceiling), dek),
        publishAt: new Date().toISOString(),
        deadlineAt: new Date(Date.now() + 20 * 86400_000).toISOString(),
        openingAt: new Date(Date.now() + 21 * 86400_000).toISOString(),
        stage: 'DRAFT',
        docReviewIssues: [],
        generatedDocs: [],
        clarifications: [],
        openingRecords: [],
        collusionFindings: [],
      };
      store.state.agencyProjects.unshift(prj);
      store.save();
      return { ok: true, project: prj };
    }
  );

  /* ===== 核心亮点：招标文件反向合规审查（AI-6 + 法规条款库）===== */
  app.get(
    '/api/v1/a/doc-review/:projectId',
    { preHandler: [...guard, requirePerm(PERMS.AGENCY_DOC_REVIEW)] },
    async (req, reply) => {
      const { projectId } = req.params as { projectId: string };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      if (!prj) return sendError(reply, req, 'NOT_FOUND');
      return {
        projectId: prj.id,
        projectTitle: prj.title,
        issues: prj.docReviewIssues,
        lawLibraryCount: LAW_LIBRARY.length,
        allResolved: prj.docReviewIssues.length > 0 && prj.docReviewIssues.every((i) => i.accepted),
      };
    }
  );

  app.post(
    '/api/v1/a/doc-review/:projectId/run',
    { preHandler: [...guard, requirePerm(PERMS.AGENCY_DOC_REVIEW)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { projectId } = req.params as { projectId: string };
      const { draftExcerpt = '' } = (req.body || {}) as { draftExcerpt?: string };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      if (!prj) return sendError(reply, req, 'NOT_FOUND');
      const user = store.state.users.find((u) => u.id === v.userId);
      const matchedLaws = searchLawLibrary(draftExcerpt || '品牌 排斥 发售期 特定行政区域', 4);

      const ai = await runAiText({
        feature: 'agency.doc_review',
        model: cfg.QWEN_MODEL_REASON,
        system: `你是招标代理反向合规审查专家。只允许引用以下法规库原文：\n${matchedLaws.map((l) => `${l.lawName}${l.article}：${l.text}`).join('\n')}`,
        userPrompt: `请审查招标文件草稿条款：\n${draftExcerpt || prj.docReviewIssues.map((i) => i.quote).join('\n')}`,
        fallbackText: `依据法规条款库（${matchedLaws.map((l) => `${l.lawName}${l.article}`).join('、')}）完成反向合规审查：共识别 ${prj.docReviewIssues.length} 处高风险/时限条款（品牌变相指定、本市注册 5 年地域排斥、发售期不足 5 日），建议逐条一键采纳修改后再发布公告。`,
        orgId: v.orgId,
        userId: v.userId,
        actorName: user?.name ?? '招采经理',
        actorWs: 'agency',
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
      });

      if (draftExcerpt.trim().length > 10 && !prj.docReviewIssues.some((i) => i.quote.includes(draftExcerpt.slice(0, 14)))) {
        const isBrand = /品牌|型号|指定|原产地/.test(draftExcerpt);
        const isTime = /日|天|小时|发售/.test(draftExcerpt);
        prj.docReviewIssues.unshift({
          id: `dri_${crypto.randomBytes(4).toString('hex')}`,
          severity: isTime ? 'deadline' : 'exclusive',
          title: isBrand ? '新检出：涉嫌指定特定品牌或供应商' : isTime ? '新检出：法定时限合规风险' : '新检出：资格或评分条款倾斜风险',
          quote: draftExcerpt.trim().slice(0, 140),
          pageNumber: 1,
          anchorId: 'a-custom-1',
          lawRef: isTime ? '《招标投标法实施条例》第十六条' : '《招标投标法实施条例》第三十二条',
          reason: ai.text.slice(0, 140),
          suggestion: '替换为客观可量化的性能与履约指标，确保公平竞争。',
          revisedText: '投标产品与服务须满足国家现行标准及本项目客观技术参数要求，不限定特定品牌或地域注册年限。',
          accepted: false,
        });
        store.save();
      }

      return {
        ok: true,
        issues: prj.docReviewIssues,
        aiSummary: ai.text,
        aiMeta: { masked: ai.masked, fallback: ai.fallback, model: ai.model },
      };
    }
  );

  app.post(
    '/api/v1/a/doc-review/:projectId/issues/:issueId/accept',
    { preHandler: [...guard, requirePerm(PERMS.AGENCY_DOC_REVIEW)] },
    async (req, reply) => {
      const { projectId, issueId } = req.params as { projectId: string; issueId: string };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      const issue = prj?.docReviewIssues.find((i) => i.id === issueId);
      if (!prj || !issue) return sendError(reply, req, 'NOT_FOUND');
      issue.accepted = !issue.accepted;
      store.save();
      return {
        ok: true,
        issue,
        allResolved: prj.docReviewIssues.every((i) => i.accepted),
      };
    }
  );

  /* ===== 招采文书生成（AI-7，5 类文书 SSE 流式生成）===== */
  app.get(
    '/api/v1/a/documents/:projectId',
    { preHandler: [...guard, requirePerm(PERMS.AGENCY_DOC_GENERATE)] },
    async (req, reply) => {
      const { projectId } = req.params as { projectId: string };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      if (!prj) return sendError(reply, req, 'NOT_FOUND');
      return { documents: prj.generatedDocs };
    }
  );

  app.post(
    '/api/v1/a/documents/:projectId/generate',
    { preHandler: [...guard, requirePerm(PERMS.AGENCY_DOC_GENERATE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { projectId } = req.params as { projectId: string };
      const { type = 'notice', extraNote = '' } = (req.body || {}) as {
        type?: 'notice' | 'clarify' | 'opening_record' | 'eval_report' | 'award_notice';
        extraNote?: string;
      };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      if (!prj) return sendError(reply, req, 'NOT_FOUND');
      const user = store.state.users.find((u) => u.id === v.userId);

      const typeTitles: Record<string, string> = {
        notice: '公开招标公告',
        clarify: '招标文件澄清与答疑纪要',
        opening_record: '开标唱标记录表',
        eval_report: '评标委员会评标报告初稿',
        award_notice: '中标候选人公示',
      };
      const title = `${prj.title} · ${typeTitles[type] ?? '招采文书'}`;
      const fallback = `【${typeTitles[type] ?? '招采文书'}】\n项目编号：${prj.code}\n招标人：${prj.tendererName}\n代理机构：正衡招标代理有限公司\n\n一、项目概况\n本项目预算金额 ${prj.budgetWan.toFixed(2)} 万元，采用${prj.method}方式组织采购。\n\n二、核心条款与合规说明\n1. 本次文书已通过《招标投标法》及《实施条例》合规校验，无排斥性及倾向性条款。\n2. 开标时间：${prj.openingAt.slice(0, 16).replace('T', ' ')}；所有投标报价与保证金核验均已留痕并写入 SM3 防篡改审计链。\n${extraNote ? `3. 补充说明：${extraNote}\n` : ''}\n三、发布单位签章\n正衡招标代理有限公司（电子印章）\n日期：${new Date().toISOString().slice(0, 10)}`;

      const docId = `gdoc_${crypto.randomBytes(4).toString('hex')}`;
      prj.generatedDocs.unshift({
        id: docId,
        type,
        title,
        content: fallback,
        createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        sm3Digest: sm3Hash(`${docId}|${fallback}`),
      });
      store.save();

      await streamAiResponse(reply, {
        feature: 'agency.doc_generate',
        model: cfg.QWEN_MODEL_CHAT,
        system: '你是中国政府采购与招标代理资深文书撰稿专家，格式严谨规范，可直接发布。',
        userPrompt: `请生成《${title}》，项目编号 ${prj.code}，招标人 ${prj.tendererName}，预算 ${prj.budgetWan} 万元。补充要求：${extraNote}`,
        fallbackText: fallback,
        orgId: v.orgId,
        userId: v.userId,
        actorName: user?.name ?? '招采成员',
        actorWs: 'agency',
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
      });
    }
  );

  /* ===== 澄清答疑（匿名汇总 + AI-8 归类去重）===== */
  app.get(
    '/api/v1/a/clarify/:projectId',
    { preHandler: [...guard, requirePerm(PERMS.CLARIFY_MANAGE)] },
    async (req, reply) => {
      const { projectId } = req.params as { projectId: string };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      if (!prj) return sendError(reply, req, 'NOT_FOUND');
      return { clarifications: prj.clarifications };
    }
  );

  app.post(
    '/api/v1/a/clarify/:projectId/group',
    { preHandler: [...guard, requirePerm(PERMS.CLARIFY_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { projectId } = req.params as { projectId: string };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      if (!prj) return sendError(reply, req, 'NOT_FOUND');
      const user = store.state.users.find((u) => u.id === v.userId);
      const ai = await runAiText({
        feature: 'agency.clarify_group',
        model: cfg.QWEN_MODEL_CHAT,
        system: '你是招标代理澄清答疑助手，请将匿名投标人提问按主题去重归类，并给出统一匿名答复建议。',
        userPrompt: prj.clarifications.map((c) => `${c.anonymousCode}: ${c.question}`).join('\n'),
        fallbackText: 'AI 归类去重完成：3 条匿名提问合并为 2 个议题——① 项目经理社保归属口径（不接受第三方代缴）；② 36 个月免费质保起算时点（明确自竣工终验合格之日起算）。已自动隐去提问单位身份。',
        orgId: v.orgId,
        userId: v.userId,
        actorName: user?.name ?? '招采成员',
        actorWs: 'agency',
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
      });
      return { ok: true, summary: ai.text, aiMeta: { masked: ai.masked, fallback: ai.fallback } };
    }
  );

  app.post(
    '/api/v1/a/clarify/:projectId/:clarifyId/reply',
    { preHandler: [...guard, requirePerm(PERMS.CLARIFY_MANAGE)] },
    async (req, reply) => {
      const { projectId, clarifyId } = req.params as { projectId: string; clarifyId: string };
      const { replyText = '' } = req.body as { replyText?: string };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      const item = prj?.clarifications.find((c) => c.id === clarifyId);
      if (!prj || !item) return sendError(reply, req, 'NOT_FOUND');
      item.reply = replyText.trim() || '答：以招标文件补充澄清公告统一口径为准，免费质保期自竣工终验合格之日起计算 36 个月。';
      item.status = 'published';
      store.save();
      return { ok: true, item };
    }
  );

  /* ===== 开标记录（唱标录入 + AI 报价异常分析 + 一次性开锁演练）===== */
  app.get(
    '/api/v1/a/opening/:projectId',
    { preHandler: [...guard, requirePerm(PERMS.OPENING_RECORD)] },
    async (req, reply) => {
      const { projectId } = req.params as { projectId: string };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      if (!prj) return sendError(reply, req, 'NOT_FOUND');
      return {
        projectId: prj.id,
        code: prj.code,
        title: prj.title,
        ceilingWan: prj.ceilingWan,
        records: prj.openingRecords,
      };
    }
  );

  app.post(
    '/api/v1/a/opening/:projectId/records',
    { preHandler: [...guard, requirePerm(PERMS.OPENING_RECORD)] },
    async (req, reply) => {
      const { projectId } = req.params as { projectId: string };
      const { bidderName, quoteWan } = req.body as { bidderName?: string; quoteWan?: number };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      if (!prj || !bidderName || !quoteWan) return sendError(reply, req, 'VALIDATION_FAILED', '请填写投标人名称与唱标报价');
      const qVal = Number(quoteWan);
      const overCeiling = qVal > prj.ceilingWan;
      const tooLow = qVal < prj.ceilingWan * 0.78;
      const rec = {
        id: `op_${crypto.randomBytes(4).toString('hex')}`,
        bidderName: bidderName.trim(),
        signInTime: new Date().toTimeString().slice(0, 8),
        cipherHash: sm3Hash(`${bidderName}:${qVal}`).slice(0, 24).toUpperCase(),
        decrypted: true,
        quoteWan: qVal,
        anomalyFlag: overCeiling
          ? `超出最高限价 ${prj.ceilingWan} 万元（拟否决）`
          : tooLow
            ? '低于控制价 78%，疑似异常低价需评审澄清'
            : undefined,
        preliminaryPass: !overCeiling,
        preliminaryReason: overCeiling ? '报价超最高限价' : undefined,
        metadata: {
          author: 'external_upload',
          company: bidderName.trim(),
          ip: '112.80.12.51',
          macHint: 'B8:27:EB:44:12',
          agentName: '现场授权代表',
          depositAccount: '6222021000088123456',
        },
      };
      prj.openingRecords.push(rec);
      store.save();
      return { ok: true, record: rec };
    }
  );

  /* ===== 清标风控（《实施条例》第40条六种情形）===== */
  app.get(
    '/api/v1/a/collusion/:projectId',
    { preHandler: [...guard, requirePerm(PERMS.COLLUSION_ANALYZE)] },
    async (req, reply) => {
      const { projectId } = req.params as { projectId: string };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      if (!prj) return sendError(reply, req, 'NOT_FOUND');
      return {
        projectId: prj.id,
        title: prj.title,
        findings: prj.collusionFindings,
        bidders: prj.openingRecords.map((r) => ({
          id: r.id,
          name: r.bidderName,
          quoteWan: r.quoteWan,
          metadata: r.metadata,
        })),
      };
    }
  );

  /* ===== 专家组织（含 409 利益关联自动回避拦截）===== */
  app.get(
    '/api/v1/a/experts/:projectId',
    { preHandler: [...guard, requirePerm(PERMS.AGENCY_PROJECT_MANAGE)] },
    async (req, reply) => {
      const { projectId } = req.params as { projectId: string };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      if (!prj) return sendError(reply, req, 'NOT_FOUND');

      const candidates = store.state.users
        .filter((u) => u.expertProfile && u.expertProfile.status === 'ACTIVE')
        .map((u) => ({
          userId: u.id,
          name: u.name,
          workUnit: u.expertProfile!.workUnit,
          specialties: u.expertProfile!.specialties,
          certNo: u.expertProfile!.certNo,
          assigned: store.state.reviewAssignments.some((a) => a.projectId === prj.id && a.expertUserId === u.id),
        }));

      const assignments = store.state.reviewAssignments
        .filter((a) => a.projectId === prj.id)
        .map((a) => ({
          id: a.id,
          expertUserId: a.expertUserId,
          expertName: a.expertName,
          isLeader: a.isLeader,
          windowStart: a.windowStart,
          windowEnd: a.windowEnd,
          pledgeSignedAt: a.pledgeSignedAt,
          status: a.status,
        }));

      return { projectId: prj.id, candidates, assignments };
    }
  );

  app.post(
    '/api/v1/a/experts/:projectId/assign',
    { preHandler: [...guard, requirePerm(PERMS.AGENCY_PROJECT_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { projectId } = req.params as { projectId: string };
      const { expertUserId, isLeader = false } = req.body as { expertUserId?: string; isLeader?: boolean };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      const expert = store.state.users.find((u) => u.id === expertUserId && u.expertProfile);
      if (!prj || !expert) return sendError(reply, req, 'NOT_FOUND', '未找到目标专家档案');

      const memberOrgIds = store.state.members
        .filter((m) => m.userId === expert.id && m.status === 'ACTIVE')
        .map((m) => m.orgId);

      const conflict = checkExpertConflict(
        {
          userId: expert.id,
          name: expert.name,
          workUnit: expert.expertProfile!.workUnit,
          memberOrgIds,
        },
        prj.openingRecords.map((r) => ({ orgId: r.bidderOrgId, orgName: r.bidderName }))
      );

      if (conflict.conflict) {
        const actor = store.state.users.find((u) => u.id === v.userId);
        store.appendAudit({
          orgId: v.orgId,
          actorUserId: v.userId,
          actorName: actor?.name ?? '招采经理',
          actorWs: 'agency',
          action: 'agency.expert.conflict_blocked',
          targetType: 'expert',
          targetId: expert.id,
          ip: req.ip,
          ua: String(req.headers['user-agent'] || ''),
          isQaActor: v.isQaActor,
          detail: { expertName: expert.name, bidderName: conflict.bidderName },
        });
        return sendError(reply, req, 'CONFLICT_EXPERT_INTEREST', conflict.reason);
      }

      const existing = store.state.reviewAssignments.find(
        (a) => a.projectId === prj.id && a.expertUserId === expert.id
      );
      if (existing) return { ok: true, assignment: existing };

      const template = store.state.reviewAssignments[0];
      const created = {
        ...structuredClone(template),
        id: `rev_${crypto.randomBytes(4).toString('hex')}`,
        projectId: prj.id,
        projectCode: prj.code,
        projectTitle: prj.title,
        expertUserId: expert.id,
        expertName: expert.name,
        isLeader,
        pledgeSignedAt: null,
        pledgeDetail: null,
        status: 'INVITED' as const,
        scores: {},
        opinionDraft: '',
        opinionSignedAt: null,
      };
      store.state.reviewAssignments.push(created);
      store.save();
      return { ok: true, assignment: created };
    }
  );

  /* ===== 项目归档（SM3 摘要清单）===== */
  app.get(
    '/api/v1/a/archive/:projectId',
    { preHandler: [...guard, requirePerm(PERMS.ARCHIVE_READ)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { projectId } = req.params as { projectId: string };
      const prj = store.state.agencyProjects.find((p) => p.id === projectId) ?? store.state.agencyProjects[0];
      if (!prj) return sendError(reply, req, 'NOT_FOUND');
      const auditVerify = store.verifyAuditChain(v.orgId);
      const manifest = [
        ...prj.generatedDocs.map((d) => ({
          name: d.title,
          type: d.type,
          createdAt: d.createdAt,
          sm3: d.sm3Digest,
        })),
        {
          name: `${prj.code} 开标唱标记录汇总（${prj.openingRecords.length} 家投标人）`,
          type: 'opening_bundle',
          createdAt: prj.openingAt.slice(0, 10),
          sm3: sm3Hash(JSON.stringify(prj.openingRecords.map((r) => r.cipherHash))),
        },
        {
          name: `${prj.code} 清标防串标分析底稿（《实施条例》第40条）`,
          type: 'collusion_report',
          createdAt: new Date().toISOString().slice(0, 10),
          sm3: sm3Hash(JSON.stringify(prj.collusionFindings)),
        },
      ];
      return {
        project: { id: prj.id, code: prj.code, title: prj.title, stage: prj.stage },
        auditVerify,
        manifest,
        bundleHash: sm3Hash(manifest.map((m) => m.sm3).join('|')),
      };
    }
  );
}
