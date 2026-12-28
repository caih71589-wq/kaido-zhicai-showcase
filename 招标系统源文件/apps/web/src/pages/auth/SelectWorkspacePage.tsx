import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { WorkspaceType } from '@kaido/shared';
import { AuthLayout } from '@/layouts/AuthLayout';
import { homePathForWorkspace, useAuth } from '@/auth/AuthContext';
import sealBidderUrl from '@/assets/objects/ws-seal-bidder.svg';
import sealAgencyUrl from '@/assets/objects/ws-seal-agency.svg';
import sealExpertUrl from '@/assets/objects/ws-seal-expert.svg';

const WS_INFO: Record<WorkspaceType, { label: string; seal: string }> = {
  bidder: { label: '投标工作台', seal: sealBidderUrl },
  agency: { label: '招采工作台', seal: sealAgencyUrl },
  expert: { label: '评审工作台', seal: sealExpertUrl },
};

export default function SelectWorkspacePage() {
  const { user, workspaces, switchWorkspace } = useAuth();
  const navigate = useNavigate();
  const [hoverWs, setHoverWs] = useState<WorkspaceType | null>(null);

  const pick = async (ws: WorkspaceType, orgId: string | null) => {
    await switchWorkspace(ws, orgId);
    navigate(homePathForWorkspace(ws), { replace: true });
  };

  return (
    <AuthLayout lockedWs={hoverWs}>
      <div className="auth-head-eyebrow">05 — WORKSPACE</div>
      <h1 className="auth-title">选择进入的工作台</h1>
      <p className="auth-sub">
        当前账号 {user?.name} 关联了 {workspaces.length} 个独立隔离空间，请选择本次会话进入的业务端。
      </p>

      <div className="auth-form">
        {workspaces.map((w) => (
          <button
            key={`${w.ws}-${w.orgId ?? 'exp'}`}
            type="button"
            className="ws-select-card"
            onMouseEnter={() => setHoverWs(w.ws)}
            onMouseLeave={() => setHoverWs(null)}
            onClick={() => pick(w.ws, w.orgId)}
          >
            <img src={WS_INFO[w.ws].seal} alt={WS_INFO[w.ws].label} width={44} height={44} />
            <div>
              <div className="type-card-title">{WS_INFO[w.ws].label}</div>
              <div className="auth-sub">
                {w.orgName} · {w.roleLabel}
              </div>
            </div>
          </button>
        ))}

        {user && user.adminRoles.length > 0 && (
          <button type="button" className="btn" onClick={() => navigate('/admin')}>
            进入平台三员分立管理后台（/admin）
          </button>
        )}
      </div>
    </AuthLayout>
  );
}
