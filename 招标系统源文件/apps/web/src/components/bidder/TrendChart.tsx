import { useState } from 'react';

type IndustryType = '全部行业' | '智慧城市' | '软件信息化' | '工程建设';

const INDUSTRIES: IndustryType[] = ['全部行业', '智慧城市', '软件信息化', '工程建设'];

const BASE_DATES = [
  '10.28', '10.30', '11.01', '11.03', '11.05',
  '11.07', '11.09', '11.11', '11.13', '11.15',
  '11.17', '11.19', '11.21', '11.23', '11.26',
];

const RAW_BY_INDUSTRY: Record<IndustryType, { total: number[]; matched: number[] }> = {
  全部行业: {
    total: [820, 910, 860, 1020, 980, 1140, 1090, 1340, 1180, 1210, 1150, 1290, 1220, 1260, 1284],
    matched: [12, 14, 13, 18, 16, 21, 19, 26, 20, 22, 18, 24, 21, 22, 23],
  },
  智慧城市: {
    total: [310, 340, 325, 390, 360, 440, 415, 510, 450, 460, 430, 495, 470, 488, 512],
    matched: [5, 6, 5, 8, 7, 10, 8, 12, 9, 10, 8, 11, 9, 10, 11],
  },
  软件信息化: {
    total: [290, 330, 315, 380, 370, 420, 410, 490, 445, 465, 440, 485, 460, 480, 492],
    matched: [5, 6, 6, 7, 7, 8, 8, 10, 8, 9, 8, 10, 9, 9, 9],
  },
  工程建设: {
    total: [220, 240, 220, 250, 250, 280, 265, 340, 285, 285, 280, 310, 290, 292, 280],
    matched: [2, 2, 2, 3, 2, 3, 3, 4, 3, 3, 2, 3, 3, 3, 3],
  },
};

export const INDUSTRY_DISTRIBUTION = [
  { name: '智慧城市', share: 48 },
  { name: '软件信息化', share: 35 },
  { name: '工程建设', share: 17 },
];

export function TrendChart() {
  const [industry, setIndustry] = useState<IndustryType>('全部行业');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = RAW_BY_INDUSTRY[industry];
  const maxMatched = Math.max(...series.matched);
  const data = BASE_DATES.map((date, idx) => ({
    date,
    totalCount: series.total[idx],
    matchedCount: series.matched[idx],
    isPeak: series.matched[idx] === maxMatched || idx === BASE_DATES.length - 1,
  }));

  const w = 660;
  const h = 230;
  const padL = 36;
  const padR = 32;
  const padT = 26;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const maxTotal = Math.max(...data.map((d) => d.totalCount)) * 1.15;
  const maxM = Math.max(...data.map((d) => d.matchedCount)) * 1.25;
  const stepX = plotW / data.length;
  const barW = Math.max(10, stepX * 0.42);

  const points = data.map((d, i) => {
    const cx = padL + stepX * i + stepX / 2;
    const barH = (d.totalCount / maxTotal) * plotH;
    const barY = padT + plotH - barH;
    const lineY = padT + plotH - (d.matchedCount / maxM) * plotH;
    return { ...d, cx, barH, barY, lineY };
  });

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.cx.toFixed(1)} ${pt.lineY.toFixed(1)}`)
    .join(' ');

  const activePoint = hoverIdx !== null ? points[hoverIdx] : points[points.length - 1];

  return (
    <div className="panel" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <div className="eyebrow">30-Day Trend · 招采趋势与 AI 命中分析</div>
          <div style={{ marginTop: '6px', fontSize: 'var(--t-sm)', color: 'var(--ink-2)' }}>
            <span className="num" style={{ color: 'var(--ink)' }}>{activePoint.date}</span>
            {' · '}全网公告 <b className="num">{activePoint.totalCount}</b> 条 · AI 命中{' '}
            <b className="num" style={{ color: 'var(--seal)' }}>{activePoint.matchedCount}</b> 个
          </div>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {INDUSTRIES.map((item) => (
            <button
              key={item}
              type="button"
              className="chip"
              aria-pressed={industry === item}
              onClick={() => setIndustry(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ width: '100%', height: 'auto', marginTop: '12px', overflow: 'visible' }}
        role="img"
        aria-label="近 30 天招采趋势与 AI 商机命中折线柱状图"
      >
        {[0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padT + plotH * (1 - ratio);
          return <line key={ratio} x1={padL} x2={w - padR} y1={y} y2={y} stroke="rgba(21,18,15,0.10)" strokeWidth="1" />;
        })}
        <line x1={padL} x2={w - padR} y1={padT + plotH} y2={padT + plotH} stroke="rgba(21,18,15,0.85)" strokeWidth="1" />

        {points.map((pt, i) => {
          const isHovered = hoverIdx === i;
          return (
            <g
              key={pt.date}
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              style={{ cursor: 'pointer' }}
            >
              <rect x={pt.cx - stepX / 2} y={padT} width={stepX} height={plotH} fill="transparent" />
              <rect
                x={pt.cx - barW / 2}
                y={pt.barY}
                width={barW}
                height={pt.barH}
                fill={isHovered ? '#4B453C' : 'rgba(142,134,120,0.42)'}
              />
              {i % 2 === 0 && (
                <text x={pt.cx} y={h - 10} textAnchor="middle" fontSize="10" fontFamily="JetBrains Mono, monospace" fill="#8E8678">
                  {pt.date}
                </text>
              )}
            </g>
          );
        })}

        <path d={linePath} fill="none" stroke="#15120F" strokeWidth="1.75" />

        {points.map((pt, i) => {
          const highlight = pt.isPeak || hoverIdx === i;
          return (
            <g key={`dot-${pt.date}`}>
              <circle
                cx={pt.cx}
                cy={pt.lineY}
                r={highlight ? 4.5 : 2.5}
                fill={pt.isPeak ? '#C8321C' : '#15120F'}
                stroke="#F8F5ED"
                strokeWidth="1.5"
              />
              {pt.isPeak && (
                <text
                  x={pt.cx}
                  y={pt.lineY - 10}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                  fill="#C8321C"
                >
                  {pt.matchedCount}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div style={{ display: 'flex', gap: '20px', fontSize: '12px', color: 'var(--ink-3)', marginTop: '4px', flexWrap: 'wrap' }}>
        <span>柱状：每日全网公告数</span>
        <span>折线：AI 高匹配命中</span>
        <span style={{ color: 'var(--seal)' }}>朱点：命中峰值标注</span>
      </div>
    </div>
  );
}
