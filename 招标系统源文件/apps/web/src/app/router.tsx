import { Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { PERMS } from '@kaido/shared';
import { homePathForWorkspace, useAuth } from '@/auth/AuthContext';
import { RequireAdmin, RequireAuth, RequirePerm, RequireWs } from '@/auth/Guards';
import { AuthRouteLayout } from '@/layouts/AuthLayout';
import LoginPage from '@/pages/auth/LoginPage';
import RegisterPage from '@/pages/auth/RegisterPage';
import ForgotPage from '@/pages/auth/ForgotPage';
import TwoFactorPage from '@/pages/auth/TwoFactorPage';
import SelectWorkspacePage from '@/pages/auth/SelectWorkspacePage';
import OrgApplyPage from '@/pages/auth/OrgApplyPage';
import MePage from '@/pages/me/MePage';
import { OrgAuditPage, OrgMembersPage, OrgProfilePage, OrgSecurityPage } from '@/pages/org/OrgPages';
import {
  BidderApprovalPage,
  BidderCheckPage,
  BidderHomePage,
  BidderKnowledgePage,
  BidderProjectsPage,
  BidderRadarPage,
  BidderReaderPage,
  BidderWriterPage,
} from '@/pages/bidder/BidderPages';
import {
  AgencyArchivePage,
  AgencyClarifyPage,
  AgencyCollusionPage,
  AgencyDocReviewPage,
  AgencyDocumentsPage,
  AgencyExpertsPage,
  AgencyHomePage,
  AgencyOpeningPage,
  AgencyProjectsPage,
} from '@/pages/agency/AgencyPages';
import {
  ExpertOpinionPage,
  ExpertPledgePage,
  ExpertReviewPage,
  ExpertSummaryPage,
  ExpertTasksPage,
} from '@/pages/expert/ExpertPages';
import AdminPage from '@/pages/admin/AdminPage';
import Forbidden403 from '@/pages/errors/Forbidden403';

function RootRedirect() {
  const { ready, user, activeWorkspace, workspaces } = useAuth();
  if (!ready) {
    return (
      <div className="forbidden-wrap">
        <span className="spinner" />
        <span className="eyebrow">LOADING KAIDO ENTERPRISE...</span>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (activeWorkspace) return <Navigate to={homePathForWorkspace(activeWorkspace.ws)} replace />;
  if (workspaces.length >= 2) return <Navigate to="/select-workspace" replace />;
  if (user.adminRoles.length > 0) return <Navigate to="/admin" replace />;
  return <Navigate to="/me" replace />;
}

export const router = createBrowserRouter([
  { path: '/', element: <RootRedirect /> },
  {
    element: <AuthRouteLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
      { path: '/forgot', element: <ForgotPage /> },
      { path: '/login/2fa', element: <TwoFactorPage /> },
      { path: '/org/apply', element: <OrgApplyPage /> },
      {
        path: '/select-workspace',
        element: (
          <RequireAuth>
            <SelectWorkspacePage />
          </RequireAuth>
        ),
      },
    ],
  },
  {
    path: '/me',
    element: (
      <RequireAuth>
        <MePage />
      </RequireAuth>
    ),
  },

  /* ===== 投标工作台 /b/* ===== */
  { path: '/b', element: <Navigate to="/b/home" replace /> },
  { path: '/b/home', element: <RequireAuth><RequireWs ws="bidder"><BidderHomePage /></RequireWs></RequireAuth> },
  { path: '/b/radar', element: <RequireAuth><RequireWs ws="bidder"><RequirePerm perm={PERMS.RADAR_READ}><BidderRadarPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/b/reader', element: <RequireAuth><RequireWs ws="bidder"><RequirePerm perm={PERMS.TENDER_DOC_READ}><BidderReaderPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/b/writer', element: <RequireAuth><RequireWs ws="bidder"><RequirePerm perm={PERMS.BID_EDIT_ASSIGNED}><BidderWriterPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/b/approval', element: <RequireAuth><RequireWs ws="bidder"><BidderApprovalPage /></RequireWs></RequireAuth> },
  { path: '/b/check', element: <RequireAuth><RequireWs ws="bidder"><RequirePerm perm={PERMS.COMPLIANCE_SELF_RUN}><BidderCheckPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/b/knowledge', element: <RequireAuth><RequireWs ws="bidder"><RequirePerm perm={PERMS.KNOWLEDGE_READ}><BidderKnowledgePage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/b/projects', element: <RequireAuth><RequireWs ws="bidder"><RequirePerm perm={PERMS.PROJECT_B_READ}><BidderProjectsPage /></RequirePerm></RequireWs></RequireAuth> },

  /* ===== 招采工作台 /a/* ===== */
  { path: '/a', element: <Navigate to="/a/home" replace /> },
  { path: '/a/home', element: <RequireAuth><RequireWs ws="agency"><AgencyHomePage /></RequireWs></RequireAuth> },
  { path: '/a/projects', element: <RequireAuth><RequireWs ws="agency"><AgencyProjectsPage /></RequireWs></RequireAuth> },
  { path: '/a/doc-review', element: <RequireAuth><RequireWs ws="agency"><RequirePerm perm={PERMS.AGENCY_DOC_REVIEW}><AgencyDocReviewPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/a/documents', element: <RequireAuth><RequireWs ws="agency"><RequirePerm perm={PERMS.AGENCY_DOC_GENERATE}><AgencyDocumentsPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/a/clarify', element: <RequireAuth><RequireWs ws="agency"><RequirePerm perm={PERMS.CLARIFY_MANAGE}><AgencyClarifyPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/a/opening', element: <RequireAuth><RequireWs ws="agency"><RequirePerm perm={PERMS.OPENING_RECORD}><AgencyOpeningPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/a/collusion', element: <RequireAuth><RequireWs ws="agency"><RequirePerm perm={PERMS.COLLUSION_ANALYZE}><AgencyCollusionPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/a/experts', element: <RequireAuth><RequireWs ws="agency"><RequirePerm perm={PERMS.AGENCY_PROJECT_MANAGE}><AgencyExpertsPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/a/archive', element: <RequireAuth><RequireWs ws="agency"><RequirePerm perm={PERMS.ARCHIVE_READ}><AgencyArchivePage /></RequirePerm></RequireWs></RequireAuth> },

  /* ===== 评审工作台 /e/* ===== */
  { path: '/e', element: <Navigate to="/e/tasks" replace /> },
  { path: '/e/tasks', element: <RequireAuth><RequireWs ws="expert"><RequirePerm perm={PERMS.REVIEW_READ_ASSIGNED}><ExpertTasksPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/e/tasks/:id/pledge', element: <RequireAuth><RequireWs ws="expert"><RequirePerm perm={PERMS.REVIEW_SIGN}><ExpertPledgePage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/e/tasks/:id/review', element: <RequireAuth><RequireWs ws="expert"><RequirePerm perm={PERMS.REVIEW_SCORE}><ExpertReviewPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/e/tasks/:id/opinion', element: <RequireAuth><RequireWs ws="expert"><RequirePerm perm={PERMS.REVIEW_SCORE}><ExpertOpinionPage /></RequirePerm></RequireWs></RequireAuth> },
  { path: '/e/tasks/:id/summary', element: <RequireAuth><RequireWs ws="expert"><RequirePerm perm={PERMS.REVIEW_SUMMARIZE}><ExpertSummaryPage /></RequirePerm></RequireWs></RequireAuth> },

  /* ===== 企业管理后台 /org/* ===== */
  { path: '/org', element: <Navigate to="/org/members" replace /> },
  { path: '/org/profile', element: <RequireAuth><OrgProfilePage /></RequireAuth> },
  { path: '/org/members', element: <RequireAuth><RequirePerm perm={PERMS.ORG_MEMBER_MANAGE}><OrgMembersPage /></RequirePerm></RequireAuth> },
  { path: '/org/security', element: <RequireAuth><RequirePerm perm={PERMS.ORG_POLICY_MANAGE}><OrgSecurityPage /></RequirePerm></RequireAuth> },
  { path: '/org/audit', element: <RequireAuth><RequirePerm perm={PERMS.ORG_AUDIT_READ}><OrgAuditPage /></RequirePerm></RequireAuth> },

  /* ===== 平台三员分立管理后台 /admin ===== */
  { path: '/admin', element: <RequireAuth><RequireAdmin><AdminPage /></RequireAdmin></RequireAuth> },

  /* ===== 错误页 ===== */
  { path: '/403', element: <Forbidden403 /> },
  { path: '*', element: <Navigate to="/" replace /> },
]);

export function AppRouterView() {
  return (
    <Suspense
      fallback={
        <div className="forbidden-wrap">
          <span className="spinner" />
        </div>
      }
    >
      <RootRedirect />
    </Suspense>
  );
}
