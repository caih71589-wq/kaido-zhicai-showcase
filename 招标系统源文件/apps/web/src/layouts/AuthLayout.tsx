import React, { useEffect, useRef, useState } from 'react';
import type { WorkspaceType } from '@kaido/shared';
import { BrandLogo } from '../components/BrandLogo';
import { LoginGoldRain } from '../components/auth/LoginGoldRain';
import { TripartiteTriad3D } from '../components/auth/TripartiteTriad3D';

export function AuthLayout({
  lockedWs = null,
  children,
}: {
  lockedWs?: WorkspaceType | null;
  children: React.ReactNode;
}) {
  const layoutRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const footRef = useRef<HTMLElement | null>(null);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    document.documentElement.classList.add('auth-locked');
    document.body.classList.add('auth-locked');
    return () => {
      document.documentElement.classList.remove('auth-locked');
      document.body.classList.remove('auth-locked');
    };
  }, []);

  // Viewport Fit Guard：四档分辨率下严控单屏零滚动、零按钮裁切
  useEffect(() => {
    const layout = layoutRef.current;
    const stage = stageRef.current;
    if (!layout || !stage) return;

    const recalc = () => {
      layout.style.setProperty('--auth-fit-scale', '1');
      const footH = footRef.current?.offsetHeight ?? 28;
      const availH = window.innerHeight - footH - 28;
      const contentH = stage.scrollHeight;
      if (contentH > availH) {
        setCompact(true);
        const scale = Math.max(0.78, Math.min(1, availH / contentH));
        layout.style.setProperty('--auth-fit-scale', scale.toFixed(3));
      } else {
        setCompact(false);
        layout.style.setProperty('--auth-fit-scale', '1');
      }
    };

    recalc();
    const obs = new ResizeObserver(recalc);
    obs.observe(stage);
    window.addEventListener('resize', recalc);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', recalc);
    };
  }, [children]);

  return (
    <div
      ref={layoutRef}
      className="auth-layout"
      data-ws={lockedWs ?? 'bidder'}
      data-density={compact ? 'compact' : undefined}
    >
      <section className="auth-side" aria-label="品牌视觉区">
        <LoginGoldRain />
        <div className="auth-top-copy">
          <div className="auth-brand">
            <BrandLogo size={38} />
            <span className="auth-brand-name">
              KaiDo智<em>采</em>
            </span>
          </div>
          <h2 className="auth-slogan">
            <span className="slogan-line">招、投、评，</span>
            <span className="slogan-line">
              各守其位，一处<em>协同</em>。
            </span>
          </h2>
        </div>
      </section>

      <TripartiteTriad3D lockedWs={lockedWs} />

      <section className="auth-main" aria-label="认证交互区">
        <div ref={stageRef} className="auth-fit-stage">
          {children}
        </div>
        <footer ref={footRef} className="auth-foot">
          © 2026 KaiDo智采 · 服务协议 · 隐私政策
        </footer>
      </section>
    </div>
  );
}
