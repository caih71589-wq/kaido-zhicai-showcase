import { useId } from 'react';

const COINS = [
  { tx: '-344px', rot: '-324deg', delay: '0ms', z: 5 },
  { tx: '-258px', rot: '-243deg', delay: '60ms', z: 4 },
  { tx: '-172px', rot: '-162deg', delay: '120ms', z: 3 },
  { tx: '-86px', rot: '-81deg', delay: '180ms', z: 2 },
  { tx: '0px', rot: '0deg', delay: '240ms', z: 1 },
];

export function RollingCoinStack() {
  const uid = useId().replace(/:/g, '');

  return (
    <div className="hub-coin-stage" aria-hidden="true">
      <div className="hub-coin-tether">
        <svg viewBox="0 0 336 24" preserveAspectRatio="none" width="100%" height="100%">
          <path
            d="M336 12 L326 4 L314 20 L302 4 L290 20 L278 4 L266 20 L254 4 L242 20 L230 4 L218 20 L206 4 L194 20 L182 4 L170 20 L158 4 L146 20 L134 4 L122 20 L110 4 L98 20 L86 4 L74 20 L62 4 L50 20 L38 4 L26 20 L14 4 L0 12"
            fill="none"
            stroke="#C9A15A"
            strokeWidth="1.6"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      </div>
      {COINS.map((coin, idx) => {
        const gradId = `kd-hub-g-${uid}-${idx}`;
        const pathId = `kd-hub-c-${uid}-${idx}`;
        return (
          <div
            key={idx}
            className="hub-coin"
            style={
              {
                '--tx': coin.tx,
                '--rot': coin.rot,
                '--delay': coin.delay,
                zIndex: coin.z,
              } as React.CSSProperties
            }
          >
            <div className="hub-coin-shadow" />
            <div className="hub-coin-face">
              <svg viewBox="0 0 200 200" width="100%" height="100%">
                <defs>
                  <radialGradient id={gradId} cx=".32" cy=".26" r="1">
                    <stop offset="0" stopColor="#FBEBBE" />
                    <stop offset=".3" stopColor="#E2BB6C" />
                    <stop offset=".64" stopColor="#B0853A" />
                    <stop offset="1" stopColor="#6E4E1B" />
                  </radialGradient>
                  <path id={pathId} d="M100 100 m-78 0 a78 78 0 1 1 156 0 a78 78 0 1 1 -156 0" />
                </defs>
                <circle cx="100" cy="100" r="96" fill={`url(#${gradId})`} stroke="#7A5A22" strokeWidth="2.5" />
                <circle cx="100" cy="100" r="88" fill="none" stroke="#F1DCA6" strokeWidth="1.2" opacity=".7" />
                <circle cx="100" cy="100" r="83" fill="#BE9446" stroke="#7A5A22" strokeWidth="1.5" />
                <circle cx="100" cy="100" r="63" fill="none" stroke="#7A5A22" strokeWidth="1.2" />
                <text
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                  fontSize="6.6"
                  letterSpacing="1.6"
                  fill="#6E4E1B"
                >
                  <textPath href={`#${pathId}`} startOffset="1%">
                    KAIDO 智采 · 诚信投标 · 阳光采购 · KAIDO 智采 · 诚信投标 ·
                  </textPath>
                </text>
                <text
                  x="100"
                  y="129"
                  textAnchor="middle"
                  fontFamily="Noto Serif SC, Songti SC, serif"
                  fontWeight="900"
                  fontSize="88"
                  fill="#FFF4CD"
                  opacity=".72"
                  transform="translate(-1.5,-1.5)"
                >
                  标
                </text>
                <text
                  x="100"
                  y="129"
                  textAnchor="middle"
                  fontFamily="Noto Serif SC, Songti SC, serif"
                  fontWeight="900"
                  fontSize="88"
                  fill="#8C631E"
                >
                  标
                </text>
              </svg>
            </div>
          </div>
        );
      })}
    </div>
  );
}
