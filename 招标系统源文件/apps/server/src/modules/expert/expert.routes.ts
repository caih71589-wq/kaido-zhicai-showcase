import type { FastifyInstance } from 'fastify';
import { PERMS, reviewScoreSchema } from '@kaido/shared';
import { cfg } from '../../config.js';
import { store } from '../../db/store.js';
import { authenticate, requirePerm, requireWs, sendError } from '../../auth/guard.js';
import { streamAiResponse } from '../ai/qwen.js';

function isWithinWindow(startIso: string, endIso: string, now = Date.now()): boolean {
  return now >= new Date(startIso).getTime() && now <= new Date(endIso).getTime();
}

export async function expertRoutes(app: FastifyInstance) {
  const guard = [authenticate, requireWs('expert')];

  app.get(
    '/api/v1/e/tasks',
    { preHandler: [...guard, requirePerm(PERMS.REVIEW_READ_ASSIGNED)] },
    async (req) => {
      const v = req.viewer!;
      const now = Date.now();
      const tasks = store.state.reviewAssignments
        .filter((a) => a.expertUserId === v.userId)
        .map((a) => {
          const inWindow = isWithinWindow(a.windowStart, a.windowEnd, now);
          const totalPairs = a.bidders.length * a.criteria.length;
          const scoredPairs = Object.keys(a.scores).length;
          return {
            id: a.id,
            projectId: a.projectId,
            projectCode: a.projectCode,
            projectTitle: a.projectTitle,
            isLeader: a.isLeader,
            windowStart: a.windowStart,
            windowEnd: a.windowEnd,
            inWindow,
            remainingSec: Math.max(0, Math.floor((new Date(a.windowEnd).getTime() - now) / 1000)),
            pledgeSigned: Boolean(a.pledgeSignedAt),
            status: a.status,
            progressPct: totalPairs > 0 ? Math.round((scoredPairs / totalPairs) * 100) : 0,
            scoredPairs,
            totalPairs,
          };
        });
      return { tasks };
    }
  );

  app.get(
    '/api/v1/e/tasks/:id',
    { preHandler: [...guard, requirePerm(PERMS.REVIEW_READ_ASSIGNED)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const { mode = 'pledge' } = req.query as { mode?: string };
      const task = store.state.reviewAssignments.find((a) => a.id === id && a.expertUserId === v.userId);
      if (!task) return sendError(reply, req, 'NOT_FOUND');

      if (!isWithinWindow(task.windowStart, task.windowEnd)) {
        return sendError(reply, req, 'REVIEW_WINDOW_CLOSED');
      }
      if (mode === 'review' && !task.pledgeSignedAt) {
        return sendError(reply, req, 'PLEDGE_REQUIRED');
      }

      // 防锚定核心控制：专家提交该项分数前，后端绝不下发 aiRefScore / aiRefReason！
      const safeCriteria = task.criteria.map((c) => {
        const revealedAiRef: Record<string, { score: number; reason: string; page: number }> = {};
        for (const b of task.bidders) {
          const scoreKey = `${b.key}:${c.id}`;
          if (task.scores[scoreKey]) {
            revealedAiRef[b.key] = c.aiRef[b.key];
          }
        }
        return {
          id: c.id,
          name: c.name,
          category: c.category,
          maxScore: c.maxScore,
          rule: c.rule,
          revealedAiRef,
        };
      });

      const tenderDoc = store.state.tenderDocs[0];

      return {
        id: task.id,
        projectId: task.projectId,
        projectCode: task.projectCode,
        projectTitle: task.projectTitle,
        isLeader: task.isLeader,
        windowStart: task.windowStart,
        windowEnd: task.windowEnd,
        remainingSec: Math.max(0, Math.floor((new Date(task.windowEnd).getTime() - Date.now()) / 1000)),
        pledgeSignedAt: task.pledgeSignedAt,
        status: task.status,
        // 暗标脱敏：签署承诺书进入评审后，响应 JSON 中严禁再下发 realName
        bidders: task.bidders.map((b) =>
          task.pledgeSignedAt || mode === 'review'
            ? {
                key: b.key,
                label: b.anonymousLabel,
                quoteWan: b.quoteWan,
              }
            : {
                key: b.key,
                label: b.realName,
                realName: b.realName,
                quoteWan: b.quoteWan,
              }
        ),
        criteria: safeCriteria,
        scores: task.scores,
        opinionDraft: task.opinionDraft,
        opinionSignedAt: task.opinionSignedAt,
        referencePages: tenderDoc?.pageTexts ?? [],
      };
    }
  );

  app.post(
    '/api/v1/e/tasks/:id/pledge',
    { preHandler: [...guard, requirePerm(PERMS.REVIEW_SIGN)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const body = req.body as {
        confirmedBidders?: string[];
        confidentialityAccepted?: boolean;
        signatureDataUrl?: string;
      };
      const task = store.state.reviewAssignments.find((a) => a.id === id && a.expertUserId === v.userId);
      if (!task) return sendError(reply, req, 'NOT_FOUND');
      if (!isWithinWindow(task.windowStart, task.windowEnd)) {
        return sendError(reply, req, 'REVIEW_WINDOW_CLOSED');
      }
      if (!body.confidentialityAccepted || (body.confirmedBidders?.length ?? 0) < task.bidders.length) {
        return sendError(reply, req, 'VALIDATION_FAILED', '请逐家确认无利害关系并勾选保密承诺');
      }
      if (!body.signatureDataUrl || body.signatureDataUrl.length < 40) {
        return sendError(reply, req, 'VALIDATION_FAILED', '请在签名板完成手写电子签名');
      }

      task.pledgeSignedAt = new Date().toISOString();
      task.pledgeDetail = {
        confirmedBidders: body.confirmedBidders ?? [],
        confidentialityAccepted: true,
        signatureDataUrl: body.signatureDataUrl,
      };
      task.status = 'SIGNED';
      store.save();

      store.appendAudit({
        orgId: null,
        actorUserId: v.userId,
        actorName: task.expertName,
        actorWs: 'expert',
        action: 'review.pledge.sign',
        targetType: 'review_assignment',
        targetId: task.id,
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        detail: { projectId: task.projectId, bidderCount: task.bidders.length },
      });

      return { ok: true, pledgeSignedAt: task.pledgeSignedAt };
    }
  );

  app.put(
    '/api/v1/e/tasks/:id/scores',
    { preHandler: [...guard, requirePerm(PERMS.REVIEW_SCORE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const parsed = reviewScoreSchema.safeParse(req.body);
      if (!parsed.success) {
        return sendError(reply, req, 'VALIDATION_FAILED', parsed.error.issues[0]?.message);
      }
      const task = store.state.reviewAssignments.find((a) => a.id === id && a.expertUserId === v.userId);
      if (!task) return sendError(reply, req, 'NOT_FOUND');
      if (!isWithinWindow(task.windowStart, task.windowEnd)) {
        return sendError(reply, req, 'REVIEW_WINDOW_CLOSED');
      }
      if (!task.pledgeSignedAt) {
        return sendError(reply, req, 'PLEDGE_REQUIRED');
      }

      const { bidderKey, criterionId, score, reason } = parsed.data;
      const criterion = task.criteria.find((c) => c.id === criterionId);
      if (!criterion) return sendError(reply, req, 'NOT_FOUND');
      if (score < 0 || score > criterion.maxScore) {
        return sendError(reply, req, 'VALIDATION_FAILED', `分值须在 0 至 ${criterion.maxScore} 分之间`);
      }

      const aiRef = criterion.aiRef[bidderKey];
      const diff = aiRef ? Math.abs(score - aiRef.score) : 0;
      const deviationPct = criterion.maxScore > 0 ? Math.round((diff / criterion.maxScore) * 100) : 0;
      const needsReason = deviationPct >= 20;

      const scoreKey = `${bidderKey}:${criterionId}`;
      task.scores[scoreKey] = {
        bidderKey,
        criterionId,
        score,
        reason: reason?.trim(),
        submittedAt: new Date().toISOString(),
        deviationPct,
        needsReason,
      };
      store.save();

      store.appendAudit({
        orgId: null,
        actorUserId: v.userId,
        actorName: task.expertName,
        actorWs: 'expert',
        action: 'review.score.submit',
        targetType: 'review_score',
        targetId: `${task.id}:${scoreKey}`,
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
        detail: { score, deviationPct, needsReason },
      });

      // 提交后解锁并返回 AI-9 参考分与偏差提醒（不强制改分）
      return {
        ok: true,
        saved: task.scores[scoreKey],
        aiRef,
        deviationPct,
        needsReason,
      };
    }
  );

  app.post(
    '/api/v1/e/tasks/:id/opinion',
    { preHandler: [...guard, requirePerm(PERMS.REVIEW_SCORE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const { notes = '' } = (req.body || {}) as { notes?: string };
      const task = store.state.reviewAssignments.find((a) => a.id === id && a.expertUserId === v.userId);
      if (!task) return sendError(reply, req, 'NOT_FOUND');
      if (!task.pledgeSignedAt) return sendError(reply, req, 'PLEDGE_REQUIRED');

      const totals = task.bidders.map((b) => {
        const sum = task.criteria.reduce((acc, c) => acc + (task.scores[`${b.key}:${c.id}`]?.score ?? 0), 0);
        return `${b.anonymousLabel}：${sum.toFixed(1)} 分`;
      });

      const fallback = `【独立评审个人意见】\n项目：${task.projectTitle}（${task.projectCode}）\n评审专家：${task.expertName}\n\n一、总体评分结论\n经逐项独立审阅投标文件技术与商务响应，各暗标主体综合技术/商务得分如下：${totals.join('；')}。\n\n二、关键亮点与差异说明\n1. 投标人 A 在同城双活容灾（RTO ≤ 28s）及国密 SM3/SM4 安全架构方面量化指标详实，完全响应实质性条款。\n2. 投标人 B、C 在信创兼容与多路口 AI 信控算法实证数据方面存在一定不足，已按评分细则客观扣分。\n${notes ? `3. 专家补充批注：${notes}\n` : ''}\n三、合规声明\n本意见基于专家独立判断形成，不存在利益冲突或外部干预。`;

      task.opinionDraft = fallback;
      store.save();

      await streamAiResponse(reply, {
        feature: 'review.opinion',
        model: cfg.QWEN_MODEL_CHAT,
        system: '你是评标专家个人评审意见辅助撰写助手，客观严谨，忠实反映专家独立打分结果。',
        userPrompt: `专家打分汇总：${totals.join('；')}\n专家批注：${notes}`,
        fallbackText: fallback,
        orgId: null,
        userId: v.userId,
        actorName: task.expertName,
        actorWs: 'expert',
        ip: req.ip,
        ua: String(req.headers['user-agent'] || ''),
        isQaActor: v.isQaActor,
      });
    }
  );

  app.get(
    '/api/v1/e/tasks/:id/summary',
    { preHandler: [...guard, requirePerm(PERMS.REVIEW_SUMMARIZE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const task = store.state.reviewAssignments.find((a) => a.id === id && a.expertUserId === v.userId);
      if (!task) return sendError(reply, req, 'NOT_FOUND');

      const ranking = task.bidders
        .map((b) => {
          const techBiz = task.criteria.reduce((acc, c) => acc + (task.scores[`${b.key}:${c.id}`]?.score ?? c.aiRef[b.key].score), 0);
          const minQuote = Math.min(...task.bidders.map((x) => x.quoteWan));
          const priceScore = Number(((minQuote / b.quoteWan) * 30).toFixed(2));
          const totalScore = Number((techBiz + priceScore).toFixed(2));
          return {
            key: b.key,
            anonymousLabel: b.anonymousLabel,
            quoteWan: b.quoteWan,
            techBizScore: Number(techBiz.toFixed(2)),
            priceScore,
            totalScore,
          };
        })
        .sort((a, b) => b.totalScore - a.totalScore);

      return {
        taskId: task.id,
        projectTitle: task.projectTitle,
        ranking,
        summarySignedAt: task.summarySignedAt,
      };
    }
  );

  app.post(
    '/api/v1/e/tasks/:id/summary/sign',
    { preHandler: [...guard, requirePerm(PERMS.REVIEW_SUMMARIZE)] },
    async (req, reply) => {
      const v = req.viewer!;
      const { id } = req.params as { id: string };
      const task = store.state.reviewAssignments.find((a) => a.id === id && a.expertUserId === v.userId);
      if (!task) return sendError(reply, req, 'NOT_FOUND');
      task.summarySignedAt = new Date().toISOString();
      task.status = 'SUBMITTED';
      store.save();
      return { ok: true, summarySignedAt: task.summarySignedAt };
    }
  );
}
