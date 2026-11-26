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
