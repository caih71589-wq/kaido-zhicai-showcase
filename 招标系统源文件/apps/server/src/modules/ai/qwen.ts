import crypto from 'node:crypto';
import type { FastifyReply } from 'fastify';
import OpenAI from 'openai';
import { cfg } from '../../config.js';
import { store } from '../../db/store.js';
import { maskSensitiveText, unmaskSensitiveText } from './masking.js';

let clientInstance: OpenAI | null = null;

function getQwenClient(): OpenAI | null {
  if (!cfg.QWEN_API_KEY || cfg.AI_FALLBACK === 'force') return null;
  if (!clientInstance) {
    clientInstance = new OpenAI({
      apiKey: cfg.QWEN_API_KEY,
      baseURL: cfg.QWEN_BASE_URL,
      timeout: 60_000,
      maxRetries: 1,
    });
  }
  return clientInstance;
}

export interface RunAiTextOptions {
  feature: string;
  model?: string;
  system: string;
  userPrompt: string;
  fallbackText: string;
  orgId: string | null;
  userId: string;
  actorName: string;
  actorWs: string | null;
  ip: string;
  ua: string;
  isQaActor: boolean;
  orgNames?: string[];
  citations?: Array<{ page: number; anchor?: string; label?: string }>;
}

export interface RunAiTextResult {
  text: string;
  masked: number;
  breakdown: Record<string, number>;
  fallback: boolean;
  model: string;
  latencyMs: number;
  citations: Array<{ page: number; anchor?: string; label?: string }>;
}

function getOrgPolicy(orgId: string | null) {
  const org = orgId ? store.state.orgs.find((o) => o.id === orgId) : undefined;
  return {
    org,
    policy: org?.policy.aiOutboundPolicy ?? 'mask_cloud',
  };
}

export async function runAiText(opts: RunAiTextOptions): Promise<RunAiTextResult> {
  const start = Date.now();
  const model = opts.model ?? cfg.QWEN_MODEL_CHAT;
  const { org, policy } = getOrgPolicy(opts.orgId);

  const allOrgNames = [
    ...(opts.orgNames ?? []),
    ...store.state.orgs.map((o) => o.name),
  ];
  const masked = maskSensitiveText(opts.userPrompt, { orgNames: allOrgNames, policy });

  let output = '';
  let usedFallback = false;

  const client = policy === 'local_only' ? null : getQwenClient();
  if (client) {
    try {
      const resp = await client.chat.completions.create({
        model,
        temperature: 0.3,
        messages: [
          { role: 'system', content: opts.system },
          { role: 'user', content: masked.maskedText },
        ],
      });
      const raw = resp.choices[0]?.message?.content ?? '';
      output = unmaskSensitiveText(raw, masked.mapping);
    } catch {
      if (cfg.AI_FALLBACK === 'off') throw new Error('AI_UPSTREAM_ERROR');
      usedFallback = true;
      output = opts.fallbackText;
    }
  } else {
    usedFallback = true;
    output = opts.fallbackText;
  }

  const latencyMs = Date.now() - start;
  const inTokens = Math.max(120, Math.round(masked.maskedText.length * 0.7));
  const outTokens = Math.max(80, Math.round(output.length * 0.7));

  store.state.aiCallLogs.unshift({
    id: `acl_${crypto.randomBytes(6).toString('hex')}`,
    orgId: opts.orgId,
    userId: opts.userId,
    feature: opts.feature,
    model: usedFallback ? `${model} (fallback)` : model,
    inTokens,
    outTokens,
    masked: masked.maskedCount,
    latencyMs,
    fallback: usedFallback,
    createdAt: new Date().toISOString(),
  });
  if (org) {
    org.aiTokenUsedToday += inTokens + outTokens;
  }
  store.save();

  store.appendAudit({
    orgId: opts.orgId,
    actorUserId: opts.userId,
    actorName: opts.actorName,
    actorWs: opts.actorWs,
    action: `ai.${opts.feature}`,
    targetType: 'ai_call',
    targetId: opts.feature,
    ip: opts.ip,
    ua: opts.ua,
    isQaActor: opts.isQaActor,
    detail: {
      model,
      inTokens,
      outTokens,
      masked: masked.maskedCount,
      fallback: usedFallback,
      policy,
    },
  });

  return {
    text: output,
    masked: masked.maskedCount,
    breakdown: masked.breakdown,
    fallback: usedFallback,
    model,
    latencyMs,
    citations: opts.citations ?? [],
  };
}

export async function streamAiResponse(reply: FastifyReply, opts: RunAiTextOptions) {
  reply.raw.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  const sendEvent = (event: string, data: unknown) => {
    reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const start = Date.now();
    const model = opts.model ?? cfg.QWEN_MODEL_CHAT;
    const { org, policy } = getOrgPolicy(opts.orgId);
    const allOrgNames = [...(opts.orgNames ?? []), ...store.state.orgs.map((o) => o.name)];
    const masked = maskSensitiveText(opts.userPrompt, { orgNames: allOrgNames, policy });

    let full = '';
    let usedFallback = false;
    const client = policy === 'local_only' ? null : getQwenClient();

    if (client) {
      try {
        const stream = await client.chat.completions.create({
          model,
          stream: true,
          temperature: 0.3,
          messages: [
            { role: 'system', content: opts.system },
            { role: 'user', content: masked.maskedText },
          ],
        });
        for await (const chunk of stream) {
          const delta = chunk.choices[0]?.delta?.content ?? '';
          if (!delta) continue;
          full += delta;
          sendEvent('delta', { t: unmaskSensitiveText(delta, masked.mapping) });
        }
      } catch {
        if (cfg.AI_FALLBACK === 'off') {
          sendEvent('error', { code: 'AI_UPSTREAM_ERROR', message: '通义千问上游调用失败' });
          reply.raw.end();
          return;
        }
        usedFallback = true;
      }
    } else {
      usedFallback = true;
    }

    if (usedFallback) {
      const text = opts.fallbackText;
      full = text;
      const chunkSize = 18;
      for (let i = 0; i < text.length; i += chunkSize) {
        sendEvent('delta', { t: text.slice(i, i + chunkSize) });
        await new Promise((r) => setTimeout(r, 16));
      }
    }

    const latencyMs = Date.now() - start;
    const inTokens = Math.max(120, Math.round(masked.maskedText.length * 0.7));
    const outTokens = Math.max(80, Math.round(full.length * 0.7));

    store.state.aiCallLogs.unshift({
      id: `acl_${crypto.randomBytes(6).toString('hex')}`,
      orgId: opts.orgId,
      userId: opts.userId,
      feature: opts.feature,
      model: usedFallback ? `${model} (fallback)` : model,
      inTokens,
      outTokens,
      masked: masked.maskedCount,
      latencyMs,
      fallback: usedFallback,
      createdAt: new Date().toISOString(),
    });
    if (org) org.aiTokenUsedToday += inTokens + outTokens;
    store.save();

    store.appendAudit({
      orgId: opts.orgId,
      actorUserId: opts.userId,
      actorName: opts.actorName,
      actorWs: opts.actorWs,
      action: `ai.${opts.feature}`,
      targetType: 'ai_stream',
      targetId: opts.feature,
      ip: opts.ip,
      ua: opts.ua,
      isQaActor: opts.isQaActor,
      detail: {
        model,
        inTokens,
        outTokens,
        masked: masked.maskedCount,
        fallback: usedFallback,
      },
    });

    sendEvent('done', {
      citations: opts.citations ?? [],
      masked: masked.maskedCount,
      breakdown: masked.breakdown,
      fallback: usedFallback,
      model,
      latencyMs,
    });
  } catch (err) {
    sendEvent('error', {
      code: 'AI_UPSTREAM_ERROR',
      message: err instanceof Error ? err.message : 'AI 生成异常',
    });
  } finally {
    reply.raw.end();
  }
}
