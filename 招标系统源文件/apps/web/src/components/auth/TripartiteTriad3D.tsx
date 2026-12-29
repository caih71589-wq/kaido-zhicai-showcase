import { useEffect, useRef } from 'react';
import type { WorkspaceType } from '@kaido/shared';
import { BrandLogo } from '../BrandLogo';
import sealBidderUrl from '@/assets/objects/ws-seal-bidder.svg';
import sealAgencyUrl from '@/assets/objects/ws-seal-agency.svg';
import sealExpertUrl from '@/assets/objects/ws-seal-expert.svg';

const TRIAD_R = 1.9;
const TRIAD_CAM_Z = 10.6;
const TRIAD_ANGLES = [180, 60, 300]; // 左（水平选中基准） / 右上 / 右下
const TRIAD_PAIRS: [number, number, number][] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 2, 0],
];

const ENTITY_META: Array<{ id: number; ws: WorkspaceType; label: string; src: string }> = [
  { id: 0, ws: 'bidder', label: '投', src: sealBidderUrl },
  { id: 1, ws: 'agency', label: '招', src: sealAgencyUrl },
  { id: 2, ws: 'expert', label: '评', src: sealExpertUrl },
];

type Vec3 = [number, number, number];

function slotVec(slotIdx: number): Vec3 {
  const rad = (TRIAD_ANGLES[slotIdx] * Math.PI) / 180;
  return [Math.cos(rad) * TRIAD_R, Math.sin(rad) * TRIAD_R, 0];
}

function slotUnit(slotIdx: number): Vec3 {
  const rad = (TRIAD_ANGLES[slotIdx] * Math.PI) / 180;
  return [Math.cos(rad), Math.sin(rad), 0];
}

function rotateAroundAxis(v: Vec3, k: Vec3, theta: number): Vec3 {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  const dot = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
  const cx = k[1] * v[2] - k[2] * v[1];
  const cy = k[2] * v[0] - k[0] * v[2];
  const cz = k[0] * v[1] - k[1] * v[0];
  return [
    v[0] * c + cx * s + k[0] * dot * (1 - c),
    v[1] * c + cy * s + k[1] * dot * (1 - c),
    v[2] * c + cz * s + k[2] * dot * (1 - c),
  ];
}

// cubic-bezier(0.72, 0, 0.2, 1.24)
function cubicBezierY(t: number): number {
  const x1 = 0.72;
  const y1 = 0;
  const x2 = 0.2;
  const y2 = 1.24;
  const sampleX = (u: number) => 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
  const sampleY = (u: number) => 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) * 0.5;
    if (sampleX(mid) < t) lo = mid;
    else hi = mid;
  }
  return sampleY((lo + hi) * 0.5);
}

export function TripartiteTriad3D({ lockedWs }: { lockedWs: WorkspaceType | null }) {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sealRefs = useRef<Array<HTMLDivElement | null>>([null, null, null]);
  const lockedRef = useRef<WorkspaceType | null>(lockedWs);

  const stateRef = useRef({
    slotOccupant: [2, 0, 1] as [number, number, number], // 左(水平)=评(2), 右上=投(0), 右下=招(1)
    flipping: false,
    pairIdx: 0,
    lastPairIdx: -1,
    dir: 1,
    flipStart: 0,
    pauseUntil: 0,
    targetLockWs: null as WorkspaceType | null,
  });

  useEffect(() => {
    lockedRef.current = lockedWs;
    const st = stateRef.current;
    st.targetLockWs = lockedWs;
    if (lockedWs) {
      const targetEntity = ENTITY_META.find((e) => e.ws === lockedWs)?.id ?? 0;
      const curSlot = st.slotOccupant.indexOf(targetEntity);
      if (curSlot !== 0 && !st.flipping) {
        // 选择包含 curSlot 与 0 的那组配对，单次 3D 两角翻面旋定至左侧水平槽位
        const pairIdx = curSlot === 1 ? 0 : 1;
        st.pairIdx = pairIdx;
        st.dir = Math.random() < 0.5 ? 1 : -1;
        st.flipping = true;
        st.flipStart = performance.now();
      }
    } else if (!st.flipping) {
      st.pauseUntil = performance.now() + 420;
    }
  }, [lockedWs]);

  useEffect(() => {
    const anchor = anchorRef.current;
    const canvas = canvasRef.current;
    if (!anchor || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;

    function project(pt: Vec3, size: number) {
      const fovScale = size * 0.36;
      const denom = Math.max(2, TRIAD_CAM_Z - pt[2]);
      const persp = TRIAD_CAM_Z / denom;
      return {
        x: size * 0.5 + (pt[0] / TRIAD_R) * fovScale * persp,
        y: size * 0.5 - (pt[1] / TRIAD_R) * fovScale * persp,
        z: pt[2],
        scale: Math.max(0.76, Math.min(1.22, persp)),
      };
    }

    function renderFrame(now: number) {
      if (!anchor || !canvas || !ctx) return;
      const size = anchor.clientWidth || 498;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(size * dpr);
      if (canvas.width !== targetW || canvas.height !== targetW) {
        canvas.width = targetW;
        canvas.height = targetW;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const st = stateRef.current;
      const positions: Vec3[] = [slotVec(0), slotVec(1), slotVec(2)];

      if (st.flipping) {
        const elapsed = now - st.flipStart;
        const duration = 640;
        const rawT = Math.min(1, Math.max(0, elapsed / duration));
        const eased = reducedMotion ? 1 : cubicBezierY(rawT);
        const [si, sj, sk] = TRIAD_PAIRS[st.pairIdx];
        const axis = slotUnit(sk);
        const angle = st.dir * Math.PI * eased;
        positions[si] = rotateAroundAxis(slotVec(si), axis, angle);
        positions[sj] = rotateAroundAxis(slotVec(sj), axis, angle);
        positions[sk] = slotVec(sk);

        if (rawT >= 1) {
          const tmp = st.slotOccupant[si];
          st.slotOccupant[si] = st.slotOccupant[sj];
          st.slotOccupant[sj] = tmp;
          st.flipping = false;
          st.lastPairIdx = st.pairIdx;
          st.pauseUntil = now + 560;
          positions[0] = slotVec(0);
          positions[1] = slotVec(1);
          positions[2] = slotVec(2);
        }
      } else if (!reducedMotion) {
        if (st.targetLockWs) {
          const targetEntity = ENTITY_META.find((e) => e.ws === st.targetLockWs)?.id ?? 0;
          const curSlot = st.slotOccupant.indexOf(targetEntity);
          if (curSlot !== 0) {
            st.pairIdx = curSlot === 1 ? 0 : 1;
            st.dir = Math.random() < 0.5 ? 1 : -1;
            st.flipping = true;
            st.flipStart = now;
          }
        } else if (now >= st.pauseUntil) {
          const candidates = [0, 1, 2].filter((idx) => idx !== st.lastPairIdx);
          st.pairIdx = candidates[Math.floor(Math.random() * candidates.length)];
          st.dir = Math.random() < 0.5 ? 1 : -1;
          st.flipping = true;
          st.flipStart = now;
        }
      }

      const center = project([0, 0, 0], size);
      const projected = positions.map((p) => project(p, size));

      // 仅绘制圆心 K 到三顶点的 3 条加粗实心黄铜连线（按实时 z 深度排序，无任何外圆/三角框/辅助线）
      const rods = [0, 1, 2]
        .map((slotIdx) => ({
          slotIdx,
          end: projected[slotIdx],
          midZ: projected[slotIdx].z * 0.5,
        }))
        .sort((a, b) => a.midZ - b.midZ);

      for (const rod of rods) {
        const depth = Math.max(0, Math.min(1, (rod.end.z + TRIAD_R) / (2 * TRIAD_R)));
        const coreW = 4.5 + depth * 2.2;
        const rimW = coreW + 2.4;

        ctx.lineCap = 'butt';
        // 1. 深古铜外描边（确保在宣纸亮底与深蓝暗底上均具强对比度）
        ctx.beginPath();
        ctx.moveTo(center.x, center.y);
        ctx.lineTo(rod.end.x, rod.end.y);
        ctx.strokeStyle = 'rgba(72, 48, 14, 0.68)';
        ctx.lineWidth = rimW;
        ctx.stroke();

        // 2. 100% 不透明实心黄铜主体
        const grad = ctx.createLinearGradient(center.x, center.y, rod.end.x, rod.end.y);
        grad.addColorStop(0, '#9E7530');
        grad.addColorStop(0.5, depth > 0.5 ? '#DFB86B' : '#BA8E40');
        grad.addColorStop(1, '#F1DCA6');
        ctx.beginPath();
        ctx.moveTo(center.x, center.y);
        ctx.lineTo(rod.end.x, rod.end.y);
        ctx.strokeStyle = grad;
        ctx.lineWidth = coreW;
        ctx.stroke();

        // 3. 中心亮金高光丝
        ctx.beginPath();
        ctx.moveTo(center.x, center.y);
        ctx.lineTo(rod.end.x, rod.end.y);
        ctx.strokeStyle = '#F6E6B8';
        ctx.lineWidth = 1.2 + depth * 0.5;
        ctx.stroke();
      }

      // 更新三枚 SVG 印章位置（完全不透明 opacity:1，正立清晰，按实时 z 调控缩放与 zIndex）
      for (let slotIdx = 0; slotIdx < 3; slotIdx++) {
        const entityId = st.slotOccupant[slotIdx];
        const el = sealRefs.current[entityId];
        if (!el) continue;
        const pt = projected[slotIdx];
        const dx = pt.x - size * 0.5;
        const dy = pt.y - size * 0.5;
        el.style.transform = `translate(-50%, -50%) translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0) scale(${pt.scale.toFixed(3)})`;
        el.style.zIndex = String(15 + Math.round(pt.z * 6));
        el.style.opacity = '1';
        el.style.filter = 'none';
      }

      rafId = requestAnimationFrame(renderFrame);
    }

    stateRef.current.pauseUntil = performance.now() + 560;
    rafId = requestAnimationFrame(renderFrame);

    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div ref={anchorRef} className="triad-anchor" aria-hidden="true">
      <canvas ref={canvasRef} className="triad-canvas" />
      <div className="triad-core">
        <BrandLogo size={76} />
      </div>
      {ENTITY_META.map((item) => (
        <div
          key={item.ws}
          ref={(el) => {
            sealRefs.current[item.id] = el;
          }}
          className={`triad-seal ${lockedWs === item.ws ? 'is-active' : ''}`}
        >
          <img src={item.src} alt={item.label} width="100%" height="100%" />
        </div>
      ))}
    </div>
  );
}
