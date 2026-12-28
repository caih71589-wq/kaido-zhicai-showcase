export interface ExpertCandidate {
  userId: string;
  name: string;
  workUnit: string;
  memberOrgIds: string[];
}

export interface ProjectBidderRef {
  orgId?: string;
  orgName: string;
  uscc?: string;
}

/**
 * 02 §5.4 专家利益关联回避检测
 */
export function checkExpertConflict(
  expert: ExpertCandidate,
  bidders: ProjectBidderRef[]
): { conflict: false } | { conflict: true; bidderName: string; reason: string } {
  const unitNorm = expert.workUnit.trim().toLowerCase();
  for (const b of bidders) {
    if (b.orgId && expert.memberOrgIds.includes(b.orgId)) {
      return {
        conflict: true,
        bidderName: b.orgName,
        reason: `该专家与投标人「${b.orgName}」存在企业成员关联，应当回避`,
      };
    }
    const bidderNorm = b.orgName.trim().toLowerCase();
    if (unitNorm && bidderNorm && (unitNorm.includes(bidderNorm) || bidderNorm.includes(unitNorm))) {
      return {
        conflict: true,
        bidderName: b.orgName,
        reason: `该专家工作单位与投标人「${b.orgName}」一致，应当回避`,
      };
    }
  }
  return { conflict: false };
}
