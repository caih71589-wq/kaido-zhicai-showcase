export type DemoRole = 'bidder' | 'tenderer' | 'expert';

export type IndustryType = '智慧城市' | '软件信息化' | '工程建设';
export type RegionType = '华东' | '华南' | '华北' | '全国';

export interface RadarProject {
  id: string;
  code: string;
  title: string;
  tenderer: string;
  region: RegionType;
  city: string;
  industry: IndustryType;
  tenderType: '公开招标' | '竞争性磋商' | '单一来源';
  budget: number; // 万元
  publishDate: string;
  deadline: string;
  hoursRemaining: number;
  aiMatchScore: number;
  matchReasons: string[];
  riskCount: number;
  status: '报名中' | '编标中' | '待开标' | '评标中' | '已定标';
  isFavorited: boolean;
  summary: string;
  contact: string;
  acquireWindow: string;
}

export interface TrendPoint {
  date: string;
  totalCount: number;
  matchedCount: number;
  isPeak?: boolean;
}

export interface CertItem {
  id: string;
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

export interface RagDocument {
  id: string;
  fileName: string;
  chunkCount: number;
  dimension: number;
  updatedAt: string;
  tag: string;
}

export interface RagChunk {
  id: string;
  docId: string;
  docName: string;
  page: number;
  keywords: string[];
  baseScore: number;
  content: string;
  vecX: number; // 0..100 for 2D vector scatter
  vecY: number;
}

/* ===== 板块 02：招标文件 AI 解读 ===== */
export interface TenderPage {
  pageNumber: number;
  chapterTitle: string;
  paragraphs: { id: string; text: string; clauseId?: string }[];
}

export interface ParsedClause {
  id: string;
  category: 'redline' | 'qualification' | 'scoring';
  tag: string;
  scoreGroup?: '商务部分' | '技术部分' | '价格部分';
  title: string;
  summary: string;
  suggestion: string;
  pageNumber: number;
  anchorId: string;
  score?: number;
  acknowledged?: boolean;
}

export interface QaPreset {
  id: string;
  question: string;
  answer: string;
  citationPage: number;
  anchorId: string;
}

export interface TenderAnalysisData {
  projectId: string;
  fileName: string;
  totalPages: number;
  fileSize: string;
  profile: {
    budget: string;
    ceilingPrice: string;
    deposit: string;
    depositAccount: string;
    depositDeadline: string;
    duration: string;
    warranty: string;
    paymentStages: { label: string; pct: number }[];
    difficultyIndex: string;
    aiVerdict: string;
  };
  pages: TenderPage[];
  clauses: ParsedClause[];
  qaPresets: QaPreset[];
}

/* ===== 板块 04：合规体检与防串标风控 ===== */
export interface ComplianceRule {
  id: string;
  index: number;
  dimension: '废标红线' | '资质签章' | '报价校验' | '工期质保';
  title: string;
  status: 'ok' | 'warn' | 'risk' | 'fixed';
  diagnosis?: string;
  fixActionLabel?: string;
  secondaryAction?: 'knowledge';
  scoreImpact: number;
}

export interface CollusionNode {
  id: string;
  shortCode: string;
  bidderName: string;
  x: number;
  y: number;
  flagged?: boolean;
}

export interface CollusionEdge {
  from: string;
  to: string;
  suspicious: boolean;
  evidence?: string;
}

export interface MetadataEvidence {
  field: string;
  bidderA: string;
  bidderC: string;
  risk: boolean;
}

export interface DiffComparison {
  bidderA: string;
  bidderB: string;
  overallSimilarity: number;
  netSimilarity: number;
  segmentsA: { text: string; matched: boolean; note?: string }[];
  segmentsB: { text: string; matched: boolean; note?: string }[];
}

/* ===== 板块 05：远程开标与 AI 评标 ===== */
export interface BidderVaultItem {
  id: string;
  bidderName: string;
  signInTime: string;
  cipherHash: string;
  decrypted: boolean;
  quotePrice: number; // 万元
  preliminaryPass: boolean;
  preliminaryReason?: string;
  evidenceExcerpt?: string;
}

export interface EvalCriterion {
  id: string;
  name: string;
  category: '技术' | '商务' | '价格';
  maxScore: number;
  aiScores: Record<string, { score: number; reason: string }>;
  expertScores: Record<string, number>;
}

export interface OpeningRoomData {
  projectId: string;
  lotCode: string;
  controlPrice: number;
  blockHeight: string;
  bidders: BidderVaultItem[];
  criteria: EvalCriterion[];
}

/* ===== 板块 07：全流程项目看板 ===== */
export type PipelineStage = 'evaluating' | 'writing' | 'compliance' | 'opening' | 'archived';

export interface HubTimelineStep {
  step: string;
  status: 'done' | 'now' | 'todo';
  date: string;
  efficiencyNote?: string;
}

export interface HubProjectCard {
  id: string;
  code: string;
  title: string;
  budget: number;
  stage: PipelineStage;
  owners: string[];
  progress: number;
  complianceScore: number;
  hasRisk: boolean;
  startPct: number; // 0..85 甘特条起始位置
  spanPct: number;  // 10..65 甘特条跨度
  startDate: string;
  endDate: string;
  quickActionLabel: string;
  quickActionPath: string;
  timeline: HubTimelineStep[];
}

export interface DemoScriptStep {
  index: string;
  route: string;
  title: string;
  talkingPoint: string;
}

/* ===== 板块 03：AI 标书智能编写工作台 ===== */
export interface BidParagraph {
  id: string;
  heading?: string;
  headingLevel?: 2 | 3;
  text: string;
  isAiGenerated?: boolean;
  table?: {
    caption?: string;
    headers: string[];
    rows: string[][];
  };
  diagramId?: 'traffic-arch' | 'dual-active';
}

export interface OutlineNode {
  id: string;
  code: string;
  title: string;
  status: 'done' | 'writing' | 'todo';
  linkedScore: number;
  totalPoints: number;
  coveredPoints: number;
  requirementSummary: string;
  paragraphs: BidParagraph[];
  aiDraftText: string;
  aiDraftTable?: {
    caption?: string;
    headers: string[];
    rows: string[][];
  };
  aiDraftDiagramId?: 'traffic-arch' | 'dual-active';
}

export interface KnowledgeSnippet {
  id: string;
  type: '方案片段' | '参数表' | '拓扑图';
  title: string;
  relevance: number;
  sourceDoc: string;
  insertText: string;
  table?: {
    caption?: string;
    headers: string[];
    rows: string[][];
  };
  diagramId?: 'traffic-arch' | 'dual-active';
}

export interface CopilotAdvice {
  id: string;
  prompt: string;
  reply: string;
  patchTargetNodeId?: string;
  patchHeading: string;
  patchText: string;
  patchTable?: {
    caption?: string;
    headers: string[];
    rows: string[][];
  };
}

export interface DeviationRow {
  id: string;
  type: '技术' | '商务';
  clauseNo: string;
  requirement: string;
  response: string;
  deviation: '无偏离' | '正偏离';
}
