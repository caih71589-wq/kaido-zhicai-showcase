import { PERMS, type PermissionCode, type WorkspaceType } from '@kaido/shared';

export interface NavItem {
  path: string;
  label: string;
  perm?: PermissionCode;
}

export const WORKSPACE_NAV: Record<WorkspaceType, NavItem[]> = {
  bidder: [
    { path: '/b/home', label: '工作台' },
    { path: '/b/radar', label: '商机雷达', perm: PERMS.RADAR_READ },
    { path: '/b/reader', label: '招标解读', perm: PERMS.TENDER_DOC_READ },
    { path: '/b/writer', label: '标书编写', perm: PERMS.BID_EDIT_ASSIGNED },
    { path: '/b/approval', label: '审批签章' },
    { path: '/b/check', label: '标前体检', perm: PERMS.COMPLIANCE_SELF_RUN },
    { path: '/b/knowledge', label: '资质知识', perm: PERMS.KNOWLEDGE_READ },
    { path: '/b/projects', label: '投标看板', perm: PERMS.PROJECT_B_READ },
  ],
  agency: [
    { path: '/a/home', label: '工作台' },
    { path: '/a/projects', label: '招标项目' },
    { path: '/a/doc-review', label: '文件审查', perm: PERMS.AGENCY_DOC_REVIEW },
    { path: '/a/documents', label: '文书生成', perm: PERMS.AGENCY_DOC_GENERATE },
    { path: '/a/clarify', label: '澄清答疑', perm: PERMS.CLARIFY_MANAGE },
    { path: '/a/opening', label: '开标记录', perm: PERMS.OPENING_RECORD },
    { path: '/a/collusion', label: '清标风控', perm: PERMS.COLLUSION_ANALYZE },
    { path: '/a/experts', label: '专家组织', perm: PERMS.AGENCY_PROJECT_MANAGE },
    { path: '/a/archive', label: '项目归档', perm: PERMS.ARCHIVE_READ },
  ],
  expert: [
    { path: '/e/tasks', label: '评审任务', perm: PERMS.REVIEW_READ_ASSIGNED },
    { path: '/e/tasks/active/pledge', label: '回避签署', perm: PERMS.REVIEW_SIGN },
    { path: '/e/tasks/active/review', label: '独立评审', perm: PERMS.REVIEW_SCORE },
    { path: '/e/tasks/active/opinion', label: '评审意见', perm: PERMS.REVIEW_SCORE },
    { path: '/e/tasks/active/summary', label: '组长汇总', perm: PERMS.REVIEW_SUMMARIZE },
  ],
};

export const ORG_NAV: NavItem[] = [
  { path: '/org/profile', label: '企业信息' },
  { path: '/org/members', label: '员工账户', perm: PERMS.ORG_MEMBER_MANAGE },
  { path: '/org/security', label: '安全策略', perm: PERMS.ORG_POLICY_MANAGE },
  { path: '/org/audit', label: '安全审计', perm: PERMS.ORG_AUDIT_READ },
];
