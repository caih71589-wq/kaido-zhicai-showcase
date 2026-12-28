export type WorkspaceType = 'bidder' | 'agency' | 'expert';
export type OrgType = 'BIDDER' | 'AGENCY' | 'TENDERER';
export type OrgStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'CLOSING' | 'CLOSED';
export type UserStatus = 'ACTIVE' | 'LOCKED' | 'DELETING' | 'DELETED';
export type MemberStatus = 'PENDING' | 'ACTIVE' | 'DISABLED';

export type RoleCode =
  | 'B_ADMIN'
  | 'B_MANAGER'
  | 'B_WRITER'
  | 'B_REVIEWER'
  | 'B_VIEWER'
  | 'A_ADMIN'
  | 'A_PM'
  | 'A_ASSIST'
  | 'A_ARCHIVIST'
  | 'E_EXPERT'
  | 'E_LEADER'
  | 'P_SUPER'
  | 'SYS_ADMIN'
  | 'SEC_ADMIN'
  | 'AUD_ADMIN'
  | 'ROOT_QA';

export type AdminRole = 'SYS_ADMIN' | 'SEC_ADMIN' | 'AUD_ADMIN';

export interface WorkspaceOption {
  ws: WorkspaceType;
  orgId: string | null;
  orgCode: string | null;
  orgName: string;
  orgType?: OrgType;
  role: RoleCode;
  roleLabel: string;
  employeeNo?: string;
}

export interface UserSummary {
  id: string;
  name: string;
  dialCode: string;
  phoneMasked: string;
  status: UserStatus;
  totpEnabled: boolean;
  mustChangePassword: boolean;
  permVersion: number;
  isQaActor: boolean;
  adminRoles: AdminRole[];
  deleteRequestedAt?: string | null;
  expertProfile?: {
    specialties: string[];
    workUnit: string;
    certNo: string;
    status: 'PENDING' | 'ACTIVE' | 'REJECTED';
  } | null;
}

export interface ViewerContext {
  userId: string;
  sessionId: string;
  ws: WorkspaceType | null;
  orgId: string | null;
  roles: RoleCode[];
  permVersion: number;
  isQaActor: boolean;
}

export interface OrgSecurityPolicy {
  passwordMaxAgeDays: 0 | 30 | 60 | 90 | 180;
  require2fa: 'off' | 'admins' | 'all';
  ipWhitelistEnabled: boolean;
  ipWhitelist: string[];
  idleTimeoutMin: 15 | 30 | 60;
  singleSession: boolean;
  watermarkEnabled: boolean;
  exportApprovalRequired: boolean;
  aiOutboundPolicy: 'mask_cloud' | 'local_only' | 'raw_cloud';
  aiTokenQuotaDaily: number;
}

export interface DialCountry {
  code: string;
  zh: string;
  en: string;
  min: number;
  max: number;
  cn?: boolean;
}

export interface PasswordRuleItem {
  key: string;
  label: string;
  ok: boolean;
}

export interface PasswordEvalResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  passed: boolean;
  rules: PasswordRuleItem[];
}
