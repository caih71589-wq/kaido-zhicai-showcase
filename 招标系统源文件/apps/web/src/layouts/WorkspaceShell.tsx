import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PERMS, type WorkspaceType } from '@kaido/shared';
import { BrandLogo } from '@/components/BrandLogo';
import { Watermark } from '@/components/Watermark';
import { QaDrawer } from '@/components/QaDrawer';
import { homePathForWorkspace, useAuth } from '@/auth/AuthContext';
import { ORG_NAV, WORKSPACE_NAV } from './nav';
import sealBidderUrl from '@/assets/objects/ws-seal-bidder.svg';
import sealAgencyUrl from '@/assets/objects/ws-seal-agency.svg';
import sealExpertUrl from '@/assets/objects/ws-seal-expert.svg';

const SEAL_BY_WS: Record<WorkspaceType, { url: string; name: string }> = {
  bidder: { url: sealBidderUrl, name: '投标工作台' },
  agency: { url: sealAgencyUrl, name: '招采工作台' },
  expert: { url: sealExpertUrl, name: '评审工作台' },
};

export function WorkspaceShell({
  ws,
  mode = 'workspace',
  children,
}: {
  ws: WorkspaceType;
  mode?: 'workspace' | 'org' | 'me' | 'admin';
  children: React.ReactNode;
}) {
  const {
    user,
    workspaces,
    activeWorkspace,
    orgPolicy,
    serverDate,
    can,
    switchWorkspace,
    logout,
    toast,
    showToast,
  } = useAuth();
  const loc = useLocation();
  const navigate = useNavigate();

  const [wsOpen, setWsOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const [idleWarnSec, setIdleWarnSec] = useState<number | null>(null);

  const isExpert = ws === 'expert' && mode === 'workspace';
  const navList =
    mode === 'org'
      ? ORG_NAV
      : mode === 'me'
        ? [{ path: '/me', label: '个人中心' }]
        : mode === 'admin'
          ? [{ path: '/admin', label: '三员后台' }]
          : WORKSPACE_NAV[ws];

  const visibleNav = navList.filter((item) => !item.perm || can(item.perm));
  const currentNav = visibleNav.find((n) => loc.pathname.startsWith(n.path.replace('/active/', '/'))) ?? visibleNav[0];
  const sealInfo = SEAL_BY_WS[ws];

  // 空闲会话超时保护（评审端强制 15 分钟，企业端跟随安全策略默认 30 分钟）
  useEffect(() => {
    const limitMin = isExpert ? 15 : orgPolicy?.idleTimeoutMin ?? 30;
    const warnAtMs = Math.max(60_000, (limitMin - 1) * 60_000);
    let lastActive = Date.now();
    const bump = () => {
      lastActive = Date.now();
    };
    const events = ['mousemove', 'keydown', 'click'];
    events.forEach((ev) => window.addEventListener(ev, bump, { passive: true }));
    const timer = window.setInterval(() => {
      const idleMs = Date.now() - lastActive;
      if (idleMs >= warnAtMs) {
        const remain = Math.max(0, Math.ceil((limitMin * 60_000 - idleMs) / 1000));
        setIdleWarnSec(remain);
        if (remain === 0) {
          logout().then(() => navigate('/login', { replace: true }));
        }
      }
    }, 1000);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bump));
      window.clearInterval(timer);
    };
  }, [isExpert, orgPolicy?.idleTimeoutMin, logout, navigate]);

  // 评审端强制禁用复制/右键/拖拽
  useEffect(() => {
    if (!isExpert) return;
    const prevent = (e: Event) => e.preventDefault();
    document.addEventListener('copy', prevent);
    document.addEventListener('contextmenu', prevent);
    document.addEventListener('dragstart', prevent);
    return () => {
      document.removeEventListener('copy', prevent);
      document.removeEventListener('contextmenu', prevent);
      document.removeEventListener('dragstart', prevent);
    };
  }, [isExpert]);

  const watermarkEnabled = isExpert || (orgPolicy?.watermarkEnabled ?? true);
  const watermarkText = `${user?.name ?? '成员'} ${activeWorkspace?.employeeNo ?? user?.id.slice(-4) ?? ''} ${serverDate}`;

  const handleSwitch = async (targetWs: WorkspaceType, orgId: string | null) => {
    setWsOpen(false);
    await switchWorkspace(targetWs, orgId);
    showToast(`已切换至${SEAL_BY_WS[targetWs].name}`);
    navigate(homePathForWorkspace(targetWs));
  };

  return (
    <div className={`shell ${isExpert ? 'expert-protected' : ''}`} data-ws={ws}>
      <aside className="rail">
        <Link to={homePathForWorkspace(ws)} className="brand" aria-label="KaiDo智采">
          <BrandLogo size={34} />
          <span className="brand-text">
            <span className="brand-en">KaiDo</span>智<i>采</i>
          </span>
        </Link>

        <img className="ws-seal-rail" src={sealInfo.url} alt={sealInfo.name} title={sealInfo.name} />

        <nav className="nav" aria-label="工作台导航">
          {visibleNav.map((item) => {
            const isCurrent =
              loc.pathname === item.path ||
              (item.path.includes('/active/') && loc.pathname.endsWith(item.path.split('/active/')[1]));
            return (
              <Link
                key={item.path}
                to={item.path}
                aria-current={isCurrent ? 'page' : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ws-rail-footer">
          <span className="eyebrow">V 1.0</span>
        </div>
      </aside>

      <main className="reveal">
        <div className="print-expert-block">评审材料涉密 · 依据《招标投标法》第三十八条禁止打印</div>

        <header className="ws-top-bar">
          <div className="ws-crumb">
            <span>
              {mode === 'org'
                ? '企业管理后台'
                : mode === 'me'
                  ? '个人中心'
                  : mode === 'admin'
                    ? '平台三员管理后台'
                    : sealInfo.name}{' '}
              / <b>{currentNav?.label ?? '概览'}</b>
            </span>
            {activeWorkspace && !isExpert && mode !== 'admin' && (
              <span className="seal quiet">{activeWorkspace.orgName}</span>
            )}
          </div>

          <div className="ws-top-right">
            {isExpert && <span className="ws-countdown-pill">保密评审模式 · 防锚定已启</span>}

            {/* 仅当用户真正拥有 ≥2 个空间时才渲染空间切换器；单一身份账户不显示 */}
            {workspaces.length >= 2 && !isExpert && (
              <div className="ws-switcher-wrap">
                <button
                  type="button"
                  className="ws-switcher-btn"
                  onClick={() => {
                    setWsOpen((v) => !v);
                    setUserOpen(false);
                  }}
                >
                  <span>{activeWorkspace ? `${SEAL_BY_WS[activeWorkspace.ws].name}` : '选择空间'}</span>
                  <span>▾</span>
                </button>
                {wsOpen && (
                  <div className="ws-dropdown">
                    {workspaces.map((w) => (
                      <button
                        key={`${w.ws}-${w.orgId ?? 'exp'}`}
                        type="button"
                        className="ws-dropdown-item"
                        onClick={() => handleSwitch(w.ws, w.orgId)}
                      >
                        <div>
                          <div>
                            <strong>{SEAL_BY_WS[w.ws].name}</strong> · {w.roleLabel}
                          </div>
                          <div className="eyebrow">{w.orgName}</div>
                        </div>
                        {activeWorkspace?.ws === w.ws && activeWorkspace?.orgId === w.orgId && (
                          <span className="seal ok">当前</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {user?.isQaActor && (
              <button type="button" className="btn sm" onClick={() => setQaOpen(true)}>
                灰盒查验
              </button>
            )}

            <span className="num">{serverDate}</span>

            <div className="ws-menu-wrap">
              <button
                type="button"
                className="ws-avatar-btn"
                onClick={() => {
                  setUserOpen((v) => !v);
                  setWsOpen(false);
                }}
              >
                <span className="ws-avatar-circle">{user?.name?.slice(0, 1) ?? '员'}</span>
                <span>{user?.name ?? '用户'}</span>
              </button>
              {userOpen && (
                <div className="ws-dropdown">
                  <button
                    type="button"
                    className="ws-dropdown-item"
                    onClick={() => {
                      setUserOpen(false);
                      navigate('/me');
                    }}
                  >
                    <span>个人中心与安全设置</span>
                    <span className="mono">/me</span>
                  </button>
                  {can(PERMS.ORG_MEMBER_MANAGE) && (
                    <button
                      type="button"
                      className="ws-dropdown-item"
                      onClick={() => {
                        setUserOpen(false);
                        navigate('/org/members');
                      }}
                    >
                      <span>企业管理与 SM3 审计</span>
                      <span className="mono">/org</span>
                    </button>
                  )}
                  {user && user.adminRoles.length > 0 && (
                    <button
                      type="button"
                      className="ws-dropdown-item"
                      onClick={() => {
                        setUserOpen(false);
                        navigate('/admin');
                      }}
                    >
                      <span>平台三员分立后台</span>
                      <span className="mono">/admin</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="ws-dropdown-item danger"
                    onClick={async () => {
                      setUserOpen(false);
                      await logout();
                      navigate('/login', { replace: true });
                    }}
                  >
                    <span>退出登录</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {children}
      </main>

      <Watermark text={watermarkText} enabled={watermarkEnabled} />
      <QaDrawer open={qaOpen} onClose={() => setQaOpen(false)} />
      {toast && <div className="toast">{toast}</div>}

      {idleWarnSec !== null && (
        <div className="modal-backdrop">
          <div className="modal-card stack-md">
            <span className="eyebrow">SESSION TIMEOUT WARNING</span>
            <h2>会话即将过期</h2>
            <div className="gauge num">00:{String(idleWarnSec).padStart(2, '0')}</div>
            <p>为保障招投标涉密数据安全，长时间无操作将自动退出当前会话。</p>
            <div className="row-actions">
              <button type="button" className="btn primary" onClick={() => setIdleWarnSec(null)}>
                继续工作
              </button>
              <button
                type="button"
                className="btn"
                onClick={async () => {
                  setIdleWarnSec(null);
                  await logout();
                  navigate('/login', { replace: true });
                }}
              >
                退出登录
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
