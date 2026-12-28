import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Drawer, Seal } from './ui';
import { apiFetch } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';

export function QaDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user, activeWorkspace, switchWorkspace, showToast } = useAuth();
  const navigate = useNavigate();
  const [probe, setProbe] = useState<{
    cipher: string;
    qwenConfigured: boolean;
    aiFallback: string;
    auditVerify: { ok: boolean; count: number; latestHash?: string };
    viewer: { ws: string | null; orgId: string | null; permVersion: number; roles: string[] };
  } | null>(null);

  useEffect(() => {
    if (!open || !user?.isQaActor) return;
    apiFetch<typeof probe>('/ops/qa/probe')
      .then((res) => setProbe(res))
      .catch(() => setProbe(null));
  }, [open, user?.isQaActor]);

  if (!user?.isQaActor) return null;

  const jumpWs = async (ws: 'bidder' | 'agency' | 'expert', path: string) => {
    try {
      await switchWorkspace(ws);
      navigate(path);
      onClose();
      showToast(`灰盒切镜：已切换至 ${ws} 空间`);
    } catch {
      navigate(path);
      onClose();
    }
  };

  const resetSeed = async () => {
    await apiFetch('/ops/reset-seed', { method: 'POST', body: '{}' });
    showToast('演示种子数据与 SM3 审计链已重置');
    window.location.reload();
  };

  return (
    <Drawer open={open} eyebrow="ROOT QA · 灰盒查验探针" title="灰盒测试与状态核验" onClose={onClose}>
      <div className="stack-md">
        <div className="panel stack-sm">
          <div className="row-actions">
            <span className="eyebrow">当前令牌与隔离态</span>
            <Seal variant="ok">PV #{probe?.viewer.permVersion ?? user.permVersion}</Seal>
          </div>
          <div className="mono">
            ws={activeWorkspace?.ws ?? 'none'} · org={activeWorkspace?.orgCode ?? '-'} · roles=
            {probe?.viewer.roles.join(',') ?? '-'}
          </div>
          <div className="mono">
            cipher={probe?.cipher ?? 'aes-256-gcm'} · Qwen={probe?.qwenConfigured ? 'LIVE' : 'AUTO_FALLBACK'} ·
            SM3={probe?.auditVerify.ok ? `OK(${probe.auditVerify.count}条)` : 'BROKEN'}
          </div>
          <div className="mono">
            viewport={window.innerWidth}×{window.innerHeight}
          </div>
        </div>

        <div className="stack-sm">
          <span className="eyebrow">按域快速切镜验收</span>
          <div className="row-actions">
            <button type="button" className="btn sm" onClick={() => jumpWs('bidder', '/b/home')}>
              投标工作台
            </button>
            <button type="button" className="btn sm" onClick={() => jumpWs('agency', '/a/home')}>
              招采工作台
            </button>
            <button type="button" className="btn sm" onClick={() => jumpWs('expert', '/e/tasks')}>
              评审工作台
            </button>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                navigate('/org/members');
                onClose();
              }}
            >
              企业管理
            </button>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                navigate('/org/audit');
                onClose();
              }}
            >
              SM3 审计链
            </button>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                navigate('/admin');
                onClose();
              }}
            >
              三员后台
            </button>
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                navigate('/403');
                onClose();
              }}
            >
              403 封条页
            </button>
          </div>
        </div>

        <div className="panel stack-sm">
          <span className="eyebrow">种子数据管理</span>
          <p>将三端项目、评标进度、审批流与 SM3 审计链恢复到初始可演示状态。</p>
          <button type="button" className="btn danger sm" onClick={resetSeed}>
            重置全部种子数据
          </button>
        </div>
      </div>
    </Drawer>
  );
}
