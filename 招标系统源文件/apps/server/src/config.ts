import { z } from 'zod';
import path from 'node:path';

const envSchema = z.object({
  PORT: z.coerce.number().default(8787),
  HOST: z.string().default('127.0.0.1'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DEMO_MODE: z.string().default('true'),
  ENABLE_ROOT_QA: z.string().default('true'),
  SMS_PROVIDER: z.enum(['console', 'aliyun']).default('console'),
  SQLITE_PATH: z.string().default(path.resolve(process.cwd(), 'storage', 'kaido.db')),
  KD_CIPHER: z.enum(['aes-256-gcm', 'sm4-gcm']).default('aes-256-gcm'),
  KD_MASTER_KEY: z
    .string()
    .default('8f2a9c4e1b7d3065f1a8e2c4d9b07351a4c6e8f0123456789abcdef012345678'),
  KD_HASH_KEY: z
    .string()
    .default('3c9e1a7f5b2d8046e1c3a5f7b9d02468f0e2c4a6b8d0135792468ace13579bdf'),
  KD_JWT_SECRET: z
    .string()
    .default('kaido-v1-dev-jwt-secret-change-in-production-2026'),
  QWEN_API_KEY: z.string().default(''),
  QWEN_BASE_URL: z
    .string()
    .default('https://dashscope.aliyuncs.com/compatible-mode/v1'),
  QWEN_MODEL_CHAT: z.string().default('qwen-plus'),
  QWEN_MODEL_LONG: z.string().default('qwen-long'),
  QWEN_MODEL_REASON: z.string().default('qwen-max'),
  QWEN_MODEL_VL: z.string().default('qwen-vl-ocr'),
  QWEN_MODEL_EMBED: z.string().default('text-embedding-v4'),
  QWEN_EMBED_DIM: z.coerce.number().default(1024),
  AI_FALLBACK: z.enum(['auto', 'off', 'force']).default('auto'),
});

const parsed = envSchema.parse(process.env);

export const cfg = {
  ...parsed,
  demoMode: parsed.DEMO_MODE === 'true',
  enableRootQa: parsed.ENABLE_ROOT_QA === 'true',
};
