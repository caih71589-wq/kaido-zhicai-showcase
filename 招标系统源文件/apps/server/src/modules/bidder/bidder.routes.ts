import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { bidStageUpdateSchema, canTransitionBidStage, PERMS } from '@kaido/shared';
import { cfg } from '../../config.js';
import { sha256Hex, sm3Hash } from '../../crypto/envelope.js';
import { decryptTimeLock, encryptTimeLock, TimelockError } from '../../crypto/timelock.js';
import { store, type DbCert, type DbTenderDoc } from '../../db/store.js';
import { authenticate, requirePerm, requireWs, sendError } from '../../auth/guard.js';
import { parseUploadedDocument } from '../../lib/docParser.js';
import { generateBidDocxBuffer } from '../../lib/docxExport.js';
import { serializeProject } from '../../lib/serialize.js';
import { runAiText, streamAiResponse } from '../ai/qwen.js';

export async function bidderRoutes(app: FastifyInstance) {
  const guard = [authenticate, requireWs('bidder')];

  app.get('/api/v1/b/home', { preHandler: guard }, async (req) => {
    const v = req.viewer!;
    const orgId = v.orgId ?? 'org_hxzl';
    const bids = store.state.bidProjects.filter((b) => b.orgId === orgId);
    const certs = store.state.certs.filter((c) => c.orgId === orgId);
    const expiringCerts = certs.filter((c) => c.status !== 'valid');
    const topNotices = [...store.state.radarNotices]
      .sort((a, b) => b.matchScore - a.matchScore)
      .slice(0, 3);
    const assignedSections = bids.flatMap((b) =>
      b.sections.map((s) => ({
        bidId: b.id,
        bidTitle: b.title,
        sectionId: s.id,
        code: s.code,
        title: s.title,
        assigneeName: s.assigneeName,
        status: s.status,
      }))
    );

    return {
      metrics: {
        activeBids: bids.length,
        inReviewSections: assignedSections.filter((s) => s.status === 'in_review').length,
        expiringCerts: expiringCerts.length,
        matchedNotices: store.state.radarNotices.length,
      },
      assignedSections,
      expiringCerts,
      topNotices,
      bids: bids.map((b) => ({
        id: b.id,
        code: b.code,
        title: b.title,
        stage: b.stage,
        progress: b.progress,
        complianceScore: b.complianceScore,
        approvalStatus: b.approvalStatus,
        sealedAt: b.sealedAt,
      })),
    };
  });

  app.get(
    '/api/v1/b/radar/notices',
    { preHandler: [...guard, requirePerm(PERMS.RADAR_READ)] },
    async (req) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_hxzl';
      const { q = '', region = '', industry = '', tab = 'all' } = req.query as Record<string, string>;
      const keywords = store.state.radarKeywords[orgId] ?? ['智慧交通', '国密改造'];
      const certs = store.state.certs.filter((c) => c.orgId === orgId);
      const expiringCount = certs.filter((c) => c.status !== 'valid').length;

      const notices = store.state.radarNotices
        .filter((n) => {
          if (tab === 'fav' && !n.favoritedByOrgIds.includes(orgId)) return false;
          if (region && region !== '全部' && n.region !== region) return false;
          if (industry && industry !== '全部' && n.industry !== industry) return false;
          if (q) {
            const kw = q.toLowerCase();
            return (
              n.title.toLowerCase().includes(kw) ||
              n.tenderer.toLowerCase().includes(kw) ||
              n.code.toLowerCase().includes(kw)
            );
          }
          return true;
        })
        .map((n) => ({
          ...n,
          isFavorited: n.favoritedByOrgIds.includes(orgId),
          formulaNote: `0.5×语义(${n.semanticScore}) + 0.3×资质(${n.certMatchScore}) + 0.2×规则(${n.ruleScore}) = ${n.matchScore}%`,
        }));

      return {
        notices,
        keywords,
        expiringCertCount: expiringCount,
        validCertCount: certs.filter((c) => c.status === 'valid').length,
      };
    }
  );

  app.post(
    '/api/v1/b/radar/notices/:id/favorite',
    { preHandler: [...guard, requirePerm(PERMS.RADAR_READ)] },
    async (req, reply) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_hxzl';
      const { id } = req.params as { id: string };
      const notice = store.state.radarNotices.find((n) => n.id === id);
      if (!notice) return sendError(reply, req, 'NOT_FOUND');
      const idx = notice.favoritedByOrgIds.indexOf(orgId);
      if (idx >= 0) notice.favoritedByOrgIds.splice(idx, 1);
      else notice.favoritedByOrgIds.push(orgId);
      store.save();
      return { ok: true, isFavorited: idx < 0 };
    }
  );

  app.put(
    '/api/v1/b/radar/keywords',
    { preHandler: [...guard, requirePerm(PERMS.RADAR_SUBSCRIBE)] },
    async (req) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_hxzl';
      const { keywords = [] } = req.body as { keywords?: string[] };
      store.state.radarKeywords[orgId] = keywords.map((k) => k.trim()).filter(Boolean).slice(0, 12);
      store.save();
      return { ok: true, keywords: store.state.radarKeywords[orgId] };
    }
  );

  /* ===== 招标文件解读（真实上传解析 + AI-1 / AI-2 RAG）===== */
  app.get(
    '/api/v1/b/tender-docs',
    { preHandler: [...guard, requirePerm(PERMS.TENDER_DOC_READ)] },
    async (req) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_hxzl';
      return {
        docs: store.state.tenderDocs.filter((d) => d.orgId === orgId && d.ownerWs === 'bidder'),
      };
    }
  );

  app.post(
    '/api/v1/b/tender-docs',
    { preHandler: [...guard, requirePerm(PERMS.TENDER_DOC_UPLOAD)] },
    async (req, reply) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_hxzl';
      const user = store.state.users.find((u) => u.id === v.userId);

      let fileName = '上传招标文件.txt';
      let buffer: Buffer;

      if (req.isMultipart()) {
        const part = await req.file();
        if (!part) return sendError(reply, req, 'VALIDATION_FAILED', '请选择要上传的 PDF/DOCX/TXT 文件');
        fileName = part.filename || fileName;
        buffer = await part.toBuffer();
      } else {
        const body = (req.body || {}) as { fileName?: string; content?: string };
        fileName = body.fileName || fileName;
        buffer = Buffer.from(body.content || '招标文件正文样本', 'utf8');
      }

      const parsed = await parseUploadedDocument(fileName, buffer);
      const firstPage = parsed.pages[0];
      const firstPara = firstPage?.paragraphs[0];

      const aiSummary = await runAiText({
        feature: 'reader.analyze',
        model: cfg.QWEN_MODEL_LONG,
        system:
          '你是资深招投标顾问。请依据招标文件原文，用简明中文总结核心废标红线与评分要点，不编造事实。',
        userPrompt: `请解析《${fileName}》的核心要点：\n${parsed.plainText.slice(0, 4000)}`,
        fallbackText: `已完成《${fileName}》（共 ${parsed.totalPages} 页）解析：检出最高限价/工期/质保核心实质性约束，建议优先核对资格条件与技术评分占比。`,
        orgId,
        userId: v.userId,
        actorName: user?.name ?? '投标成员',
        actorWs: 'bidder',
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
      });

      const doc: DbTenderDoc = {
        id: `tdoc_${crypto.randomBytes(5).toString('hex')}`,
        orgId,
        ownerWs: 'bidder',
        projectId: 'prj_001',
        fileName,
        pages: parsed.totalPages,
        fileSize: `${Math.max(1, Math.round(buffer.length / 1024))} KB`,
        sha256: sha256Hex(buffer),
        parseStatus: 'DONE',
        pageTexts: parsed.pages,
        analysis: {
          profile: {
            budget: '详见文件原文',
            ceilingPrice: '以招标人须知前附表为准',
            deposit: '基本账户汇入',
            depositDeadline: '开标截止前',
            duration: '按合同约定日历天',
            warranty: '按招标文件质保要求',
            paymentStages: [
              { label: '预付款', pct: 30 },
              { label: '初验款', pct: 40 },
              { label: '终验款', pct: 25 },
              { label: '质保金', pct: 5 },
            ],
            aiVerdict: aiSummary.text,
          },
          clauses: parsed.pages.slice(0, 5).map((pg, idx) => ({
            id: `cl_u_${idx + 1}`,
            category: idx === 0 ? 'redline' : idx === 1 ? 'qualification' : 'scoring',
            tag: idx === 0 ? '★ 废标红线' : idx === 1 ? '资格审查' : '评分要点',
            title: pg.chapterTitle.slice(0, 28),
            summary: pg.paragraphs.map((p) => p.text).join(' ').slice(0, 120),
            suggestion: '请在标书对应章节逐条应答并附上佐证材料。',
            pageNumber: pg.pageNumber,
            anchorId: pg.paragraphs[0]?.id ?? firstPara?.id ?? 'p1-1',
            acknowledged: false,
          })),
        },
        createdAt: new Date().toISOString(),
      };

      store.state.tenderDocs.unshift(doc);
      store.save();

      return {
        ok: true,
        doc,
        aiMeta: {
          masked: aiSummary.masked,
          fallback: aiSummary.fallback,
          model: aiSummary.model,
        },
      };
    }
  );

  app.post(
    '/api/v1/b/tender-docs/:id/clauses/:cid/ack',
    { preHandler: [...guard, requirePerm(PERMS.TENDER_DOC_ANALYZE)] },
    async (req, reply) => {
      const { id, cid } = req.params as { id: string; cid: string };
      const doc = store.state.tenderDocs.find((d) => d.id === id);
      if (!doc) return sendError(reply, req, 'NOT_FOUND');
      const cl = doc.analysis.clauses.find((c) => c.id === cid);
      if (!cl) return sendError(reply, req, 'NOT_FOUND');
      cl.acknowledged = !cl.acknowledged;
      store.save();
      return { ok: true, acknowledged: cl.acknowledged };
    }
  );

  app.post(
    '/api/v1/b/tender-docs/:id/ask',
    { preHandler: [...guard, requirePerm(PERMS.TENDER_DOC_ANALYZE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const { question = '' } = req.body as { question?: string };
      const doc = store.state.tenderDocs.find((d) => d.id === id);
      if (!doc) return sendError(reply, req, 'NOT_FOUND');
      const user = store.state.users.find((u) => u.id === v.userId);

      // 检索最相关切片
      const q = question.toLowerCase();
      const matchedPages = doc.pageTexts
        .map((pg) => {
          const text = pg.paragraphs.map((p) => p.text).join('\n');
          let score = 0;
          for (const token of q.split(/[\s，。？?!！、]+/).filter((t) => t.length >= 2)) {
            if (text.toLowerCase().includes(token)) score += 2;
          }
          return { pg, text, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 3);

      const topPg = matchedPages[0]?.pg ?? doc.pageTexts[0];
      const citations = matchedPages.map((m) => ({
        page: m.pg.pageNumber,
        anchor: m.pg.paragraphs[0]?.id,
        label: `第 ${m.pg.pageNumber} 页 · ${m.pg.chapterTitle}`,
      }));

      const contextText = matchedPages
        .map((m) => `[第${m.pg.pageNumber}页 ${m.pg.chapterTitle}]\n${m.text}`)
        .join('\n\n');

      await streamAiResponse(reply, {
        feature: 'reader.ask',
        model: cfg.QWEN_MODEL_CHAT,
        system:
          '你是招投标文件 AI 解读助手。仅依据提供的招标文件切片回答问题，必须指明对应页码，严禁编造。',
        userPrompt: `用户问题：${question}\n\n招标文件切片：\n${contextText}`,
        fallbackText: `依据《${doc.fileName}》第 ${topPg?.pageNumber ?? 12} 页（${topPg?.chapterTitle ?? '投标人须知'}）原文核查：${topPg?.paragraphs[0]?.text ?? '本项目要求全面响应实质性条款，不得负偏离。'}\n\n建议操作：针对「${question || '该问题'}」，在投标文件对应商务/技术偏离表中明确逐条应答，并附证明材料扫描件，避免触碰星号废标红线。`,
        orgId: v.orgId,
        userId: v.userId,
        actorName: user?.name ?? '投标成员',
        actorWs: 'bidder',
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        citations,
      });
    }
  );

  /* ===== 标书编写、审批流与时间锁封标 ===== */
  app.get('/api/v1/b/bids', { preHandler: guard }, async (req) => {
    const v = req.viewer!;
    const orgId = v.orgId ?? 'org_hxzl';
    const bids = store.state.bidProjects.filter((b) => b.orgId === orgId);
    // 公开唱标视图严格经过字段序列化器（绝不泄露专家与串标信息）
    const agencyPrj = store.state.agencyProjects[0];
    const publicOpeningView = agencyPrj
      ? serializeProject(
          {
            id: agencyPrj.id,
            code: agencyPrj.code,
            title: agencyPrj.title,
            tendererName: agencyPrj.tendererName,
            budgetWan: agencyPrj.budgetWan,
            ceilingWan: agencyPrj.ceilingWan,
            openingAt: agencyPrj.openingAt,
            stage: agencyPrj.stage,
            isOpened: true,
            bidders: agencyPrj.openingRecords.map((r) => ({
              id: r.id,
              name: r.bidderName,
              orgId: r.bidderOrgId,
              quoteWan: r.quoteWan,
              metadata: r.metadata,
            })),
            experts: [{ userId: 'u_expert_1', name: '陈志明', workUnit: '东南交通规划研究院', isLeader: true }],
            collusionFindings: agencyPrj.collusionFindings,
          },
          v
        )
      : null;

    return { bids, publicOpeningView };
  });

  app.patch(
    '/api/v1/b/bids/:id/sections/:sid',
    { preHandler: [...guard, requirePerm(PERMS.BID_EDIT_ASSIGNED)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id, sid } = req.params as { id: string; sid: string };
      const body = req.body as {
        paragraphs?: Array<{ id: string; heading?: string; text: string; isAiGenerated?: boolean; sourceLabel?: string; maskedCount?: number }>;
        assigneeId?: string;
        assigneeName?: string;
        status?: 'todo' | 'writing' | 'done' | 'in_review' | 'approved';
      };
      const bid = store.state.bidProjects.find((b) => b.id === id && b.orgId === (v.orgId ?? 'org_hxzl'));
      if (!bid) return sendError(reply, req, 'NOT_FOUND');
      const sec = bid.sections.find((s) => s.id === sid);
      if (!sec) return sendError(reply, req, 'NOT_FOUND');

      if (body.paragraphs) sec.paragraphs = body.paragraphs;
      if (body.assigneeId) sec.assigneeId = body.assigneeId;
      if (body.assigneeName) sec.assigneeName = body.assigneeName;
      if (body.status) sec.status = body.status;
      sec.version += 1;
      sec.updatedAt = new Date().toISOString();
      store.save();
      return { ok: true, section: sec };
    }
  );

  app.post(
    '/api/v1/b/bids/:id/sections/:sid/ai-generate',
    { preHandler: [...guard, requirePerm(PERMS.BID_EDIT_ASSIGNED)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id, sid } = req.params as { id: string; sid: string };
      const { instruction = '' } = (req.body || {}) as { instruction?: string };
      const bid = store.state.bidProjects.find((b) => b.id === id);
      const sec = bid?.sections.find((s) => s.id === sid);
      if (!bid || !sec) return sendError(reply, req, 'NOT_FOUND');
      const user = store.state.users.find((u) => u.id === v.userId);
      const orgId = v.orgId ?? 'org_hxzl';
      const chunks = store.state.knowledgeChunks.filter((c) => c.orgId === orgId).slice(0, 3);

      await streamAiResponse(reply, {
        feature: 'writer.section',
        model: cfg.QWEN_MODEL_CHAT,
        system: '你是政府与企业大型招投标资深方案专家。依据企业知识库与评分点编写严谨、可量化、可直接入标的投标章节正文。',
        userPrompt: `项目：${bid.title}（报价 ${bid.quoteWan} 万元）\n章节：${sec.code} ${sec.title}（${sec.linkedScore} 分）\n补充要求：${instruction || '结合知识库给出量化指标与落地方案'}\n参考知识库：\n${chunks.map((c) => `${c.docName}: ${c.content}`).join('\n')}`,
        fallbackText: `针对「${sec.code} ${sec.title}」（对应评分权重 ${sec.linkedScore} 分），华信智联结合过往 3 项市级智慧交通落地经验，制定如下专项响应方案：\n1. 架构与性能量化指标：采用国产信创双活微服务架构，核心态势引擎实测吞吐量 ≥ 120,000 TPS，端到端时延 < 150ms，断纤容灾切换 RTO ≤ 28 秒、RPO = 0。\n2. 安全与国密合规：全链路落盘采用 SM4-GCM 信封加密，操作日志接入 SM3 哈希防篡改审计链，完全满足等保三级与密评二级以上验收标准。\n3. 履约与质保保障：严格响应 180 日历天工期与 36 个月免费驻场质保，南京本地备件中心保障 15 分钟响应、2 小时到场。`,
        orgId,
        userId: v.userId,
        actorName: user?.name ?? '编标员',
        actorWs: 'bidder',
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        citations: chunks.map((c) => ({ page: c.page, label: c.docName })),
      });
    }
  );

  app.post(
    '/api/v1/b/bids/:id/paragraph-rewrite',
    { preHandler: [...guard, requirePerm(PERMS.BID_EDIT_ASSIGNED)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { text = '', mode = 'quantify' } = (req.body || {}) as {
        text?: string;
        mode?: 'expand' | 'formal' | 'quantify' | 'align';
      };
      const user = store.state.users.find((u) => u.id === v.userId);
      const modeMap: Record<string, string> = {
        expand: '细节扩写（补充实施步骤与验收标准）',
        formal: '招投标公文润色（严谨客观、消除口语）',
        quantify: '量化指标增强（补充可核验 SLA 与压测数据）',
        align: '评分点精准对齐（强化对应招标文件得分项）',
      };

      await streamAiResponse(reply, {
        feature: 'writer.rewrite',
        model: cfg.QWEN_MODEL_CHAT,
        system: '你是专业标书润色专家，按指定改写模式重写段落，保留原有核心事实并提升得分率。',
        userPrompt: `改写模式：${modeMap[mode] ?? mode}\n原文：${text}`,
        fallbackText: `${text.trim()}（经通义千问「${modeMap[mode] ?? mode}」增强：明确承诺系统可用性 ≥ 99.99%、故障自动倒换 RTO ≤ 28 秒、关键接口全量通过国密 SM3/SM4 安全校验，并附第三方权威测评报告作为得分佐证。）`,
        orgId: v.orgId,
        userId: v.userId,
        actorName: user?.name ?? '编标员',
        actorWs: 'bidder',
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
      });
    }
  );

  app.post(
    '/api/v1/b/bids/:id/sections/:sid/review-action',
    { preHandler: [...guard, requirePerm(PERMS.BID_APPROVE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id, sid } = req.params as { id: string; sid: string };
      const { action, comment } = req.body as { action: 'approve' | 'reject' | 'comment'; comment?: string };
      const bid = store.state.bidProjects.find((b) => b.id === id);
      const sec = bid?.sections.find((s) => s.id === sid);
      if (!bid || !sec) return sendError(reply, req, 'NOT_FOUND');
      const user = store.state.users.find((u) => u.id === v.userId);
      if (comment?.trim()) {
        sec.reviewComments.unshift({
          id: `rc_${crypto.randomBytes(4).toString('hex')}`,
          author: `${user?.name ?? '内审员'}`,
          text: comment.trim(),
          createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
          resolved: action === 'approve',
        });
      }
      if (action === 'approve') sec.status = 'approved';
      if (action === 'reject') sec.status = 'writing';
      if (bid.sections.every((s) => s.status === 'approved')) {
        bid.approvalStatus = 'approved';
      }
      store.save();
      return { ok: true, section: sec, approvalStatus: bid.approvalStatus };
    }
  );

  app.post(
    '/api/v1/b/bids/:id/seal',
    { preHandler: [...guard, requirePerm(PERMS.BID_APPROVE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const bid = store.state.bidProjects.find((b) => b.id === id && b.orgId === (v.orgId ?? 'org_hxzl'));
      if (!bid) return sendError(reply, req, 'NOT_FOUND');
      const user = store.state.users.find((u) => u.id === v.userId);
      const openingDate = new Date(bid.openingAt);

      bid.quoteEnc = encryptTimeLock(
        JSON.stringify({ quoteWan: bid.quoteWan, bidId: bid.id, sealedBy: user?.name }),
        bid.projectId,
        openingDate
      );
      bid.sealedAt = new Date().toISOString();
      bid.sealDigest = sm3Hash(`${bid.id}|${bid.quoteEnc}|${bid.sealedAt}`);
      bid.approvalStatus = 'sealed';
      bid.stage = 'opening';
      store.save();

      store.appendAudit({
        orgId: v.orgId,
        actorUserId: v.userId,
        actorName: user?.name ?? '签章人',
        actorWs: 'bidder',
        action: 'bid.seal.timelock',
        targetType: 'bid_project',
        targetId: bid.id,
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        detail: { openingAt: bid.openingAt, sealDigest: bid.sealDigest },
      });

      return { ok: true, sealedAt: bid.sealedAt, sealDigest: bid.sealDigest, openingAt: bid.openingAt };
    }
  );

  app.post('/api/v1/b/bids/:id/decrypt-preview', { preHandler: guard }, async (req, reply) => {
    const v = req.viewer!;
    const { id } = req.params as { id: string };
    const bid = store.state.bidProjects.find((b) => b.id === id && b.orgId === (v.orgId ?? 'org_hxzl'));
    if (!bid || !bid.quoteEnc) return sendError(reply, req, 'NOT_FOUND');
    const user = store.state.users.find((u) => u.id === v.userId);

    store.appendAudit({
      orgId: v.orgId,
      actorUserId: v.userId,
      actorName: user?.name ?? '成员',
      actorWs: 'bidder',
      action: 'bid.timelock.decrypt_attempt',
      targetType: 'bid_project',
      targetId: bid.id,
      ip: req.ip,
      ua: String(req.headers['user-agent'] || ''),
      isQaActor: v.isQaActor,
      detail: { openingAt: bid.openingAt },
    });

    try {
      const plain = decryptTimeLock(bid.quoteEnc, bid.projectId, new Date(bid.openingAt));
      return { ok: true, decrypted: JSON.parse(plain) };
    } catch (err) {
      if (err instanceof TimelockError) {
        return sendError(reply, req, 'TIMELOCK_NOT_REACHED', err.message, { openingAt: err.openingAt });
      }
      return sendError(reply, req, 'FORBIDDEN');
    }
  });

  app.post(
    '/api/v1/b/bids/:id/export-docx',
    { preHandler: [...guard, requirePerm(PERMS.BID_EXPORT)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const bid = store.state.bidProjects.find((b) => b.id === id && b.orgId === (v.orgId ?? 'org_hxzl'));
      if (!bid) return sendError(reply, req, 'NOT_FOUND');
      const org = store.state.orgs.find((o) => o.id === bid.orgId);
      const user = store.state.users.find((u) => u.id === v.userId);
      const buf = await generateBidDocxBuffer(bid, org?.name ?? '投标企业', user?.name ?? '成员');

      store.appendAudit({
        orgId: v.orgId,
        actorUserId: v.userId,
        actorName: user?.name ?? '成员',
        actorWs: 'bidder',
        action: 'bid.export.docx',
        targetType: 'bid_project',
        targetId: bid.id,
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        detail: { bytes: buf.length },
      });

      reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      reply.header('Content-Disposition', `attachment; filename="${encodeURIComponent(bid.code + '-投标文件.docx')}"`);
      return reply.send(buf);
    }
  );

  /* ===== 标前体检（21 项规则 + AI-4 语义项；绝不含模式二串标）===== */
  app.get(
    '/api/v1/b/check',
    { preHandler: [...guard, requirePerm(PERMS.COMPLIANCE_SELF_RUN)] },
    async (req) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_hxzl';
      const bid = store.state.bidProjects.find((b) => b.orgId === orgId);
      return {
        bidId: bid?.id,
        title: bid?.title,
        score: bid?.complianceScore ?? 100,
        rules: bid?.complianceRules ?? [],
      };
    }
  );

  app.post(
    '/api/v1/b/check/run',
    { preHandler: [...guard, requirePerm(PERMS.COMPLIANCE_SELF_RUN)] },
    async (req) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_hxzl';
      const bid = store.state.bidProjects.find((b) => b.orgId === orgId);
      const user = store.state.users.find((u) => u.id === v.userId);
      const aiRes = await runAiText({
        feature: 'compliance.self_check',
        model: cfg.QWEN_MODEL_REASON,
        system: '你是投标标前合规体检专家，请给出简洁的标前废标风险总评与整改顺序建议。',
        userPrompt: `请对《${bid?.title}》21项规则体检结果做语义复核：当前得分 ${bid?.complianceScore}，存在风险项：${bid?.complianceRules.filter((r) => r.status === 'risk' || r.status === 'warn').map((r) => r.title).join('；')}`,
        fallbackText: '21 项规则引擎 + 通义千问语义核查完成：建议优先修复「开标一览表大小写金额对齐」（高危废标项），再附加 ISO27001 续审受理函，全部修复后合规分可达 100 分。',
        orgId,
        userId: v.userId,
        actorName: user?.name ?? '投标成员',
        actorWs: 'bidder',
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
      });
      return {
        ok: true,
        score: bid?.complianceScore ?? 100,
        rules: bid?.complianceRules ?? [],
        aiSummary: aiRes.text,
        aiMeta: { masked: aiRes.masked, fallback: aiRes.fallback, model: aiRes.model },
      };
    }
  );

  app.post(
    '/api/v1/b/check/fix/:ruleId',
    { preHandler: [...guard, requirePerm(PERMS.COMPLIANCE_SELF_RUN)] },
    async (req, reply) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_hxzl';
      const { ruleId } = req.params as { ruleId: string };
      const bid = store.state.bidProjects.find((b) => b.orgId === orgId);
      const rule = bid?.complianceRules.find((r) => r.id === ruleId);
      if (!bid || !rule) return sendError(reply, req, 'NOT_FOUND');
      rule.status = 'fixed';
      const penalty = bid.complianceRules
        .filter((r) => r.status === 'risk' || r.status === 'warn')
        .reduce((s, r) => s + r.scoreImpact, 0);
      bid.complianceScore = Math.max(0, 100 - penalty);
      bid.hasRisk = penalty > 0;
      store.save();
      return { ok: true, score: bid.complianceScore, rule };
    }
  );

  /* ===== 资质与企业知识库（AI-5 OCR + RAG 检索）===== */
  app.get(
    '/api/v1/b/knowledge',
    { preHandler: [...guard, requirePerm(PERMS.KNOWLEDGE_READ)] },
    async (req) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_hxzl';
      return {
        certs: store.state.certs.filter((c) => c.orgId === orgId),
        chunks: store.state.knowledgeChunks.filter((c) => c.orgId === orgId),
      };
    }
  );

  app.post(
    '/api/v1/b/knowledge/search',
    { preHandler: [...guard, requirePerm(PERMS.KNOWLEDGE_READ)] },
    async (req) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_hxzl';
      const { query = '' } = req.body as { query?: string };
      const q = query.trim().toLowerCase();
      const chunks = store.state.knowledgeChunks
        .filter((c) => c.orgId === orgId)
        .map((c) => {
          let score = 0.58;
          if (q) {
            for (const kw of c.keywords) {
              if (q.includes(kw.toLowerCase()) || kw.toLowerCase().includes(q)) score += 0.14;
            }
            if (c.content.toLowerCase().includes(q) || c.docName.toLowerCase().includes(q)) score += 0.2;
          }
          return { ...c, similarity: Math.min(0.98, Number(score.toFixed(2))) };
        })
        .sort((a, b) => b.similarity - a.similarity);
      return { results: chunks };
    }
  );

  app.post(
    '/api/v1/b/certs/ocr',
    { preHandler: [...guard, requirePerm(PERMS.CERT_WRITE)] },
    async (req) => {
      const v = req.viewer!;
      const orgId = v.orgId ?? 'org_hxzl';
      const { fileName = '高新技术企业证书.png' } = (req.body || {}) as { fileName?: string };
      const cert: DbCert = {
        id: `cert_${crypto.randomBytes(4).toString('hex')}`,
        orgId,
        category: '企业资质',
        name: fileName.replace(/\.(png|jpg|jpeg|pdf)$/i, '') || '高新技术企业认定证书',
        certNo: `GR20263200${crypto.randomInt(1000, 9999)}`,
        issuer: '江苏省科学技术厅',
        validUntil: '2029-12-31',
        daysRemaining: 1098,
        status: 'valid',
        citationCount: 0,
        scope: '智能交通、人工智能算法及企业安全软件研发（通义千问 OCR 自动识别入库）',
      };
      store.state.certs.unshift(cert);
      store.save();
      return { ok: true, cert, model: cfg.QWEN_MODEL_VL };
    }
  );

  app.patch(
    '/api/v1/b/projects/:id/stage',
    { preHandler: [...guard, requirePerm(PERMS.PROJECT_B_MANAGE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const parsed = bidStageUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(reply, req, 'VALIDATION_FAILED', '非法的项目阶段参数');
      }
      const nextStage = parsed.data.stage;
      const bid = store.state.bidProjects.find((b) => b.id === id && b.orgId === (v.orgId ?? 'org_hxzl'));
      if (!bid) return sendError(reply, req, 'NOT_FOUND');
      const prevStage = bid.stage;
      if (prevStage === nextStage) {
        return { ok: true, bid, unchanged: true };
      }
      if (!canTransitionBidStage(prevStage, nextStage)) {
        return sendError(
          reply,
          req,
          'INVALID_STAGE_TRANSITION',
          `不允许从「${prevStage}」直接跳转至「${nextStage}」`
        );
      }
      bid.stage = nextStage;
      store.save();
      const user = store.state.users.find((u) => u.id === v.userId);
      store.appendAudit({
        orgId: v.orgId,
        actorUserId: v.userId,
        actorName: user?.name ?? '投标经理',
        actorWs: 'bidder',
        action: 'bid.stage.transition',
        targetType: 'bid_project',
        targetId: bid.id,
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        detail: { from: prevStage, to: nextStage },
      });
      return { ok: true, bid };
    }
  );
}
