import React from 'react';
import { ROLE_META, useDemo } from '../context/DemoContext';
import type { DemoRole } from '../mock/types';
import { BrandLogo } from '../components/BrandLogo';
import { DemoController } from '../components/DemoController';

export const NAV_ITEMS = [
  { path: '/radar', label: '商机雷达', ready: true },
  { path: '/ai-reader', label: 'AI 智能读标', ready: true },
  { path: '/bid-writer', label: 'AI 标书编写', ready: false },
  { path: '/compliance', label: '合规与风控', ready: true },
  { path: '/opening-eval', label: '开标与评标', ready: true },
  { path: '/knowledge', label: '资质与知识库', ready: true },
  { path: '/projects', label: '项目全景看板', ready: true },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { route, navigate, role, setRole, projects, activeProjectId, setActiveProject, toast, pulseNavPath } =
    useDemo();

  const currentNav = NAV_ITEMS.find((item) => item.path === route.path) ?? NAV_ITEMS[0];
  const roleInfo = ROLE_META[role];

  return (
    <div className="shell">
      <aside className="rail">
        <a
          href="#/radar"
          className="brand"
          aria-label="KaiDo智采"
          style={{ textDecoration: 'none', color: 'inherit' }}
          onClick={(e) => {
            e.preventDefault();
            navigate('/radar');
          }}
        >
          <BrandLogo size={34} />
          <span className="brand-text">
            <span className="brand-en">KaiDo</span>智<i>采</i>
          </span>
        </a>

        <nav className="nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const isCurrent = route.path === item.path;
            const isPulsing = pulseNavPath === item.path;
            return (
              <a
                key={item.path}
                href={`#${item.path}`}
                aria-current={isCurrent ? 'page' : undefined}
                className={isPulsing ? 'pulse' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(item.path);
                }}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <span className="eyebrow" style={{ writingMode: 'vertical-rl' }}>
          V 0.2
        </span>
      </aside>

      <main className="reveal">
        <div className="top" style={{ '--i': 0 } as React.CSSProperties}>
          <div className="crumb" style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'nowrap', minWidth: 0 }}>
            <span style={{ whiteSpace: 'nowrap' }}>
              KaiDo智采 / <b>{currentNav.label}</b>
            </span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>
              <span className="eyebrow">演示项目</span>
              <select
                value={activeProjectId}
                onChange={(e) => setActiveProject(e.target.value)}
                aria-label="切换当前演示项目"
                style={{
                  border: 0,
                  borderBottom: '1px solid var(--line-strong)',
                  background: 'none',
                  color: 'var(--ink)',
                  font: '500 var(--t-sm) var(--f-body)',
                  padding: '2px 4px',
                  maxWidth: '240px',
                }}
              >
                {projects.slice(0, 6).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="user">
            <div style={{ display: 'flex', gap: '6px' }} aria-label="演示视角">
              {(Object.keys(ROLE_META) as DemoRole[]).map((r) => (
                <button
                  key={r}
                  className="chip"
                  aria-pressed={role === r}
                  onClick={() => setRole(r)}
                >
                  {ROLE_META[r].chip}
                </button>
              ))}
            </div>
            <span className="num">2026.11.26</span>
            <i aria-hidden="true" title={`当前视角印章：${roleInfo.stamp}`}>
              {roleInfo.stamp}
            </i>
            <span>{roleInfo.label}</span>
          </div>
        </div>

        {children}
      </main>

      <DemoController />
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
