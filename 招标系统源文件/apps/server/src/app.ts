import crypto from 'node:crypto';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import { cfg } from './config.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { orgsRoutes } from './modules/orgs/orgs.routes.js';
import { adminRoutes } from './modules/admin/admin.routes.js';
import { bidderRoutes } from './modules/bidder/bidder.routes.js';
import { agencyRoutes } from './modules/agency/agency.routes.js';
import { expertRoutes } from './modules/expert/expert.routes.js';
import { runAiText } from './modules/ai/qwen.js';
import { LAW_LIBRARY } from './modules/ai/lawLibrary.js';

export async function buildApp() {
  const app = Fastify({
    logger: cfg.NODE_ENV === 'test' ? false : { level: 'info' },
  });

  app.addHook('onRequest', async (req, reply) => {
    req.requestId = `req_${crypto.randomBytes(6).toString('hex')}`;
    reply.header('X-Request-Id', req.requestId);
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  await app.register(cookie);
  await app.register(multipart, { limits: { fileSize: 15 * 1024 * 1024 } });
  await app.register(rateLimit, {
    max: 300,
    timeWindow: '1 minute',
  });

  app.setErrorHandler((err, req, reply) => {
    const status = (err as { statusCode?: number }).statusCode || 500;
    const code = (err as { code?: string }).code || (status === 429 ? 'RATE_LIMITED' : 'VALIDATION_FAILED');
    reply.status(status).send({
      code,
      message: err instanceof Error ? err.message : '服务器内部错误',
      requestId: req.requestId || 'req_err',
    });
  });

  await app.register(authRoutes);
  await app.register(orgsRoutes);
  await app.register(adminRoutes);
  await app.register(bidderRoutes);
  await app.register(agencyRoutes);
  await app.register(expertRoutes);

  /* ===== 千问开放生态 Skill 回调接口（03 §6.6 加分项）===== */
  app.post('/api/v1/open/skills/tender-read', async (req) => {
    const { text = '' } = (req.body || {}) as { text?: string };
    const res = await runAiText({
      feature: 'skill.tender_read',
      model: cfg.QWEN_MODEL_LONG,
      system: '你是 KaiDo 智采「招标文件速读」Skill，提炼废标红线与评分要点。',
      userPrompt: text || '请分析招标文件核心条款',
      fallbackText: '【KaiDo 速读 Skill】检出最高限价、保证金基本户转出、工期与质保期等核心星号废标红线。',
      orgId: null,
      userId: 'skill_gateway',
      actorName: 'Qwen Skill Gateway',
      actorWs: 'open_skill',
      ip: req.ip,
      ua: String(req.headers['user-agent'] || ''),
      isQaActor: false,
    });
    return { ok: true, result: res.text, masked: res.masked, fallback: res.fallback };
  });

  app.post('/api/v1/open/skills/doc-review', async (req) => {
    const { text = '' } = (req.body || {}) as { text?: string };
    const res = await runAiText({
      feature: 'skill.doc_review',
      model: cfg.QWEN_MODEL_REASON,
      system: `你是 KaiDo 智采「招标文件合规审查」Skill。仅引用法规库：\n${LAW_LIBRARY.map((l) => `${l.lawName}${l.article}:${l.text}`).join('\n')}`,
      userPrompt: text || '请审查招标文件草稿是否存在排斥性条款',
      fallbackText: '【KaiDo 合规审查 Skill】依据《招标投标法实施条例》第三十二条，建议核查品牌指定与地域注册年限限制。',
      orgId: null,
      userId: 'skill_gateway',
      actorName: 'Qwen Skill Gateway',
      actorWs: 'open_skill',
      ip: req.ip,
      ua: String(req.headers['user-agent'] || ''),
      isQaActor: false,
    });
    return { ok: true, result: res.text, masked: res.masked, fallback: res.fallback };
  });

  app.get('/healthz', async () => ({ ok: true, service: 'kaido-server', time: new Date().toISOString() }));

  return app;
}
