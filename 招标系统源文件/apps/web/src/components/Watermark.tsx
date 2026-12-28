import { useEffect, useRef } from 'react';

export function Watermark({
  text,
  enabled,
}: {
  text: string;
  enabled: boolean;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!enabled) return;

    function buildBg(): string {
      const canvas = document.createElement('canvas');
      canvas.width = 280;
      canvas.height = 180;
      const ctx = canvas.getContext('2d');
      if (!ctx) return '';
      ctx.translate(140, 90);
      ctx.rotate((-22 * Math.PI) / 180);
      ctx.font = '400 13px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(21, 18, 15, 0.06)';
      ctx.textAlign = 'center';
      ctx.fillText(text, 0, 0);
      return `url(${canvas.toDataURL('image/png')})`;
    }

    const bg = buildBg();
    const apply = () => {
      const el = hostRef.current;
      if (!el) return;
      el.style.backgroundImage = bg;
      el.style.display = 'block';
      el.style.opacity = '1';
      el.style.visibility = 'visible';
    };

    apply();

    // MutationObserver 防止通过 DevTools 篡改或删除水印
    const obs = new MutationObserver(() => {
      window.setTimeout(apply, 120);
    });
    if (hostRef.current) {
      obs.observe(hostRef.current, { attributes: true, attributeFilter: ['style', 'class'] });
    }
    return () => obs.disconnect();
  }, [text, enabled]);

  if (!enabled) return null;
  return <div ref={hostRef} className="watermark-layer" aria-hidden="true" />;
}
