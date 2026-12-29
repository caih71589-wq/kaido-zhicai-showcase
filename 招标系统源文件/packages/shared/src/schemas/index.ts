import { z } from 'zod';
import { isValidUSCC } from '../uscc.js';

export const loginSchema = z.object({
  type: z.enum(['password', 'sms', 'employee']),
  dialCode: z.string().regex(/^\+\d{1,4}$/).default('+86'),
  phone: z.string().optional(),
  encryptedPassword: z.string().optional(),
  password: z.string().optional(),
  keyId: z.string().optional(),
  nonce: z.string().optional(),
  timestamp: z.number().optional(),
  smsCode: z.string().optional(),
  orgCode: z.string().optional(),
  employeeNo: z.string().optional(),
  deviceFp: z.string().default('web-client'),
  trustDevice: z.boolean().optional(),
  captchaId: z.string().optional(),
  captchaCode: z.string().optional(),
});

export const registerSchema = z.object({
  dialCode: z.string().regex(/^\+\d{1,4}$/).default('+86'),
  phone: z.string().min(7).max(15),
  smsCode: z.string().length(6),
  name: z.string().min(2).max(40),
  encryptedPassword: z.string().optional(),
  password: z.string().min(8).optional(),
  keyId: z.string().optional(),
  nonce: z.string().optional(),
  timestamp: z.number().optional(),
});

export const orgApplySchema = z.object({
  type: z.enum(['BIDDER', 'AGENCY', 'TENDERER']),
  name: z.string().min(2).max(120),
  uscc: z.string().refine(isValidUSCC, '统一社会信用代码校验位不正确'),
  legalRep: z.string().min(2).max(40),
  address: z.string().min(4).max(200),
  establishedDate: z.string().optional(),
  authLetterFileName: z.string().optional(),
});

export const memberCreateSchema = z.object({
  employeeNo: z.string().min(2).max(32),
  name: z.string().min(2).max(40),
  dialCode: z.string().default('+86'),
  phone: z.string().min(7).max(15),
  role: z.string().min(2),
  department: z.string().default('投标部'),
});

export const orgSecurityPolicySchema = z.object({
  passwordMaxAgeDays: z.union([z.literal(0), z.literal(30), z.literal(60), z.literal(90), z.literal(180)]),
  require2fa: z.enum(['off', 'admins', 'all']),
  ipWhitelistEnabled: z.boolean(),
  ipWhitelist: z.array(z.string()),
  idleTimeoutMin: z.union([z.literal(15), z.literal(30), z.literal(60)]),
  singleSession: z.boolean(),
  watermarkEnabled: z.boolean(),
  exportApprovalRequired: z.boolean(),
  aiOutboundPolicy: z.enum(['mask_cloud', 'local_only', 'raw_cloud']),
  aiTokenQuotaDaily: z.number().int().min(100_000).max(50_000_000),
});

export const reviewScoreSchema = z.object({
  bidderKey: z.string().min(1),
  criterionId: z.string().min(1),
  score: z.number().min(0).max(100),
  reason: z.string().max(1000).optional(),
});

export const BID_STAGES = ['evaluating', 'writing', 'compliance', 'opening', 'archived'] as const;
export type BidStage = (typeof BID_STAGES)[number];

export const ALLOWED_BID_STAGE_TRANSITIONS: Record<BidStage, readonly BidStage[]> = {
  evaluating: ['writing'],
  writing: ['evaluating', 'compliance'],
  compliance: ['writing', 'opening'],
  opening: ['archived'],
  archived: [],
};

export const bidStageUpdateSchema = z.object({
  stage: z.enum(BID_STAGES),
});

export function canTransitionBidStage(from: string, to: BidStage): boolean {
  const allowed = ALLOWED_BID_STAGE_TRANSITIONS[from as BidStage];
  return Boolean(allowed && allowed.includes(to));
}
