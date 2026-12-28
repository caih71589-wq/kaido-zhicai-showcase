import { useEffect, useRef } from 'react';

export function LoginGoldRain() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const glyphs = '¥$€£₩0123456789万亿标.%+';
    const colW = 20;
    const rowH = 19;
    let width = 0;
    let height = 0;
    let rafId = 0;

    interface RainCol {
      head: number;
      speed: number;
      len: number;
      chars: string[];
    }

    let cols: RainCol[] = [];
    const pickGlyph = () => glyphs[Math.floor(Math.random() * glyphs.length)];

    function makeCol(maxRows: number, randomStart: boolean): RainCol {
      const len = 10 + Math.floor(Math.random() * 10);
      return {
        head: randomStart ? Math.floor(Math.random() * (maxRows + len)) : -Math.floor(Math.random() * 8),
        speed: 0.35 + Math.random() * 0.55,
        len,
        chars: Array.from({ length: maxRows + 24 }, pickGlyph),
      };
    }

    function resize() {
      if (!canvas || !parent || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = parent.clientWidth;
      height = parent.clientHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.max(1, Math.ceil(width / colW));
      const maxRows = Math.max(8, Math.ceil(height / rowH) + 2);
      cols = Array.from({ length: count }, (_, i) => cols[i] || makeCol(maxRows, true));
    }

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(parent);

    function drawFrame(mutate: boolean) {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      ctx.font = '500 13px "JetBrains Mono", monospace';
      const maxRows = Math.ceil(height / rowH) + 2;

      for (let i = 0; i < cols.length; i++) {
        const col = cols[i];
        const headRow = Math.floor(col.head);
        const x = i * colW + 4;

        for (let k = 0; k < col.len; k++) {
          const r = headRow - k;
          if (r < 0 || r >= maxRows) continue;
          const slot = ((r % col.chars.length) + col.chars.length) % col.chars.length;
          if (mutate && (k === 0 || Math.random() < 0.14)) {
            col.chars[slot] = pickGlyph();
          }
          const y = r * rowH + 16;
          if (k === 0) {
            ctx.fillStyle = 'rgba(241, 220, 166, 0.95)';
          } else if (k === 1) {
            ctx.fillStyle = 'rgba(226, 187, 108, 0.78)';
          } else {
            const alpha = Math.max(0.06, 0.62 * (1 - k / col.len));
            ctx.fillStyle = `rgba(201, 161, 90, ${alpha.toFixed(2)})`;
          }
          ctx.fillText(col.chars[slot], x, y);
        }

        if (mutate) {
          col.head += col.speed;
          if (headRow - col.len > maxRows) {
            cols[i] = makeCol(maxRows, false);
          }
        }
      }
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      drawFrame(false);
      return () => observer.disconnect();
    }

    let last = 0;
    const tick = (ts: number) => {
      if (ts - last >= 55) {
        last = ts;
        drawFrame(true);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={canvasRef} className="auth-rain" aria-hidden="true" />;
}
