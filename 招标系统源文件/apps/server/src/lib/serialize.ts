import type { ViewerContext } from '@kaido/shared';

export interface ProjectSensitivePayload {
  id: string;
  code: string;
  title: string;
  tendererName: string;
  budgetWan: number;
  ceilingWan?: number | null;
  openingAt: string;
  stage: string;
  isOpened?: boolean;
  bidders?: Array<{
    id: string;
    name: string;
    orgId?: string;
    quoteWan?: number;
    score?: number;
    metadata?: Record<string, unknown>;
  }>;
  experts?: Array<{
    userId: string;
    name: string;
    workUnit: string;
    isLeader: boolean;
  }>;
  collusionFindings?: unknown[];
}

/**
 * 02 §5.3 字段级可见性白名单序列化器（接口层硬隔离）
 */
export function serializeProject(
  data: ProjectSensitivePayload,
  viewer: ViewerContext
): Record<string, unknown> {
  const isAdminOnly =
    !viewer.ws &&
    viewer.roles.some((r) => ['SYS_ADMIN', 'SEC_ADMIN', 'AUD_ADMIN', 'P_SUPER'].includes(r));

  if (isAdminOnly) {
    // 平台三员严禁读取任何企业业务报价、标书、专家与串标明文
    return {
      id: data.id,
      code: data.code,
      title: data.title,
      stage: data.stage,
      openingAt: data.openingAt,
    };
  }

  const opened = Boolean(data.isOpened) || new Date(data.openingAt).getTime() <= Date.now();

  if (viewer.ws === 'bidder') {
    return {
      id: data.id,
      code: data.code,
      title: data.title,
      tendererName: data.tendererName,
      budgetWan: data.budgetWan,
      openingAt: data.openingAt,
      stage: data.stage,
      // 投标端绝不返回专家名单、串标元数据、未开标其他投标人名称
      bidders: (data.bidders ?? [])
        .filter((b) => opened || b.orgId === viewer.orgId)
        .map((b) => ({
          id: b.id,
          name: b.name,
          quoteWan: b.orgId === viewer.orgId || opened ? b.quoteWan : undefined,
          score: data.stage === 'AWARDED' && b.orgId === viewer.orgId ? b.score : undefined,
        })),
    };
  }

  if (viewer.ws === 'agency') {
    const isPmOrAdmin = viewer.roles.includes('A_PM') || viewer.roles.includes('A_ADMIN');
    return {
      id: data.id,
      code: data.code,
      title: data.title,
      tendererName: data.tendererName,
      budgetWan: data.budgetWan,
      ceilingWan: isPmOrAdmin ? data.ceilingWan : undefined,
      openingAt: data.openingAt,
      stage: data.stage,
      bidders: (data.bidders ?? []).map((b) => ({
        id: b.id,
        name: opened || isPmOrAdmin ? b.name : '已报名投标人（加密）',
        quoteWan: opened ? b.quoteWan : undefined,
        score: data.stage === 'AWARDED' || data.stage === 'ARCHIVED' ? b.score : undefined,
        metadata: isPmOrAdmin ? b.metadata : undefined,
      })),
      experts: isPmOrAdmin ? data.experts : undefined,
      collusionFindings: isPmOrAdmin ? data.collusionFindings : undefined,
    };
  }

  if (viewer.ws === 'expert') {
    const isLeader = viewer.roles.includes('E_LEADER');
    return {
      id: data.id,
      code: data.code,
      title: data.title,
      tendererName: data.tendererName,
      budgetWan: data.budgetWan,
      ceilingWan: data.ceilingWan,
      openingAt: data.openingAt,
      stage: data.stage,
      bidders: (data.bidders ?? []).map((b) => ({
        id: b.id,
        name: b.name,
        quoteWan: b.quoteWan,
      })),
      experts: isLeader
        ? data.experts
        : (data.experts ?? []).filter((e) => e.userId === viewer.userId),
    };
  }

  return {
    id: data.id,
    code: data.code,
    title: data.title,
    stage: data.stage,
  };
}
