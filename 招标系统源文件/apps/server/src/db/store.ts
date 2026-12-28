import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
  AdminRole,
  MemberStatus,
  OrgSecurityPolicy,
  OrgStatus,
  OrgType,
  RoleCode,
  UserStatus,
  WorkspaceOption,
  WorkspaceType,
} from '@kaido/shared';
import { ROLE_LABELS } from '@kaido/shared';
import { cfg } from '../config.js';
import {
  encryptField,
  generateDek,
  hashPassword,
  hashPhone,
  hashUscc,
  maskPhone,
  sha256Hex,
  sm3Hash,
  wrapDek,
} from '../crypto/envelope.js';
import { encryptTimeLock } from '../crypto/timelock.js';

export interface DbUser {
  id: string;
  dialCode: string;
  phonePlain: string;
  phoneHash: string;
  phoneEnc: string;
  name: string;
  passwordHash: string;
  passwordHistory: string[];
  passwordChangedAt: string;
  mustChangePassword: boolean;
  totpSecretEnc: string | null;
  recoveryCodes: string[];
  status: UserStatus;
  failedLoginCount: number;
  lockedUntil: string | null;
  deleteRequestedAt: string | null;
  permVersion: number;
  isQaActor: boolean;
  adminRoles: AdminRole[];
  expertProfile: {
    specialties: string[];
    workUnit: string;
    certNo: string;
    status: 'PENDING' | 'ACTIVE' | 'REJECTED';
  } | null;
  createdAt: string;
}

export interface DbOrg {
  id: string;
  type: OrgType;
  code: string;
  name: string;
  usccPlain: string;
  usccEnc: string;
  usccHash: string;
  legalRep: string;
  address: string;
  status: OrgStatus;
  dekEnc: string;
  keyVersion: number;
  policy: OrgSecurityPolicy;
  aiTokenUsedToday: number;
  createdAt: string;
}

export interface DbOrgMember {
  id: string;
  orgId: string;
  userId: string;
  employeeNo: string;
  role: RoleCode;
  department: string;
  status: MemberStatus;
  joinedAt: string;
  lastLoginAt?: string;
}

export interface DbSession {
  id: string;
  userId: string;
  familyId: string;
  refreshHash: string;
  ws: WorkspaceType | null;
  orgId: string | null;
  deviceName: string;
  deviceFp: string;
  ip: string;
  city: string;
  trustedUntil: string | null;
  lastActiveAt: string;
  revokedAt: string | null;
  expiresAt: string;
}

export interface DbAuditLog {
  id: string;
  orgId: string | null;
  actorUserId: string | null;
  actorName: string;
  actorWs: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  ip: string;
  ua: string;
  isQaActor: boolean;
  detail: Record<string, unknown>;
  createdAt: string;
  prevHash: string;
  hash: string;
}

export interface DbRadarNotice {
  id: string;
  code: string;
  title: string;
  tenderer: string;
  region: '华东' | '华南' | '华北' | '全国';
  city: string;
  industry: '智慧城市' | '软件信息化' | '工程建设';
  tenderType: '公开招标' | '竞争性磋商' | '单一来源';
  budgetWan: number;
  publishDate: string;
  deadline: string;
  semanticScore: number;
  certMatchScore: number;
  ruleScore: number;
  matchScore: number;
  matchReasons: string[];
  riskCount: number;
  status: '报名中' | '编标中' | '待开标' | '评标中' | '已定标';
  favoritedByOrgIds: string[];
  summary: string;
  contact: string;
}

export interface DbTenderDoc {
  id: string;
  orgId: string;
  ownerWs: WorkspaceType;
  projectId: string;
  fileName: string;
  pages: number;
  fileSize: string;
  sha256: string;
  parseStatus: 'UPLOADED' | 'PARSING' | 'DONE' | 'FAILED';
  pageTexts: Array<{ pageNumber: number; chapterTitle: string; paragraphs: Array<{ id: string; text: string; clauseId?: string }> }>;
  analysis: {
    profile: {
      budget: string;
      ceilingPrice: string;
      deposit: string;
      depositDeadline: string;
      duration: string;
      warranty: string;
      paymentStages: Array<{ label: string; pct: number }>;
      aiVerdict: string;
    };
    clauses: Array<{
      id: string;
      category: 'redline' | 'qualification' | 'scoring';
      tag: string;
      scoreGroup?: string;
      title: string;
      summary: string;
      suggestion: string;
      pageNumber: number;
      anchorId: string;
      score?: number;
      acknowledged: boolean;
    }>;
  };
  createdAt: string;
}

export interface DbBidSection {
  id: string;
  code: string;
  title: string;
  linkedScore: number;
  assigneeId: string;
  assigneeName: string;
  status: 'todo' | 'writing' | 'done' | 'in_review' | 'approved';
  version: number;
  updatedAt: string;
  paragraphs: Array<{
    id: string;
    heading?: string;
    text: string;
    isAiGenerated?: boolean;
    sourceLabel?: string;
    maskedCount?: number;
  }>;
  reviewComments: Array<{
    id: string;
    author: string;
    text: string;
    createdAt: string;
    resolved: boolean;
  }>;
}

export interface DbBidProject {
  id: string;
  orgId: string;
  projectId: string;
  code: string;
  title: string;
  budgetWan: number;
  stage: 'evaluating' | 'writing' | 'compliance' | 'opening' | 'archived';
  progress: number;
  complianceScore: number;
  hasRisk: boolean;
  startPct: number;
  spanPct: number;
  startDate: string;
  endDate: string;
  openingAt: string;
  sealedAt: string | null;
  sealDigest: string | null;
  quoteWan: number;
  quoteEnc: string | null;
  approvalStatus: 'draft' | 'in_review' | 'approved' | 'sealed';
  owners: string[];
  sections: DbBidSection[];
  complianceRules: Array<{
    id: string;
    index: number;
    dimension: '废标红线' | '资质签章' | '报价校验' | '工期质保';
    title: string;
    status: 'ok' | 'warn' | 'risk' | 'fixed';
    diagnosis?: string;
    fixActionLabel?: string;
    scoreImpact: number;
  }>;
  timeline: Array<{ step: string; status: 'done' | 'now' | 'todo'; date: string; note?: string }>;
}

export interface DbCert {
  id: string;
  orgId: string;
  category: string;
  name: string;
  certNo: string;
  issuer: string;
  validUntil: string;
  daysRemaining: number;
  status: 'valid' | 'expiring' | 'expired';
  citationCount: number;
  scope: string;
}

export interface DbKnowledgeChunk {
  id: string;
  orgId: string;
  docName: string;
  tag: string;
  page: number;
  keywords: string[];
  content: string;
  vecX: number;
  vecY: number;
}

export interface DbAgencyProject {
  id: string;
  orgId: string;
  code: string;
  title: string;
  tendererName: string;
  method: string;
  region: string;
  industry: string;
  budgetWan: number;
  ceilingEnc: string;
  ceilingWan: number;
  publishAt: string;
  deadlineAt: string;
  openingAt: string;
  stage: 'DRAFT' | 'PUBLISHED' | 'OPENING' | 'REVIEWING' | 'AWARDED' | 'ARCHIVED';
  docReviewIssues: Array<{
    id: string;
    severity: 'exclusive' | 'deadline' | 'conflict';
    title: string;
    quote: string;
    pageNumber: number;
    anchorId: string;
    lawRef: string;
    reason: string;
    suggestion: string;
    revisedText: string;
    accepted: boolean;
  }>;
  generatedDocs: Array<{
    id: string;
    type: 'notice' | 'clarify' | 'opening_record' | 'eval_report' | 'award_notice';
    title: string;
    content: string;
    createdAt: string;
    sm3Digest: string;
  }>;
  clarifications: Array<{
    id: string;
    anonymousCode: string;
    question: string;
    groupTag: string;
    reply: string;
    status: 'pending' | 'replied' | 'published';
    createdAt: string;
  }>;
  openingRecords: Array<{
    id: string;
    bidderOrgId?: string;
    bidderName: string;
    signInTime: string;
    cipherHash: string;
    decrypted: boolean;
    quoteWan: number;
    anomalyFlag?: string;
    preliminaryPass: boolean;
    preliminaryReason?: string;
    metadata: {
      author: string;
      company: string;
      ip: string;
      macHint: string;
      agentName: string;
      depositAccount: string;
    };
  }>;
  collusionFindings: Array<{
    id: string;
    clauseNo: string;
    scenario: string;
    severity: 'high' | 'medium' | 'ok';
    evidence: string;
    lawRef: string;
    conclusion: string;
    involvedBidders: string[];
  }>;
}

export interface DbReviewAssignment {
  id: string;
  projectId: string;
  projectCode: string;
  projectTitle: string;
  expertUserId: string;
  expertName: string;
  isLeader: boolean;
  windowStart: string;
  windowEnd: string;
  pledgeSignedAt: string | null;
  pledgeDetail: {
    confirmedBidders: string[];
    confidentialityAccepted: boolean;
    signatureDataUrl: string;
  } | null;
  status: 'INVITED' | 'SIGNED' | 'SUBMITTED' | 'SEALED';
  bidders: Array<{ key: string; anonymousLabel: string; realName: string; quoteWan: number }>;
  criteria: Array<{
    id: string;
    name: string;
    category: '技术' | '商务' | '价格';
    maxScore: number;
    rule: string;
    aiRef: Record<string, { score: number; reason: string; page: number }>;
  }>;
  scores: Record<
    string,
    {
      bidderKey: string;
      criterionId: string;
      score: number;
      reason?: string;
      submittedAt: string;
      deviationPct: number;
      needsReason: boolean;
    }
  >;
  opinionDraft: string;
  opinionSignedAt: string | null;
  summaryReport: string;
  summarySignedAt: string | null;
}

export interface DbAiCallLog {
  id: string;
  orgId: string | null;
  userId: string;
  feature: string;
  model: string;
  inTokens: number;
  outTokens: number;
  masked: number;
  latencyMs: number;
  fallback: boolean;
  createdAt: string;
}

export interface DbNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface AppStateSnapshot {
  users: DbUser[];
  orgs: DbOrg[];
  members: DbOrgMember[];
  sessions: DbSession[];
  radarNotices: DbRadarNotice[];
  radarKeywords: Record<string, string[]>;
  tenderDocs: DbTenderDoc[];
  bidProjects: DbBidProject[];
  certs: DbCert[];
  knowledgeChunks: DbKnowledgeChunk[];
  agencyProjects: DbAgencyProject[];
  reviewAssignments: DbReviewAssignment[];
  aiCallLogs: DbAiCallLog[];
  notifications: DbNotification[];
  kekVersion: number;
  blockedIps: string[];
}

export const DEFAULT_ORG_POLICY: OrgSecurityPolicy = {
  passwordMaxAgeDays: 0,
  require2fa: 'off',
  ipWhitelistEnabled: false,
  ipWhitelist: [],
  idleTimeoutMin: 30,
  singleSession: false,
  watermarkEnabled: true,
  exportApprovalRequired: false,
  aiOutboundPolicy: 'mask_cloud',
  aiTokenQuotaDaily: 2_000_000,
};

function buildInitialState(): AppStateSnapshot {
  const now = new Date();
  const isoNow = now.toISOString();
  const futureOpening = new Date(now.getTime() + 5 * 24 * 3600 * 1000).toISOString();
  const winStart = new Date(now.getTime() - 2 * 3600 * 1000).toISOString();
  const winEnd = new Date(now.getTime() + 6 * 3600 * 1000).toISOString();

  const bidderDek = generateDek();
  const agencyDek = generateDek();

  const orgBidder: DbOrg = {
    id: 'org_hxzl',
    type: 'BIDDER',
    code: 'HXZL01',
    name: '华信智联科技有限公司',
    usccPlain: '91320100MA1N8K9253',
    usccEnc: encryptField('91320100MA1N8K9253', bidderDek),
    usccHash: hashUscc('91320100MA1N8K9253'),
    legalRep: '林致远',
    address: '江苏省南京市建邺区江东中路 319 号',
    status: 'ACTIVE',
    dekEnc: wrapDek(bidderDek),
    keyVersion: 1,
    policy: { ...DEFAULT_ORG_POLICY },
    aiTokenUsedToday: 184_200,
    createdAt: '2026-08-12T08:00:00.000Z',
  };

  const orgAgency: DbOrg = {
    id: 'org_zhzb',
    type: 'AGENCY',
    code: 'ZHZB01',
    name: '正衡招标代理有限公司',
    usccPlain: '91320100MA209X718D',
    usccEnc: encryptField('91320100MA209X718D', agencyDek),
    usccHash: hashUscc('91320100MA209X718D'),
    legalRep: '苏明华',
    address: '江苏省南京市鼓楼区中山北路 218 号',
    status: 'ACTIVE',
    dekEnc: wrapDek(agencyDek),
    keyVersion: 1,
    policy: { ...DEFAULT_ORG_POLICY, idleTimeoutMin: 30 },
    aiTokenUsedToday: 142_600,
    createdAt: '2026-08-15T08:00:00.000Z',
  };

  const orgPending: DbOrg = {
    id: 'org_pending_1',
    type: 'TENDERER',
    code: 'JTCY01',
    name: '江宁城投数字基础设施有限公司',
    usccPlain: '91320115MA1X428905',
    usccEnc: encryptField('91320115MA1X428905', agencyDek),
    usccHash: hashUscc('91320115MA1X428905'),
    legalRep: '沈国安',
    address: '江苏省南京市江宁区双龙大道 1200 号',
    status: 'PENDING',
    dekEnc: wrapDek(generateDek()),
    keyVersion: 1,
    policy: { ...DEFAULT_ORG_POLICY },
    aiTokenUsedToday: 0,
    createdAt: isoNow,
  };

  const pwdKaido = hashPassword('Kaido@2026');
  const pwdRoot = hashPassword('Root@2026#qa');
  const pwdTest = hashPassword('123456abc');

  const mkUser = (u: {
    id: string;
    phone: string;
    name: string;
    pwdHash: string;
    isQaActor?: boolean;
    adminRoles?: AdminRole[];
    expertProfile?: DbUser['expertProfile'];
  }): DbUser => ({
    id: u.id,
    dialCode: '+86',
    phonePlain: u.phone,
    phoneHash: hashPhone('+86', u.phone),
    phoneEnc: encryptField(u.phone, bidderDek),
    name: u.name,
    passwordHash: u.pwdHash,
    passwordHistory: [u.pwdHash],
    passwordChangedAt: isoNow,
    mustChangePassword: false,
    totpSecretEnc: null,
    recoveryCodes: [],
    status: 'ACTIVE',
    failedLoginCount: 0,
    lockedUntil: null,
    deleteRequestedAt: null,
    permVersion: 1,
    isQaActor: Boolean(u.isQaActor),
    adminRoles: u.adminRoles ?? [],
    expertProfile: u.expertProfile ?? null,
    createdAt: isoNow,
  });

  const users: DbUser[] = [
    // 三个默认便捷测试账户（密码统一 123456abc）
    mkUser({ id: 'u_test_bidder', phone: '11111111', name: '投标测试员', pwdHash: pwdTest }),
    mkUser({ id: 'u_test_agency', phone: '22222222', name: '招采测试员', pwdHash: pwdTest }),
    mkUser({
      id: 'u_test_expert',
      phone: '33333333',
      name: '评标测试专家',
      pwdHash: pwdTest,
      expertProfile: {
        specialties: ['智慧交通', '信息化软件', '系统集成'],
        workUnit: '省综合评标专家库（独立专家）',
        certNo: 'EXP-JS-2026-0881',
        status: 'ACTIVE',
      },
    }),
    // 规范 03 §8 全套账户 + Root 灰盒测试账户
    mkUser({
      id: 'u_root',
      phone: '13999999999',
      name: 'Root 灰盒总管',
      pwdHash: pwdRoot,
      isQaActor: true,
      adminRoles: ['SYS_ADMIN', 'SEC_ADMIN', 'AUD_ADMIN'],
      expertProfile: {
        specialties: ['全领域灰盒核验'],
        workUnit: 'KaiDo 质量保障中心',
        certNo: 'EXP-QA-0001',
        status: 'ACTIVE',
      },
    }),
    mkUser({ id: 'u_bidder_admin', phone: '13800000001', name: '林致远', pwdHash: pwdKaido }),
    mkUser({ id: 'u_agency_pm', phone: '13800000002', name: '苏明华', pwdHash: pwdKaido }),
    mkUser({
      id: 'u_expert_1',
      phone: '13800000003',
      name: '陈志明',
      pwdHash: pwdKaido,
      expertProfile: {
        specialties: ['智慧城市', '交通信息化', '网络安全'],
        workUnit: '东南交通规划研究院',
        certNo: 'EXP-JS-2024-3912',
        status: 'ACTIVE',
      },
    }),
    mkUser({ id: 'u_org_qa', phone: '13800000004', name: '沈清河', pwdHash: pwdKaido }),
    mkUser({
      id: 'u_sys_admin',
      phone: '13800000009',
      name: '平台三员专席',
      pwdHash: pwdRoot,
      isQaActor: true,
      adminRoles: ['SYS_ADMIN', 'SEC_ADMIN', 'AUD_ADMIN'],
    }),
    // 华信智联内部协同员工
    mkUser({ id: 'u_b_mgr', phone: '13800000011', name: '周明远', pwdHash: pwdKaido }),
    mkUser({ id: 'u_b_writer', phone: '13800000012', name: '许清秋', pwdHash: pwdKaido }),
    mkUser({ id: 'u_b_reviewer', phone: '13800000013', name: '顾承志', pwdHash: pwdKaido }),
    // 正衡招标代理助理
    mkUser({ id: 'u_a_assist', phone: '13800000021', name: '陆婉宁', pwdHash: pwdKaido }),
    // 另一名专家（故意与华信智联存在关联，用于验证 409 回避拦截）
    mkUser({
      id: 'u_expert_conflict',
      phone: '13800000031',
      name: '赵文博',
      pwdHash: pwdKaido,
      expertProfile: {
        specialties: ['云计算与大数据'],
        workUnit: '华信智联科技有限公司',
        certNo: 'EXP-JS-2025-1102',
        status: 'ACTIVE',
      },
    }),
  ];

  const members: DbOrgMember[] = [
    { id: 'm_tb', orgId: orgBidder.id, userId: 'u_test_bidder', employeeNo: 'TB001', role: 'B_ADMIN', department: '投标测试组', status: 'ACTIVE', joinedAt: isoNow },
    { id: 'm_ta', orgId: orgAgency.id, userId: 'u_test_agency', employeeNo: 'TA001', role: 'A_ADMIN', department: '招采测试组', status: 'ACTIVE', joinedAt: isoNow },
    { id: 'm_rb', orgId: orgBidder.id, userId: 'u_bidder_admin', employeeNo: 'root-bidder', role: 'B_ADMIN', department: '投标部', status: 'ACTIVE', joinedAt: '2026-08-12T08:00:00.000Z', lastLoginAt: isoNow },
    { id: 'm_ro', orgId: orgBidder.id, userId: 'u_org_qa', employeeNo: 'root-org', role: 'B_ADMIN', department: '风控合规部', status: 'ACTIVE', joinedAt: '2026-08-20T08:00:00.000Z' },
    { id: 'm_bm', orgId: orgBidder.id, userId: 'u_b_mgr', employeeNo: 'HXZL-002', role: 'B_MANAGER', department: '投标部', status: 'ACTIVE', joinedAt: '2026-09-01T08:00:00.000Z' },
    { id: 'm_bw', orgId: orgBidder.id, userId: 'u_b_writer', employeeNo: 'HXZL-003', role: 'B_WRITER', department: '解决方案部', status: 'ACTIVE', joinedAt: '2026-09-05T08:00:00.000Z' },
    { id: 'm_br', orgId: orgBidder.id, userId: 'u_b_reviewer', employeeNo: 'HXZL-004', role: 'B_REVIEWER', department: '法务风控部', status: 'ACTIVE', joinedAt: '2026-09-10T08:00:00.000Z' },
    { id: 'm_cf', orgId: orgBidder.id, userId: 'u_expert_conflict', employeeNo: 'HXZL-009', role: 'B_VIEWER', department: '技术顾问组', status: 'ACTIVE', joinedAt: '2026-10-01T08:00:00.000Z' },
    { id: 'm_ra', orgId: orgAgency.id, userId: 'u_agency_pm', employeeNo: 'root-agency', role: 'A_PM', department: '招标业务一部', status: 'ACTIVE', joinedAt: '2026-08-15T08:00:00.000Z', lastLoginAt: isoNow },
    { id: 'm_aa', orgId: orgAgency.id, userId: 'u_a_assist', employeeNo: 'ZHZB-002', role: 'A_ASSIST', department: '招标业务一部', status: 'ACTIVE', joinedAt: '2026-09-12T08:00:00.000Z' },
    // Root 总管挂接三端用于灰盒切镜
    { id: 'm_root_b', orgId: orgBidder.id, userId: 'u_root', employeeNo: 'root', role: 'B_ADMIN', department: 'QA 灰盒席', status: 'ACTIVE', joinedAt: isoNow },
    { id: 'm_root_a', orgId: orgAgency.id, userId: 'u_root', employeeNo: 'root', role: 'A_ADMIN', department: 'QA 灰盒席', status: 'ACTIVE', joinedAt: isoNow },
  ];

  const radarNotices: DbRadarNotice[] = [
    {
      id: 'prj_001',
      code: 'PRJ-2026-001',
      title: 'XX市智慧交通综合管理平台二期项目',
      tenderer: 'XX市交通运输局',
      region: '华东',
      city: '南京市',
      industry: '智慧城市',
      tenderType: '公开招标',
      budgetWan: 4860,
      publishDate: '2026-12-20',
      deadline: '2027-01-15 09:30',
      semanticScore: 96,
      certMatchScore: 95,
      ruleScore: 92,
      matchScore: 95,
      matchReasons: ['CMMI5 与电子智能化一级资质全命中', '近三年具备 2 个 4000 万级智慧交通业绩', '华东主战场交付半径匹配'],
      riskCount: 2,
      status: '编标中',
      favoritedByOrgIds: [orgBidder.id],
      summary: '建设市级交通运行监测中心、信控优化算法引擎、全息路口感知融合及国密等保三级安全体系。',
      contact: '正衡招标代理 · 苏明华 025-88001234',
    },
    {
      id: 'prj_002',
      code: 'PRJ-2026-002',
      title: '长三角政务云数据安全治理与国密改造工程',
      tenderer: '华东大数据管理中心',
      region: '华东',
      city: '苏州市',
      industry: '软件信息化',
      tenderType: '公开招标',
      budgetWan: 3280,
      publishDate: '2026-12-22',
      deadline: '2027-01-20 10:00',
      semanticScore: 91,
      certMatchScore: 90,
      ruleScore: 88,
      matchScore: 90,
      matchReasons: ['信息安全服务二级与 ISO27001 命中', '国密 SM3/SM4 改造经验契合', '预算区间匹配'],
      riskCount: 1,
      status: '报名中',
      favoritedByOrgIds: [orgBidder.id],
      summary: '覆盖 14 个委办局核心库加密治理、API 安全网关、密评二级以上达标验收。',
      contact: '江苏政采代理 · 0512-66778899',
    },
    {
      id: 'prj_003',
      code: 'PRJ-2026-003',
      title: '滨海新区智慧园区物联网感知中台采购项目',
      tenderer: '滨海高新区管委会',
      region: '华北',
      city: '天津市',
      industry: '智慧城市',
      tenderType: '公开招标',
      budgetWan: 2150,
      publishDate: '2026-12-24',
      deadline: '2027-01-24 09:00',
      semanticScore: 87,
      certMatchScore: 86,
      ruleScore: 82,
      matchScore: 86,
      matchReasons: ['物联网平台软著与数字孪生案例匹配', '接受联合体投标'],
      riskCount: 0,
      status: '报名中',
      favoritedByOrgIds: [],
      summary: '园区 2600 路边缘感知终端接入、能耗监测、安防联动及三维可视化指挥大屏。',
      contact: '天诚招标 · 022-23456789',
    },
    {
      id: 'prj_004',
      code: 'PRJ-2026-004',
      title: '省属三甲医院智慧医疗影像归档与 AI 辅诊系统',
      tenderer: '江苏省人民医院信息处',
      region: '华东',
      city: '南京市',
      industry: '软件信息化',
      tenderType: '竞争性磋商',
      budgetWan: 1680,
      publishDate: '2026-12-25',
      deadline: '2027-01-18 14:30',
      semanticScore: 82,
      certMatchScore: 80,
      ruleScore: 90,
      matchScore: 83,
      matchReasons: ['同城运维响应 < 2 小时加分', '医疗等保经验匹配'],
      riskCount: 1,
      status: '报名中',
      favoritedByOrgIds: [],
      summary: '建设全院 PACS 升级、影像数据脱敏共享与 AI 辅助阅片平台。',
      contact: '苏宁政采 · 025-83311220',
    },
    {
      id: 'prj_005',
      code: 'PRJ-2026-005',
      title: '粤港澳大湾区港口智能调度与数字孪生系统',
      tenderer: '湾区港务集团',
      region: '华南',
      city: '深圳市',
      industry: '工程建设',
      tenderType: '公开招标',
      budgetWan: 6200,
      publishDate: '2026-12-26',
      deadline: '2027-01-29 09:30',
      semanticScore: 88,
      certMatchScore: 76,
      ruleScore: 75,
      matchScore: 82,
      matchReasons: ['高并发调度算法契合', '需补充港口专项业绩'],
      riskCount: 2,
      status: '报名中',
      favoritedByOrgIds: [],
      summary: '自动化集装箱码头调度算法、北斗高精度定位与全港孪生运行监测。',
      contact: '鹏城招采 · 0755-82990011',
    },
    {
      id: 'prj_006',
      code: 'PRJ-2026-006',
      title: '国家电网省级配电自动化主站信创替代二期',
      tenderer: '华东电网信息通信分公司',
      region: '全国',
      city: '杭州市',
      industry: '软件信息化',
      tenderType: '公开招标',
      budgetWan: 5400,
      publishDate: '2026-12-27',
      deadline: '2027-01-28 10:00',
      semanticScore: 84,
      certMatchScore: 82,
      ruleScore: 85,
      matchScore: 84,
      matchReasons: ['麒麟/达梦信创适配认证齐全', '华东交付团队完备'],
      riskCount: 1,
      status: '报名中',
      favoritedByOrgIds: [],
      summary: '完成配网主站数据库与中间件全栈信创平滑迁移及双活容灾验收。',
      contact: '浙能招标 · 0571-87654321',
    },
  ];

  const tenderDoc: DbTenderDoc = {
    id: 'tdoc_001',
    orgId: orgBidder.id,
    ownerWs: 'bidder',
    projectId: 'prj_001',
    fileName: 'XX市智慧交通综合管理平台二期招标文件（定稿）.pdf',
    pages: 118,
    fileSize: '8.4 MB',
    sha256: sha256Hex('PRJ-2026-001-TENDER-DOC-V1'),
    parseStatus: 'DONE',
    pageTexts: [
      {
        pageNumber: 12,
        chapterTitle: '第二章 投标人须知前附表（实质性废标条款）',
        paragraphs: [
          {
            id: 'p12-1',
            clauseId: 'cl_red_1',
            text: '★ 2.1.4 投标报价不得超过最高投标限价 4,860.00 万元（人民币肆仟捌佰陆拾万元整），且投标保证金须在投标截止时间前由投标人基本账户汇入指定专户，否则作否决投标处理。',
          },
          {
            id: 'p12-2',
            clauseId: 'cl_red_2',
            text: '★ 2.1.8 本项目要求核心系统满足等保三级及国密 SM3/SM4 算法应用，工期自合同签订之日起 180 日历天内完成终验，免费质保期不少于 36 个月。任何负偏离将导致废标。',
          },
        ],
      },
      {
        pageNumber: 24,
        chapterTitle: '第三章 资格审查标准',
        paragraphs: [
          {
            id: 'p24-1',
            clauseId: 'cl_qual_1',
            text: '3.2.1 投标人须具备有效期内电子与智能化工程专业承包一级资质，且通过 CMMI 5 级或 ISO/IEC 27001 信息安全管理体系认证；项目经理须持有一级建造师（机电/通信）证书及近 6 个月社保缴纳证明。',
          },
          {
            id: 'p24-2',
            clauseId: 'cl_qual_2',
            text: '3.2.4 投标人近三年（2023 年 1 月 1 日至今）须具备至少 1 项合同金额不低于 3,000 万元的市级及以上智慧交通平台业绩（以合同首页、关键页、盖章页及验收报告为准）。',
          },
        ],
      },
      {
        pageNumber: 38,
        chapterTitle: '第四章 综合评分办法（满分 100 分）',
        paragraphs: [
          {
            id: 'p38-1',
            clauseId: 'cl_score_1',
            text: '4.1 技术方案（50 分）：总体架构与双活容灾设计（18 分）、交通信号优化 AI 算法创新性（16 分）、国产信创适配与国密改造方案（10 分）、实施进度与风险应急预案（6 分）。',
          },
          {
            id: 'p38-2',
            clauseId: 'cl_score_2',
            text: '4.2 商务与业绩（20 分）：类似项目业绩每提供 1 项得 4 分，最高 12 分；拟派团队高级职称及项目经理履历最高 8 分。价格部分（30 分）采用低价优先法计算基准价。',
          },
        ],
      },
    ],
    analysis: {
      profile: {
        budget: '4,860 万元',
        ceilingPrice: '4,860.00 万元（不得超限价）',
        deposit: '80 万元（基本户转出）',
        depositDeadline: '2027-01-15 09:30 前到账',
        duration: '180 日历天',
        warranty: '36 个月免费运维质保',
        paymentStages: [
          { label: '合同签订预付款', pct: 30 },
          { label: '初验合格付款', pct: 40 },
          { label: '终验审计付款', pct: 25 },
          { label: '质保尾款', pct: 5 },
        ],
        aiVerdict: '综合评估：贵司核心资质与同类业绩高度契合，重点把控“36 个月免费质保”响应及一级建造师临期续期风险。',
      },
      clauses: [
        {
          id: 'cl_red_1',
          category: 'redline',
          tag: '★ 废标红线',
          title: '最高限价与基本户保证金硬约束',
          summary: '投标报价 ≤ 4860 万元，保证金 80 万元必须从公司基本账户转出，严禁个人或他企代缴。',
          suggestion: '财务部提前 48 小时完成基本户打款并附银行电子回单。',
          pageNumber: 12,
          anchorId: 'p12-1',
          acknowledged: true,
        },
        {
          id: 'cl_red_2',
          category: 'redline',
          tag: '★ 废标红线',
          title: '180 天工期 + 36 个月质保 + 国密等保三级',
          summary: '三项核心商务/安全指标均为实质性星号条款，不得出现负偏离。',
          suggestion: '在投标函及商务偏离表中明确承诺“完全响应，无负偏离”。',
          pageNumber: 12,
          anchorId: 'p12-2',
          acknowledged: false,
        },
        {
          id: 'cl_qual_1',
          category: 'qualification',
          tag: '资格审查',
          title: '电子智能化一级 + ISO27001 + 项目经理社保',
          summary: '须附有效期内证书扫描件及最近 6 个月连续社保缴纳证明。',
          suggestion: '注意“ISO27001”将于 28 天后到期，建议附续审受理通知书。',
          pageNumber: 24,
          anchorId: 'p24-1',
          acknowledged: false,
        },
        {
          id: 'cl_score_1',
          category: 'scoring',
          tag: '技术 50 分',
          scoreGroup: '技术部分',
          title: '双活容灾与交通 AI 信控算法占技术 34 分',
          summary: '需提供清晰的架构拓扑图、实测 QPS/时延量化指标及故障切换 RTO/RPO 承诺。',
          suggestion: '在标书第 2 章直接引用我司知识库《双活高可用容灾白皮书》与真实压测数据。',
          pageNumber: 38,
          anchorId: 'p38-1',
          score: 50,
          acknowledged: true,
        },
        {
          id: 'cl_score_2',
          category: 'scoring',
          tag: '商务 20 分',
          scoreGroup: '商务部分',
          title: '3 项 3000 万级智慧交通业绩即可拿满 12 分',
          summary: '合同+验收报告缺一不可，注意遮蔽客户敏感个人信息。',
          suggestion: '优先选用南京二期、苏州轨交监测、无锡综合治堵 3 项完整归档业绩。',
          pageNumber: 38,
          anchorId: 'p38-2',
          score: 20,
          acknowledged: true,
        },
      ],
    },
    createdAt: '2026-12-21T09:00:00.000Z',
  };

  const bidProject: DbBidProject = {
    id: 'bid_001',
    orgId: orgBidder.id,
    projectId: 'prj_001',
    code: 'PRJ-2026-001',
    title: 'XX市智慧交通综合管理平台二期项目',
    budgetWan: 4860,
    stage: 'writing',
    progress: 78,
    complianceScore: 86,
    hasRisk: true,
    startPct: 12,
    spanPct: 54,
    startDate: '2026-12-21',
    endDate: '2027-01-15',
    openingAt: futureOpening,
    sealedAt: null,
    sealDigest: null,
    quoteWan: 4688,
    quoteEnc: encryptTimeLock(JSON.stringify({ quoteWan: 4688, bidder: orgBidder.name }), 'prj_001', new Date(futureOpening)),
    approvalStatus: 'in_review',
    owners: ['林', '周', '许', '顾'],
    sections: [
      {
        id: 'sec_1',
        code: '1.1',
        title: '投标函与实质性条款响应承诺',
        linkedScore: 10,
        assigneeId: 'u_b_mgr',
        assigneeName: '周明远',
        status: 'approved',
        version: 3,
        updatedAt: isoNow,
        paragraphs: [
          {
            id: 'bp_1',
            heading: '一、总体响应声明',
            text: '华信智联科技有限公司已全面研读《XX市智慧交通综合管理平台二期项目招标文件》，郑重承诺：本项目投标总价严格控制在最高限价 4,860 万元以内；总工期 180 日历天完成竣工终验；提供 36 个月 7×24 小时免费原厂质保服务，全部星号实质性条款均零负偏离。',
          },
        ],
        reviewComments: [
          { id: 'rc_1', author: '顾承志（内审）', text: '实质性条款逐条对齐招标文件第 12 页，确认通过。', createdAt: '2026-12-27 16:20', resolved: true },
        ],
      },
      {
        id: 'sec_2',
        code: '2.1',
        title: '总体技术架构与同城双活容灾方案',
        linkedScore: 18,
        assigneeId: 'u_b_writer',
        assigneeName: '许清秋',
        status: 'in_review',
        version: 4,
        updatedAt: isoNow,
        paragraphs: [
          {
            id: 'bp_2',
            heading: '二、云边端协同与双活高可用设计',
            text: '本平台采用“两地三中心”同城双活微服务架构，核心交通态势计算引擎基于国产信创底座部署，实现 RPO = 0、RTO ≤ 28 秒自动故障切换，单集群峰值支撑 120,000 TPS 实时卡口过车事件接入。',
            isAiGenerated: true,
            sourceLabel: '通义千问',
            maskedCount: 2,
          },
          {
            id: 'bp_3',
            heading: '三、国密等保三级内生安全体系',
            text: '传输层全面启用国密 TLS/SM2 双向认证，核心敏感数据（车辆轨迹、报价、业务日志）采用信封加密 + SM4-GCM 落盘与 SM3 哈希防篡改审计链，满足《网络安全等级保护基本要求》三级全部控制项。',
          },
        ],
        reviewComments: [
          { id: 'rc_2', author: '顾承志（内审）', text: '建议补充主备数据中心心跳链路冗余切换的实测演练报告引用。', createdAt: '2026-12-28 11:15', resolved: false },
        ],
      },
      {
        id: 'sec_3',
        code: '2.2',
        title: '交通信控 AI 优化算法与全息路口融合',
        linkedScore: 16,
        assigneeId: 'u_b_writer',
        assigneeName: '许清秋',
        status: 'writing',
        version: 2,
        updatedAt: isoNow,
        paragraphs: [
          {
            id: 'bp_4',
            heading: '四、多模态时空图神经网络信控优化',
            text: '依托雷视融合感知设备，系统每 5 秒输出全息路口排队长度与溢流预警，动态调整干线绿波相位差，实测高峰期主干道平均车速提升 18.4%，停车延误降低 22.6%。',
          },
        ],
        reviewComments: [],
      },
      {
        id: 'sec_4',
        code: '3.1',
        title: '项目实施计划、团队配置与 36 个月运维保障',
        linkedScore: 14,
        assigneeId: 'u_b_mgr',
        assigneeName: '周明远',
        status: 'done',
        version: 2,
        updatedAt: isoNow,
        paragraphs: [
          {
            id: 'bp_5',
            heading: '五、180 天里程碑与本地化驻场保障',
            text: '设立 5 个核心交付里程碑，配备 1 名持证一级建造师项目经理及 12 名专职研发运维工程师，在南京本地备品备件库保障 15 分钟响应、2 小时到场。',
          },
        ],
        reviewComments: [],
      },
    ],
    complianceRules: [
      { id: 'cr_1', index: 1, dimension: '废标红线', title: '报价未超过最高投标限价（4,860 万）', status: 'ok', scoreImpact: 0 },
      { id: 'cr_2', index: 2, dimension: '废标红线', title: '总工期响应 ≤ 180 日历天', status: 'ok', scoreImpact: 0 },
      { id: 'cr_3', index: 3, dimension: '废标红线', title: '免费质保期承诺 ≥ 36 个月', status: 'ok', scoreImpact: 0 },
      { id: 'cr_4', index: 4, dimension: '资质签章', title: '电子与智能化一级资质有效期核验', status: 'ok', scoreImpact: 0 },
      {
        id: 'cr_5',
        index: 5,
        dimension: '资质签章',
        title: 'ISO/IEC 27001 证书临期预警（剩余 28 天）',
        status: 'warn',
        diagnosis: '证书将于 2027-01-26 到期，接近评标复核期，建议附认证机构续审受理函。',
        fixActionLabel: '附加续审受理说明',
        scoreImpact: 6,
      },
      {
        id: 'cr_6',
        index: 6,
        dimension: '报价校验',
        title: '开标一览表大写金额与分项汇总表核对',
        status: 'risk',
        diagnosis: '分项表第 3.4 项硬件运维小计 12.00 万元漏计入总价大写栏，存在算术偏差风险。',
        fixActionLabel: '一键对齐大小写总额',
        scoreImpact: 8,
      },
      { id: 'cr_7', index: 7, dimension: '工期质保', title: '国密 SM3/SM4 与等保三级条款逐项响应', status: 'ok', scoreImpact: 0 },
      ...Array.from({ length: 14 }, (_, idx) => ({
        id: `cr_${idx + 8}`,
        index: idx + 8,
        dimension: (['废标红线', '资质签章', '报价校验', '工期质保'] as const)[idx % 4],
        title: [
          '法人授权委托书及身份证有效期核验',
          '投标保证金基本户汇款回单匹配',
          '无重大违法记录及信用中国截图',
          '项目经理近 6 个月连续社保证明',
          '偏离表无隐性负偏离措辞扫描',
          '电子签章与骑缝章位置完整性',
          '业绩合同关键页与验收报告齐备',
          '关键技术指标定量承诺无模糊表述',
          '投标有效期 ≥ 90 日历天响应',
          '联合体协议/分包合规性检查',
          '目录页码与正文标题自动一致性',
          '敏感商业秘密脱敏与版本清理',
          '备品备件及培训方案报价明晰',
          '售后服务网点与应急响应 SLA 完整',
        ][idx],
        status: 'ok' as const,
        scoreImpact: 0,
      })),
    ],
    timeline: [
      { step: '商机研判与立项', status: 'done', date: '2026-12-21', note: 'AI 匹配度 95%，决议投标' },
      { step: '招标文件 AI 解读', status: 'done', date: '2026-12-22', note: '提取 5 条核心红线与 100 分评分表' },
      { step: '多角色协同编标', status: 'now', date: '2026-12-29', note: '4 章节进度 78%，2.1 节内审中' },
      { step: '21 项标前体检与内审封标', status: 'todo', date: '2027-01-10', note: '通过后触发时间锁加密封标' },
      { step: '开标唱标与中标公示', status: 'todo', date: '2027-01-15', note: '公开阶段同步结果' },
    ],
  };

  const certs: DbCert[] = [
    {
      id: 'cert_1',
      orgId: orgBidder.id,
      category: '行业资质',
      name: '电子与智能化工程专业承包一级',
      certNo: 'D132018842',
      issuer: '住房和城乡建设部',
      validUntil: '2028-06-30',
      daysRemaining: 548,
      status: 'valid',
      citationCount: 19,
      scope: '智能化系统工程、城市交通监控与弱电总包',
    },
    {
      id: 'cert_2',
      orgId: orgBidder.id,
      category: '管理体系',
      name: 'ISO/IEC 27001 信息安全管理体系认证',
      certNo: 'CN2024-ISMS-09821',
      issuer: '中国质量认证中心',
      validUntil: '2027-01-26',
      daysRemaining: 28,
      status: 'expiring',
      citationCount: 24,
      scope: '软件研发、系统集成与政企运维信息安全',
    },
    {
      id: 'cert_3',
      orgId: orgBidder.id,
      category: '研发成熟度',
      name: 'CMMI Maturity Level 5 认证',
      certNo: 'CMMI-5-2025-88120',
      issuer: 'ISACA CMMI Institute',
      validUntil: '2028-03-15',
      daysRemaining: 441,
      status: 'valid',
      citationCount: 16,
      scope: '大型交通与政务软件全生命周期工程研发',
    },
    {
      id: 'cert_4',
      orgId: orgBidder.id,
      category: '安全资质',
      name: '信息安全服务资质（安全工程类二级）',
      certNo: 'CNITSEC-SE2-2025-419',
      issuer: '中国信息安全测评中心',
      validUntil: '2027-02-10',
      daysRemaining: 43,
      status: 'expiring',
      citationCount: 11,
      scope: '等保三级整改、密评与数据安全治理',
    },
  ];

  const knowledgeChunks: DbKnowledgeChunk[] = [
    {
      id: 'kc_1',
      orgId: orgBidder.id,
      docName: '《城市级智慧交通同城双活容灾白皮书》',
      tag: '技术架构',
      page: 14,
      keywords: ['双活', '容灾', 'RPO', 'RTO', '高可用', '信创'],
      content: '采用两地三中心双活集群部署，依托国产分布式数据库主备同步与全局流量调度，实测断纤故障 RTO ≤ 28 秒、RPO = 0，满足交管指挥 7×24 不中断要求。',
      vecX: 28,
      vecY: 34,
    },
    {
      id: 'kc_2',
      orgId: orgBidder.id,
      docName: '《雷视融合全息路口与信控 AI 优化案例集》',
      tag: '核心算法',
      page: 22,
      keywords: ['信控', 'AI', '全息路口', '绿波', '交通', '算法'],
      content: '在南京主城区 128 个重点路口上线多模态时空图神经网络信号优化引擎，早晚高峰平均车速提升 18.4%，路口排队溢出报警准确率达 97.2%。',
      vecX: 66,
      vecY: 28,
    },
    {
      id: 'kc_3',
      orgId: orgBidder.id,
      docName: '《国密 SM3/SM4 信封加密与等保三级落地手册》',
      tag: '安全合规',
      page: 9,
      keywords: ['国密', 'SM3', 'SM4', '等保三级', '加密', '审计'],
      content: '业务系统全链路采用国密算法套件：SM4-GCM 信封加密保护业务敏感字段，SM3 哈希链保证操作日志防篡改，连续两年通过公安部三所密评测评。',
      vecX: 46,
      vecY: 72,
    },
    {
      id: 'kc_4',
      orgId: orgBidder.id,
      docName: '《36 个月原厂驻场运维与 SLA 承诺范本》',
      tag: '商务运维',
      page: 5,
      keywords: ['质保', '36个月', '运维', 'SLA', '驻场', '工期'],
      content: '承诺 36 个月免费质保，在项目所在地设立常驻备品备件中心，7×24 小时热线 15 分钟响应、2 小时抵达现场、4 小时恢复核心业务。',
      vecX: 78,
      vecY: 66,
    },
  ];

  const agencyProject: DbAgencyProject = {
    id: 'prj_001',
    orgId: orgAgency.id,
    code: 'PRJ-2026-001',
    title: 'XX市智慧交通综合管理平台二期项目',
    tendererName: 'XX市交通运输局',
    method: '公开招标',
    region: '华东 · 南京市',
    industry: '智慧城市',
    budgetWan: 4860,
    ceilingWan: 4860,
    ceilingEnc: encryptField('4860.00', agencyDek),
    publishAt: '2026-12-20T09:00:00.000Z',
    deadlineAt: '2027-01-15T09:30:00.000Z',
    openingAt: '2026-12-29T01:00:00.000Z',
    stage: 'REVIEWING',
    docReviewIssues: [
      {
        id: 'dri_1',
        severity: 'exclusive',
        title: '变相指定特定品牌交换机与芯片型号',
        quote: '核心汇聚交换机须采用“某 H 品牌 S12700E 同系列芯片架构”，不接受等效替代方案。',
        pageNumber: 18,
        anchorId: 'a-p18-1',
        lawRef: '《招标投标法实施条例》第三十二条第（三）项',
        reason: '指定特定品牌或产品型号且未标明“或相当于”，涉嫌以不合理条件限制、排斥潜在投标人。',
        suggestion: '改为客观技术参数要求（背板带宽、包转发率、信创兼容指标）并删除品牌指向。',
        revisedText: '核心汇聚交换机须满足背板带宽 ≥ 48 Tbps、包转发率 ≥ 14,400 Mpps，支持双主控冗余与国密安全接入协议。',
        accepted: false,
      },
      {
        id: 'dri_2',
        severity: 'exclusive',
        title: '要求“本市本地注册满 5 年”构成地域排斥',
        quote: '投标人须在 XX 市行政区域内注册成立满 5 年并在本地拥有自有办公房产。',
        pageNumber: 24,
        anchorId: 'a-p24-1',
        lawRef: '《招标投标法实施条例》第三十二条第（七）项',
        reason: '以特定行政区域注册年限或自有房产作为资格条件，违反全国统一大市场公平竞争审查原则。',
        suggestion: '删除本地注册与房产限制，改为“中标后承诺在项目所在地设立常驻运维服务团队”。',
        revisedText: '投标人须承诺中标后 15 日内在项目所在地设立常驻售后服务网点，保障 2 小时应急到场响应。',
        accepted: false,
      },
      {
        id: 'dri_3',
        severity: 'deadline',
        title: '招标文件发售期仅 3 个工作日，不足法定时限',
        quote: '招标文件获取时间：2026 年 12 月 21 日至 2026 年 12 月 23 日（共 3 日）。',
        pageNumber: 6,
        anchorId: 'a-p6-2',
        lawRef: '《招标投标法实施条例》第十六条',
        reason: '依法必须招标项目的招标文件发售期不得少于 5 日，3 日将导致程序违法并引发质疑投诉。',
        suggestion: '将招标文件发售期延长至不少于 5 个自然日。',
        revisedText: '招标文件获取时间：2026 年 12 月 21 日 09:00 至 2026 年 12 月 27 日 17:00（不少于 5 日）。',
        accepted: false,
      },
    ],
    generatedDocs: [
      {
        id: 'gdoc_1',
        type: 'notice',
        title: 'XX市智慧交通综合管理平台二期项目 · 公开招标公告',
        content: '【招标公告】正衡招标代理有限公司受 XX市交通运输局 委托，就“XX市智慧交通综合管理平台二期项目”（项目编号：PRJ-2026-001）进行公开招标。本项目最高投标限价 4,860.00 万元，计划工期 180 日历天，质保期 36 个月……',
        createdAt: '2026-12-20 09:30',
        sm3Digest: sm3Hash('gdoc_1:PRJ-2026-001:notice'),
      },
    ],
    clarifications: [
      {
        id: 'clr_1',
        anonymousCode: '潜在投标人 #01',
        question: '请问第 24 页项目经理社保证明是否接受母子公司合并缴纳记录？',
        groupTag: '资格审查 · 人员社保',
        reply: '答：须提供投标人本单位或经合法授权分支机构近 6 个月连续社保缴纳证明，不接受无关第三方代缴。',
        status: 'published',
        createdAt: '2026-12-24 10:15',
      },
      {
        id: 'clr_2',
        anonymousCode: '潜在投标人 #02',
        question: '请问投标人子公司出具的项目经理社保是否有效？另外原厂质保 36 个月从初验还是终验起算？',
        groupTag: '资格审查 · 人员社保 / 质保口径',
        reply: '',
        status: 'pending',
        createdAt: '2026-12-26 15:40',
      },
      {
        id: 'clr_3',
        anonymousCode: '潜在投标人 #03',
        question: '关于 36 个月免费质保起算时点，请明确是竣工终验合格之日起算还是初验起算？',
        groupTag: '质保口径',
        reply: '',
        status: 'pending',
        createdAt: '2026-12-27 09:20',
      },
    ],
    openingRecords: [
      {
        id: 'op_1',
        bidderOrgId: orgBidder.id,
        bidderName: '华信智联科技有限公司',
        signInTime: '08:52:14',
        cipherHash: sm3Hash('vault:hxzl:4688').slice(0, 24).toUpperCase(),
        decrypted: true,
        quoteWan: 4688,
        preliminaryPass: true,
        metadata: {
          author: 'xu.qingqiu@hxzl.cn',
          company: '华信智联科技有限公司',
          ip: '113.88.42.19',
          macHint: 'A4:5E:60:11:9B',
          agentName: '周明远',
          depositAccount: '6222021001092837461',
        },
      },
      {
        id: 'op_2',
        bidderName: '天枢交通数科股份有限公司',
        signInTime: '09:04:31',
        cipherHash: sm3Hash('vault:tianshu:4720').slice(0, 24).toUpperCase(),
        decrypted: true,
        quoteWan: 4720,
        anomalyFlag: '与星河智慧存在编制人/IP 重叠嫌疑',
        preliminaryPass: true,
        metadata: {
          author: 'bid_builder_07',
          company: '外包标书工作室',
          ip: '218.94.117.88',
          macHint: 'F0:18:98:7C:3A',
          agentName: '钱立伟',
          depositAccount: '6228480039182736455',
        },
      },
      {
        id: 'op_3',
        bidderName: '星河智慧城建有限公司',
        signInTime: '09:06:08',
        cipherHash: sm3Hash('vault:xinghe:4767.2').slice(0, 24).toUpperCase(),
        decrypted: true,
        quoteWan: 4767.2,
        anomalyFlag: '报价恰好高出天枢 1.00% 且元数据和保证金关联',
        preliminaryPass: true,
        metadata: {
          author: 'bid_builder_07',
          company: '外包标书工作室',
          ip: '218.94.117.88',
          macHint: 'F0:18:98:7C:3A',
          agentName: '钱立伟',
          depositAccount: '6228480039182736455',
        },
      },
      {
        id: 'op_4',
        bidderName: '中科智行信息工程有限公司',
        signInTime: '09:11:45',
        cipherHash: sm3Hash('vault:zhongke:4910').slice(0, 24).toUpperCase(),
        decrypted: true,
        quoteWan: 4910,
        anomalyFlag: '超出最高投标限价 4,860 万元（拟否决）',
        preliminaryPass: false,
        preliminaryReason: '投标报价 4,910 万元超过最高限价 4,860 万元',
        metadata: {
          author: 'pmo@zkzx.com',
          company: '中科智行信息工程有限公司',
          ip: '120.24.66.103',
          macHint: '3C:22:FB:90:4D',
          agentName: '孙佳宁',
          depositAccount: '6217001290045618231',
        },
      },
    ],
    collusionFindings: [
      {
        id: 'cf_1',
        clauseNo: '第四十条第（一）项',
        scenario: '不同投标人的投标文件由同一单位或者个人编制',
        severity: 'high',
        evidence: '天枢交通数科 与 星河智慧城建 的 PDF/DOCX 作者均为 bid_builder_07，上传出口 IP（218.94.117.88）与网卡指纹完全一致。',
        lawRef: '《招标投标法实施条例》第四十条第（一）项',
        conclusion: '高风险 · 视为串通投标强线索，建议提请评标委员会核查否决',
        involvedBidders: ['天枢交通数科股份有限公司', '星河智慧城建有限公司'],
      },
      {
        id: 'cf_2',
        clauseNo: '第四十条第（二）项',
        scenario: '不同投标人委托同一单位或者个人办理投标事宜',
        severity: 'high',
        evidence: '两家企业授权委托人登记姓名均为“钱立伟”，联系电话末四位一致。',
        lawRef: '《招标投标法实施条例》第四十条第（二）项',
        conclusion: '高风险 · 委托代理人重叠',
        involvedBidders: ['天枢交通数科股份有限公司', '星河智慧城建有限公司'],
      },
      {
        id: 'cf_3',
        clauseNo: '第四十条第（三）项',
        scenario: '不同投标人的投标文件载明的项目管理成员为同一人',
        severity: 'ok',
        evidence: '4 家投标人拟派项目经理及技术负责人执业证书号无重叠。',
        lawRef: '《招标投标法实施条例》第四十条第（三）项',
        conclusion: '未发现异常',
        involvedBidders: [],
      },
      {
        id: 'cf_4',
        clauseNo: '第四十条第（四）项',
        scenario: '不同投标人的投标文件异常一致或者投标报价呈规律性差异',
        severity: 'high',
        evidence: '去模板正文净相似度 81.4%（含同一错别字“交管通态势”）；报价 4720 万 vs 4767.2 万呈精确 1.00% 等比梯度。',
        lawRef: '《招标投标法实施条例》第四十条第（四）项',
        conclusion: '高风险 · 非模板段落高度雷同 + 等比报价规律',
        involvedBidders: ['天枢交通数科股份有限公司', '星河智慧城建有限公司'],
      },
      {
        id: 'cf_5',
        clauseNo: '第四十条第（五）项',
        scenario: '不同投标人的投标文件相互混装',
        severity: 'medium',
        evidence: '星河智慧城建投标文件第 47 页页眉残留“天枢交通数科”字样 1 处。',
        lawRef: '《招标投标法实施条例》第四十条第（五）项',
        conclusion: '中风险 · 疑似混装残留',
        involvedBidders: ['星河智慧城建有限公司'],
      },
      {
        id: 'cf_6',
        clauseNo: '第四十条第（六）项',
        scenario: '不同投标人的投标保证金从同一单位或者个人的账户转出',
        severity: 'high',
        evidence: '保证金银行到账流水显示天枢与星河均来自尾号 6455 同一银行账户。',
        lawRef: '《招标投标法实施条例》第四十条第（六）项',
        conclusion: '高风险 · 同一保证金来源账户',
        involvedBidders: ['天枢交通数科股份有限公司', '星河智慧城建有限公司'],
      },
    ],
  };

  const makeReviewAssignment = (id: string, expertUserId: string, expertName: string): DbReviewAssignment => ({
    id,
    projectId: 'prj_001',
    projectCode: 'PRJ-2026-001',
    projectTitle: 'XX市智慧交通综合管理平台二期项目',
    expertUserId,
    expertName,
    isLeader: true,
    windowStart: winStart,
    windowEnd: winEnd,
    pledgeSignedAt: null,
    pledgeDetail: null,
    status: 'INVITED',
    bidders: [
      { key: 'B1', anonymousLabel: '投标人 A（暗标）', realName: '华信智联科技有限公司', quoteWan: 4688 },
      { key: 'B2', anonymousLabel: '投标人 B（暗标）', realName: '天枢交通数科股份有限公司', quoteWan: 4720 },
      { key: 'B3', anonymousLabel: '投标人 C（暗标）', realName: '星河智慧城建有限公司', quoteWan: 4767.2 },
    ],
    criteria: [
      {
        id: 'crit_arch',
        name: '总体架构与同城双活容灾设计',
        category: '技术',
        maxScore: 18,
        rule: '架构清晰、明确给出 RPO/RTO 指标且有信创适配与实测依据得 15–18 分',
        aiRef: {
          B1: { score: 16.5, reason: '给出两地三中心架构，明确 RPO=0、RTO≤28s 及 12 万 TPS 压测依据。', page: 12 },
          B2: { score: 13.0, reason: '具备主备切换描述，但缺少故障演练实测指标。', page: 16 },
          B3: { score: 12.5, reason: '方案偏框架化，信创兼容细节不足。', page: 19 },
        },
      },
      {
        id: 'crit_ai',
        name: '交通信控 AI 算法创新性与实效',
        category: '技术',
        maxScore: 16,
        rule: '结合全息路口感知提供动态绿波与拥堵治理量化数据得 13–16 分',
        aiRef: {
          B1: { score: 15.0, reason: '具备雷视融合与时空图神经网络实测数据，主干道提速 18.4%。', page: 24 },
          B2: { score: 12.0, reason: '采用常规规则配时策略，AI 预测模型描述较简略。', page: 28 },
          B3: { score: 11.5, reason: '缺少多路口协同溢流预警机制。', page: 31 },
        },
      },
      {
        id: 'crit_sec',
        name: '国密 SM3/SM4 与等保三级安全方案',
        category: '技术',
        maxScore: 10,
        rule: '覆盖国密传输、存储信封加密及不可篡改审计链得 8–10 分',
        aiRef: {
          B1: { score: 9.2, reason: '覆盖 SM4-GCM 落盘、SM3 审计链及密评二级以上历史经验。', page: 38 },
          B2: { score: 7.5, reason: '提及等保三级要求，但未明确密钥轮换与时间锁机制。', page: 40 },
          B3: { score: 7.0, reason: '安全章节偏通用模板。', page: 42 },
        },
      },
      {
        id: 'crit_biz',
        name: '商务业绩与 36 个月本地运维保障',
        category: '商务',
        maxScore: 20,
        rule: '3 项 3000 万级智慧交通业绩满分 12 分，团队与本地 SLA 满分 8 分',
        aiRef: {
          B1: { score: 18.5, reason: '提供 3 项完整归档业绩及南京本地 2 小时到场 SLA 承诺。', page: 52 },
          B2: { score: 15.5, reason: '业绩 2 项达标，本地备件库承诺较完整。', page: 55 },
          B3: { score: 14.0, reason: '仅 1 项 3000 万以上同规模业绩。', page: 58 },
        },
      },
    ],
    scores: {},
    opinionDraft: '',
    opinionSignedAt: null,
    summaryReport: '',
    summarySignedAt: null,
  });

  const reviewAssignments: DbReviewAssignment[] = [
    makeReviewAssignment('rev_test_001', 'u_test_expert', '评标测试专家'),
    makeReviewAssignment('rev_exp_001', 'u_expert_1', '陈志明'),
    makeReviewAssignment('rev_root_001', 'u_root', 'Root 灰盒总管'),
  ];

  const notifications: DbNotification[] = [
    {
      id: 'ntf_1',
      userId: 'u_test_bidder',
      title: 'ISO/IEC 27001 证书临期提醒',
      body: '贵司 ISO/IEC 27001 认证将于 28 天后到期，请在标前体检前补充续审受理函。',
      read: false,
      createdAt: isoNow,
    },
    {
      id: 'ntf_2',
      userId: 'u_bidder_admin',
      title: '2.1 节技术方案已提交内审',
      body: '许清秋提交了《总体技术架构与同城双活容灾方案》v4，待顾承志复核。',
      read: false,
      createdAt: isoNow,
    },
    {
      id: 'ntf_3',
      userId: 'u_test_agency',
      title: '新增 2 条潜在投标人澄清提问',
      body: 'PRJ-2026-001 收到 2 条匿名澄清提问，请前往「澄清答疑」归类答复。',
      read: false,
      createdAt: isoNow,
    },
  ];

  return {
    users,
    orgs: [orgBidder, orgAgency, orgPending],
    members,
    sessions: [],
    radarNotices,
    radarKeywords: {
      [orgBidder.id]: ['智慧交通', '国密改造', '信创双活'],
    },
    tenderDocs: [tenderDoc],
    bidProjects: [bidProject],
    certs,
    knowledgeChunks,
    agencyProjects: [agencyProject],
    reviewAssignments,
    aiCallLogs: [
      {
        id: 'acl_seed_1',
        orgId: orgBidder.id,
        userId: 'u_bidder_admin',
        feature: 'reader.analyze',
        model: cfg.QWEN_MODEL_LONG,
        inTokens: 18420,
        outTokens: 2140,
        masked: 4,
        latencyMs: 3240,
        fallback: false,
        createdAt: '2026-12-27T10:20:00.000Z',
      },
      {
        id: 'acl_seed_2',
        orgId: orgAgency.id,
        userId: 'u_agency_pm',
        feature: 'agency.doc_review',
        model: cfg.QWEN_MODEL_REASON,
        inTokens: 14200,
        outTokens: 1850,
        masked: 2,
        latencyMs: 2890,
        fallback: false,
        createdAt: '2026-12-28T14:10:00.000Z',
      },
    ],
    notifications,
    kekVersion: 1,
    blockedIps: ['203.0.113.44'],
  };
}

class PersistentStore {
  private db: DatabaseSync;
  public state: AppStateSnapshot;

  constructor(dbPath?: string) {
    const target = dbPath ?? (cfg.NODE_ENV === 'test' ? ':memory:' : cfg.SQLITE_PATH);
    if (target !== ':memory:') {
      fs.mkdirSync(path.dirname(target), { recursive: true });
    }
    this.db = new DatabaseSync(target);
    this.initTables();
    const loaded = this.loadSnapshot();
    if (loaded) {
      this.state = loaded;
    } else {
      this.state = buildInitialState();
      this.save();
      this.seedInitialAudits();
    }
  }

  private initTables() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_snapshot (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS audit_logs (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        org_id TEXT,
        actor_user_id TEXT,
        actor_name TEXT NOT NULL,
        actor_ws TEXT,
        action TEXT NOT NULL,
        target_type TEXT,
        target_id TEXT,
        ip TEXT NOT NULL,
        ua TEXT NOT NULL,
        is_qa_actor INTEGER NOT NULL DEFAULT 0,
        detail_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        hash TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_audit_org_seq ON audit_logs (org_id, seq);
    `);
  }

  private loadSnapshot(): AppStateSnapshot | null {
    const row = this.db.prepare('SELECT payload FROM app_snapshot WHERE id = 1').get() as
      | { payload: string }
      | undefined;
    if (!row) return null;
    try {
      return JSON.parse(row.payload) as AppStateSnapshot;
    } catch {
      return null;
    }
  }

  public save() {
    const stmt = this.db.prepare(`
      INSERT INTO app_snapshot (id, payload, updated_at)
      VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at
    `);
    stmt.run(JSON.stringify(this.state), new Date().toISOString());
  }

  public resetSeed() {
    this.db.exec('DELETE FROM audit_logs; DELETE FROM app_snapshot;');
    this.state = buildInitialState();
    this.save();
    this.seedInitialAudits();
  }

  public getDatabase(): DatabaseSync {
    return this.db;
  }

  public appendAudit(entry: Omit<DbAuditLog, 'id' | 'createdAt' | 'prevHash' | 'hash'>): DbAuditLog {
    const id = `aud_${crypto.randomBytes(8).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const detailJson = JSON.stringify(entry.detail ?? {});

    const prevRow = (
      entry.orgId === null
        ? this.db.prepare('SELECT hash FROM audit_logs WHERE org_id IS NULL ORDER BY seq DESC LIMIT 1').get()
        : this.db.prepare('SELECT hash FROM audit_logs WHERE org_id = ? ORDER BY seq DESC LIMIT 1').get(entry.orgId)
    ) as { hash: string } | undefined;

    const prevHash = prevRow ? prevRow.hash : '0'.repeat(64);
    const detailDigest = sm3Hash(detailJson);
    const hash = sm3Hash(
      `${prevHash}|${id}|${entry.action}|${entry.actorUserId ?? 'system'}|${entry.targetId ?? '-'}|${createdAt}|${detailDigest}`
    );

    this.db
      .prepare(
        `INSERT INTO audit_logs
         (id, org_id, actor_user_id, actor_name, actor_ws, action, target_type, target_id, ip, ua, is_qa_actor, detail_json, created_at, prev_hash, hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        entry.orgId,
        entry.actorUserId,
        entry.actorName,
        entry.actorWs,
        entry.action,
        entry.targetType,
        entry.targetId,
        entry.ip,
        entry.ua,
        entry.isQaActor ? 1 : 0,
        detailJson,
        createdAt,
        prevHash,
        hash
      );

    return {
      ...entry,
      id,
      createdAt,
      prevHash,
      hash,
    };
  }

  public listAudits(opts: { orgId?: string | null; action?: string; limit?: number; includeAll?: boolean }): DbAuditLog[] {
    const limit = Math.min(opts.limit ?? 100, 500);
    let sql = 'SELECT * FROM audit_logs WHERE 1=1';
    const params: Array<string | number> = [];
    if (!opts.includeAll) {
      if (opts.orgId === null) {
        sql += ' AND org_id IS NULL';
      } else if (opts.orgId) {
        sql += ' AND org_id = ?';
        params.push(opts.orgId);
      }
    }
    if (opts.action) {
      sql += ' AND action LIKE ?';
      params.push(`%${opts.action}%`);
    }
    sql += ' ORDER BY seq DESC LIMIT ?';
    params.push(limit);

    const rows = this.db.prepare(sql).all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      orgId: r.org_id ? String(r.org_id) : null,
      actorUserId: r.actor_user_id ? String(r.actor_user_id) : null,
      actorName: String(r.actor_name),
      actorWs: r.actor_ws ? String(r.actor_ws) : null,
      action: String(r.action),
      targetType: r.target_type ? String(r.target_type) : null,
      targetId: r.target_id ? String(r.target_id) : null,
      ip: String(r.ip),
      ua: String(r.ua),
      isQaActor: Boolean(r.is_qa_actor),
      detail: JSON.parse(String(r.detail_json || '{}')),
      createdAt: String(r.created_at),
      prevHash: String(r.prev_hash),
      hash: String(r.hash),
    }));
  }

  public verifyAuditChain(orgId?: string | null): {
    ok: boolean;
    count: number;
    brokenId?: string;
    latestHash?: string;
  } {
    const rows = (
      orgId === undefined
        ? this.db.prepare('SELECT * FROM audit_logs ORDER BY org_id, seq ASC').all()
        : orgId === null
          ? this.db.prepare('SELECT * FROM audit_logs WHERE org_id IS NULL ORDER BY seq ASC').all()
          : this.db.prepare('SELECT * FROM audit_logs WHERE org_id = ? ORDER BY seq ASC').all(orgId)
    ) as Array<Record<string, unknown>>;

    const prevByOrg = new Map<string, string>();
    let latestHash: string | undefined;

    for (const r of rows) {
      const key = r.org_id ? String(r.org_id) : '__NULL__';
      const expectedPrev = prevByOrg.get(key) ?? '0'.repeat(64);
      if (String(r.prev_hash) !== expectedPrev) {
        return { ok: false, count: rows.length, brokenId: String(r.id), latestHash };
      }
      const detailDigest = sm3Hash(String(r.detail_json));
      const expectedHash = sm3Hash(
        `${expectedPrev}|${String(r.id)}|${String(r.action)}|${r.actor_user_id ? String(r.actor_user_id) : 'system'}|${r.target_id ? String(r.target_id) : '-'}|${String(r.created_at)}|${detailDigest}`
      );
      if (String(r.hash) !== expectedHash) {
        return { ok: false, count: rows.length, brokenId: String(r.id), latestHash };
      }
      prevByOrg.set(key, expectedHash);
      latestHash = expectedHash;
    }

    return { ok: true, count: rows.length, latestHash };
  }

  public getWorkspacesForUser(user: DbUser): WorkspaceOption[] {
    const out: WorkspaceOption[] = [];
    const activeMembers = this.state.members.filter(
      (m) => m.userId === user.id && m.status === 'ACTIVE'
    );
    for (const m of activeMembers) {
      const org = this.state.orgs.find((o) => o.id === m.orgId && o.status === 'ACTIVE');
      if (!org) continue;
      const ws: WorkspaceType = org.type === 'BIDDER' ? 'bidder' : 'agency';
      out.push({
        ws,
        orgId: org.id,
        orgCode: org.code,
        orgName: org.name,
        orgType: org.type,
        role: m.role,
        roleLabel: ROLE_LABELS[m.role] ?? m.role,
        employeeNo: m.employeeNo,
      });
    }
    if (user.expertProfile && user.expertProfile.status === 'ACTIVE') {
      const hasLeader = this.state.reviewAssignments.some(
        (a) => a.expertUserId === user.id && a.isLeader
      );
      const role: RoleCode = hasLeader ? 'E_LEADER' : 'E_EXPERT';
      out.push({
        ws: 'expert',
        orgId: null,
        orgCode: null,
        orgName: user.expertProfile.workUnit,
        role,
        roleLabel: ROLE_LABELS[role],
      });
    }
    return out;
  }

  public toUserSummary(user: DbUser) {
    return {
      id: user.id,
      name: user.name,
      dialCode: user.dialCode,
      phoneMasked: maskPhone(user.phonePlain),
      status: user.status,
      totpEnabled: Boolean(user.totpSecretEnc),
      mustChangePassword: user.mustChangePassword,
      permVersion: user.permVersion,
      isQaActor: user.isQaActor,
      adminRoles: user.adminRoles,
      deleteRequestedAt: user.deleteRequestedAt,
      expertProfile: user.expertProfile,
    };
  }

  private seedInitialAudits() {
    this.appendAudit({
      orgId: 'org_hxzl',
      actorUserId: 'u_bidder_admin',
      actorName: '林致远',
      actorWs: 'bidder',
      action: 'org.bootstrap',
      targetType: 'org',
      targetId: 'org_hxzl',
      ip: '113.88.42.19',
      ua: 'KaiDo-Init/1.0',
      isQaActor: false,
      detail: { event: '企业信封密钥 DEK 生成完成', cipher: cfg.KD_CIPHER },
    });
    this.appendAudit({
      orgId: 'org_hxzl',
      actorUserId: 'u_b_writer',
      actorName: '许清秋',
      actorWs: 'bidder',
      action: 'ai.bid_section.generate',
      targetType: 'bid_section',
      targetId: 'sec_2',
      ip: '113.88.42.25',
      ua: 'Chrome/132',
      isQaActor: false,
      detail: { model: cfg.QWEN_MODEL_CHAT, maskedCount: 2, tokens: 1840 },
    });
    this.appendAudit({
      orgId: 'org_zhzb',
      actorUserId: 'u_agency_pm',
      actorName: '苏明华',
      actorWs: 'agency',
      action: 'agency.doc_review.run',
      targetType: 'project',
      targetId: 'prj_001',
      ip: '114.221.18.6',
      ua: 'Chrome/132',
      isQaActor: false,
      detail: { issuesDetected: 3, lawBasis: '《招标投标法实施条例》' },
    });
  }
}

export const store = new PersistentStore();
export { PersistentStore };
