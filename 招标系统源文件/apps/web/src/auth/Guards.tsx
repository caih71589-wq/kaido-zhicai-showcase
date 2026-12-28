import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import type { PermissionCode, WorkspaceType } from '@kaido/shared';
import { useAuth } from './AuthContext';
import Forbidden403 from '../pages/errors/Forbidden403';

export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { ready, user } = useAuth();
  const loc = useLocation();
  if (!ready) {
    return (
      <div className="forbidden-wrap">
        <span className="spinner" />
        <span className="eyebrow">VERIFYING SESSION...</span>
      </div>
    );
  }
  if (!user) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(loc.pathname)}`} replace />;
  }
  return <>{children}</>;
}

export function RequireWs({ ws, children }: { ws: WorkspaceType; children: React.ReactNode }) {
  const { activeWorkspace } = useAuth();
  if (!activeWorkspace || activeWorkspace.ws !== ws) {
    return <Forbidden403 requiredWs={ws} />;
  }
  return <>{children}</>;
}

export function RequirePerm({ perm, children }: { perm: PermissionCode; children: React.ReactNode }) {
  const { can } = useAuth();
  if (!can(perm)) {
    return <Forbidden403 requiredPerm={perm} />;
  }
  return <>{children}</>;
}

export function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user || user.adminRoles.length === 0) {
    return <Forbidden403 reason="仅限平台三员分立管理员（系统/安全保密/安全审计）访问" />;
  }
  return <>{children}</>;
}
