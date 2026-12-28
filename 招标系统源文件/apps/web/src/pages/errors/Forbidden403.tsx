import { useNavigate } from 'react-router-dom';
import type { WorkspaceType } from '@kaido/shared';
import fengtiaoSvg from '@/assets/objects/obj-fengtiao.svg';
import { homePathForWorkspace, useAuth } from '@/auth/AuthContext';

export default function Forbidden403({
  requiredWs,
  requiredPerm,
  reason,
}: {
  requiredWs?: WorkspaceType;
  requiredPerm?: string;
  reason?: string;
}) {
  const { activeWorkspace, user } = useAuth();
  const navigate = useNavigate();

  const wsName =
    activeWorkspace?.ws === 'bidder'
      ? '投标工作台'
      : activeWorkspace?.ws === 'agency'
        ? '招采工作台'
        : activeWorkspace?.ws === 'expert'
          ? '评审工作台'
          : '未绑定业务空间';

  const desc =
    reason ||
    (requiredWs
      ? `当前账户处于「${wsName}（${activeWorkspace?.roleLabel ?? '无'}）」，依据招投标三方隔离合规要求，无权访问目标端页面。`
      : `当前账户缺少所需权限（${requiredPerm ?? 'FORBIDDEN'}）。如需访问，请联系企业管理员。`);

  return (
    <div className="forbidden-wrap">
      <img src={fengtiaoSvg} alt="封条" />
      <span className="eyebrow">403 · ACCESS SEALED</span>
      <h1>无权查阅</h1>
      <p>{desc}</p>
      <div className="row-actions">
        <button
          type="button"
          className="btn primary"
          onClick={() => navigate(homePathForWorkspace(activeWorkspace?.ws ?? null, user?.adminRoles))}
        >
          返回工作台
        </button>
        <button type="button" className="btn" onClick={() => navigate('/me')}>
          个人中心
        </button>
      </div>
    </div>
  );
}
