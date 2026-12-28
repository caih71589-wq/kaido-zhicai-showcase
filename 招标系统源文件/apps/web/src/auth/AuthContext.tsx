import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getPermsForRoles,
  hasPerm,
  type AdminRole,
  type OrgSecurityPolicy,
  type PermissionCode,
  type RoleCode,
  type UserSummary,
  type WorkspaceOption,
  type WorkspaceType,
} from '@kaido/shared';
import { apiFetch, setAccessToken, setOnAuthLost, silentRefresh } from '../api/client';

export interface AuthState {
  ready: boolean;
  user: UserSummary | null;
  workspaces: WorkspaceOption[];
  activeWorkspace: WorkspaceOption | null;
  roles: RoleCode[];
  perms: PermissionCode[];
  orgPolicy: OrgSecurityPolicy | null;
  serverDate: string;
  toast: string | null;
  showToast: (msg: string) => void;
  setSessionData: (data: {
    accessToken?: string;
    csrfToken?: string;
    user: UserSummary;
    workspaces: WorkspaceOption[];
    activeWorkspace: WorkspaceOption | null;
    roles?: RoleCode[];
  }) => void;
  refreshMe: () => Promise<void>;
  switchWorkspace: (ws: WorkspaceType, orgId?: string | null) => Promise<WorkspaceOption>;
  logout: () => Promise<void>;
  can: (perm: PermissionCode) => boolean;
  hasAdminRole: (role: AdminRole) => boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<UserSummary | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceOption | null>(null);
  const [roles, setRoles] = useState<RoleCode[]>([]);
  const [orgPolicy, setOrgPolicy] = useState<OrgSecurityPolicy | null>(null);
  const [serverDate, setServerDate] = useState(() => new Date().toISOString().slice(0, 10).replace(/-/g, '.'));
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const clearAuth = useCallback(() => {
    setAccessToken(null, null);
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspace(null);
    setRoles([]);
    setOrgPolicy(null);
  }, []);

  const refreshMe = useCallback(async () => {
    const me = await apiFetch<{
      user: UserSummary;
      workspaces: WorkspaceOption[];
      activeWorkspace: WorkspaceOption | null;
      roles: RoleCode[];
      orgPolicy: OrgSecurityPolicy | null;
    }>('/me');
    setUser(me.user);
    setWorkspaces(me.workspaces);
    setActiveWorkspace(me.activeWorkspace);
    setRoles(me.roles);
    setOrgPolicy(me.orgPolicy);
  }, []);

  const setSessionData = useCallback(
    (data: {
      accessToken?: string;
      csrfToken?: string;
      user: UserSummary;
      workspaces: WorkspaceOption[];
      activeWorkspace: WorkspaceOption | null;
      roles?: RoleCode[];
    }) => {
      if (data.accessToken) setAccessToken(data.accessToken, data.csrfToken);
      setUser(data.user);
      setWorkspaces(data.workspaces);
      setActiveWorkspace(data.activeWorkspace);
      const nextRoles =
        data.roles ??
        ([
          ...(data.activeWorkspace ? [data.activeWorkspace.role] : []),
          ...data.user.adminRoles,
          ...(data.user.isQaActor ? (['ROOT_QA'] as RoleCode[]) : []),
        ] as RoleCode[]);
      setRoles(nextRoles);
      if (data.activeWorkspace) {
        try {
          localStorage.setItem(
            'kd_last_ws',
            `${data.activeWorkspace.ws}:${data.activeWorkspace.orgId ?? ''}`
          );
        } catch {
          // ignore
        }
      }
    },
    []
  );

  const switchWorkspace = useCallback(
    async (ws: WorkspaceType, orgId?: string | null) => {
      const res = await apiFetch<{
        accessToken: string;
        activeWorkspace: WorkspaceOption;
        roles: RoleCode[];
        workspaces: WorkspaceOption[];
      }>('/auth/switch-workspace', {
        method: 'POST',
        body: JSON.stringify({ ws, orgId }),
      });
      setAccessToken(res.accessToken);
      setActiveWorkspace(res.activeWorkspace);
      setWorkspaces(res.workspaces);
      setRoles(res.roles);
      try {
        localStorage.setItem('kd_last_ws', `${ws}:${res.activeWorkspace.orgId ?? ''}`);
      } catch {
        // ignore
      }
      return res.activeWorkspace;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST', skipAuthRefresh: true });
    } catch {
      // ignore
    }
    clearAuth();
  }, [clearAuth]);

  useEffect(() => {
    setOnAuthLost(clearAuth);
    let mounted = true;
    (async () => {
      try {
        const t = await apiFetch<{ displayDate: string }>('/system/time', { skipAuthRefresh: true });
        if (mounted && t.displayDate) setServerDate(t.displayDate);
      } catch {
        // ignore
      }
      const ok = await silentRefresh();
      if (ok && mounted) {
        try {
          await refreshMe();
        } catch {
          clearAuth();
        }
      }
      if (mounted) setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, [clearAuth, refreshMe]);

  const perms = useMemo(() => getPermsForRoles(roles), [roles]);
  const can = useCallback((perm: PermissionCode) => hasPerm(roles, perm), [roles]);
  const hasAdminRole = useCallback(
    (role: AdminRole) => Boolean(user?.adminRoles.includes(role)),
    [user]
  );

  const value = useMemo<AuthState>(
    () => ({
      ready,
      user,
      workspaces,
      activeWorkspace,
      roles,
      perms,
      orgPolicy,
      serverDate,
      toast,
      showToast,
      setSessionData,
      refreshMe,
      switchWorkspace,
      logout,
      can,
      hasAdminRole,
    }),
    [
      ready,
      user,
      workspaces,
      activeWorkspace,
      roles,
      perms,
      orgPolicy,
      serverDate,
      toast,
      showToast,
      setSessionData,
      refreshMe,
      switchWorkspace,
      logout,
      can,
      hasAdminRole,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function homePathForWorkspace(ws: WorkspaceType | null, adminRoles: AdminRole[] = []): string {
  if (ws === 'bidder') return '/b/home';
  if (ws === 'agency') return '/a/home';
  if (ws === 'expert') return '/e/tasks';
  if (adminRoles.length > 0) return '/admin';
  return '/me';
}
