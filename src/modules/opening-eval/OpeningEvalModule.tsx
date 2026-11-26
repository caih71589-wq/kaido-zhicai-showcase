import React, { useEffect, useMemo, useRef, useState } from 'react';
import stampBiaoUrl from '../../assets/objects/stamp-biao.svg';
import { Dot, Drawer, Seal } from '../../components/ui';
import { useDemo } from '../../context/DemoContext';
import { INITIAL_OPENING_ROOM_DATA } from '../../mock/openingRoomData';
import type { BidderVaultItem } from '../../mock/types';

type StageTab = 'hall' | 'eval';

function formatCountdown(sec: number): string {
  const s = Math.max(0, sec);
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh} : ${mm} : ${ss}`;
}

export default function OpeningEvalModule() {
  const {
    projects,
    activeProjectId,
    openingBidders,
    openingCriteria,
    lockOpened,
    openingCountdown,
    setOpeningCountdown,
    setLockOpened,
    markBidderDecrypted,
    updateExpertScore,
    showToast,
  } = useDemo();

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const controlPrice = INITIAL_OPENING_ROOM_DATA.controlPrice;

  const [stage, setStage] = useState<StageTab>('hall');
  const [decrypting, setDecrypting] = useState(false);
  const [signInOpen, setSignInOpen] = useState(true);
  const [recordDrawerOpen, setRecordDrawerOpen] = useState(false);
  const [reportDrawerOpen, setReportDrawerOpen] = useState(false);
  const [evidenceBidder, setEvidenceBidder] = useState<BidderVaultItem | null>(null);

  const decryptTimersRef = useRef<number[]>([]);

  // Live 1s countdown in Opening Hall
  useEffect(() => {
    if (stage !== 'hall' || openingCountdown <= 0 || lockOpened) return;
    const id = window.setInterval(() => {
      setOpeningCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, openingCountdown, lockOpened, setOpeningCountdown]);

  useEffect(() => {
    return () => {
      decryptTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const allDecrypted = openingBidders.every((b) => b.decrypted);
  const anyDecrypted = openingBidders.some((b) => b.decrypted);

  const triggerBatchDecrypt = () => {
    if (decrypting || allDecrypted) return;
    setDecrypting(true);
    setOpeningCountdown(0);
    setLockOpened(true);
    showToast('已触发主控 CA 密钥：金锁开启，开始顺序解密唱标');

    decryptTimersRef.current.forEach((t) => window.clearTimeout(t));
    decryptTimersRef.current = [];

    openingBidders.forEach((b, idx) => {
      const t = window.setTimeout(() => {
        markBidderDecrypted(b.id);
        if (idx === openingBidders.length - 1) {
          setDecrypting(false);
          showToast('全部 5 家投标文件已解密唱标完成，已生成报价对比线');
        }
      }, 400 * (idx + 1));
      decryptTimersRef.current.push(t);
    });
  };

  const validBidders = useMemo(
    () => openingBidders.filter((b) => b.preliminaryPass),
    [openingBidders]
  );

  const lowestValidPrice = useMemo(() => {
    const prices = validBidders.map((b) => b.quotePrice);
    return prices.length ? Math.min(...prices) : controlPrice;
  }, [validBidders, controlPrice]);

  // Compute live total scores & ranking from expert sliders
  const rankedCandidates = useMemo(() => {
    return validBidders
      .map((b) => {
        const total = openingCriteria.reduce(
          (sum, c) => sum + (c.expertScores[b.id] ?? 0),
          0
        );
        const techTotal = openingCriteria
          .filter((c) => c.category === '技术')
          .reduce((sum, c) => sum + (c.expertScores[b.id] ?? 0), 0);
        const commTotal = openingCriteria
          .filter((c) => c.category === '商务')
          .reduce((sum, c) => sum + (c.expertScores[b.id] ?? 0), 0);
        const priceTotal = openingCriteria
          .filter((c) => c.category === '价格')
          .reduce((sum, c) => sum + (c.expertScores[b.id] ?? 0), 0);
        return {
          ...b,
          total: Number(total.toFixed(2)),
          techTotal: Number(techTotal.toFixed(1)),
          commTotal: Number(commTotal.toFixed(1)),
          priceTotal: Number(priceTotal.toFixed(1)),
        };
      })
      .sort((a, b) => b.total - a.total);
  }, [validBidders, openingCriteria]);

  // Subtle scale beam tilt based on margin between #1 and #2
  const scaleTiltDeg = useMemo(() => {
    if (rankedCandidates.length < 2) return 0;
    const gap = rankedCandidates[0].total - rankedCandidates[1].total;
    return Math.max(-7, Math.min(7, Number(((gap - 2.7) * 1.4).toFixed(2))));
  }, [rankedCandidates]);

  // Quote track positioning helper (range 1300..1500)
  const priceToPct = (price: number) => {
    const min = 1320;
    const max = 1500;
    return Math.max(4, Math.min(96, ((price - min) / (max - min)) * 100));
  };
  const limitPct = priceToPct(controlPrice);

  return (
    <section className="reveal" style={{ marginTop: 'var(--s3)' }}>
      {/* 两阶段切换栏 */}
      <div
        style={{
          '--i': 1,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: 'var(--s3)',
        } as React.CSSProperties}
      >
        <div className="tabs" role="tablist" style={{ borderBottom: 0 }}>
          <button role="tab" aria-selected={stage === 'hall'} onClick={() => setStage('hall')}>
            阶段一 · 不见面远程开标大厅
          </button>
          <button role="tab" aria-selected={stage === 'eval'} onClick={() => setStage('eval')}>
            阶段二 · AI 辅助评标工作台
          </button>
        </div>
        <span className="eyebrow">
          05 — Opening Hall & AI Evaluation · {activeProject.code}
        </span>
      </div>

      {/* ================== 阶段一：深海军蓝开标大厅 ================== */}
      {stage === 'hall' && (
        <div className="hall" style={{ '--i': 2 } as React.CSSProperties}>
          {/* 巨型机械金锁：位于右下角半透明方阵后方，左腿为铰链向内旋开180°避免裁切，插入锁口瞬间触发整锁受迫震动 */}
          <div className={`hall-lock-stage ${lockOpened ? 'is-unlocked' : ''}`} aria-hidden="true">
            <div className="hall-lock-rig">
              {/* 后层：黄铜插销（左腿 x=182 为长轴铰链，右腿 x=318 为短插销脚，上提后向左内侧 3D 旋转 180°） */}
              <div className="hall-lock-shackle-wrap">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 380" className="hall-lock-svg">
                  <defs>
                    <linearGradient id="hallShackleGrad" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0" stopColor="#F8E7B8" />
                      <stop offset=".45" stopColor="#D3AB60" />
                      <stop offset="1" stopColor="#8A6428" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M318 190 V120 a68 68 0 0 0 -136 0 v102"
                    fill="none"
                    stroke="url(#hallShackleGrad)"
                    strokeWidth="24"
                    strokeLinecap="round"
                  />
                  <path
                    d="M318 188 V120 a68 68 0 0 0 -136 0 v98"
                    fill="none"
                    stroke="#FFF4CD"
                    strokeOpacity=".35"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              {/* 前层：锁体（位于画布右侧 x=140..360，给左侧留出 180° 旋开空间） */}
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 380" className="hall-lock-svg hall-lock-body">
                <defs>
                  <linearGradient id="hallLockBodyGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#F3DEA8" />
                    <stop offset=".48" stopColor="#C9A15A" />
                    <stop offset="1" stopColor="#7E5B21" />
                  </linearGradient>
                </defs>
                <rect x="140" y="176" width="220" height="178" rx="10" fill="url(#hallLockBodyGrad)" />
                <rect x="140" y="176" width="220" height="178" rx="10" fill="none" stroke="#6E4E1B" strokeWidth="3" />
                <rect x="152" y="188" width="196" height="154" rx="5" fill="none" stroke="#FFF4CD" strokeOpacity=".28" strokeWidth="1.5" />
                {/* 锁口槽位 */}
                <ellipse cx="182" cy="176" rx="15" ry="4" fill="#4E3611" opacity=".65" />
                <ellipse cx="318" cy="176" rx="15" ry="4" fill="#4E3611" opacity=".65" />
                {/* 钥匙孔 */}
                <circle cx="250" cy="252" r="21" fill="#4E3611" />
                <path d="M242 260 h16 l4 44 h-24 z" fill="#4E3611" />
              </svg>
            </div>
          </div>

          {/* 区域 1：顶部开标实时状态条 */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr',
              gap: 'var(--s4)',
              alignItems: 'center',
              borderBottom: '1px solid var(--line-strong)',
              paddingBottom: 'var(--s4)',
            }}
          >
            <div>
              <div className="eyebrow" style={{ color: 'var(--gold)' }}>
                REMOTE BID OPENING HALL · 不见面开标大厅
              </div>
              <h1 style={{ font: '900 var(--t-xl)/1.25 var(--f-display)', marginTop: '8px' }}>
                {activeProject.title}
              </h1>
              <div className="mono" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)', marginTop: '8px' }}>
                {INITIAL_OPENING_ROOM_DATA.lotCode} · 存证链高度 {INITIAL_OPENING_ROOM_DATA.blockHeight} · 时间戳已公证
              </div>
            </div>

            {/* 中央 C 位：黄铜金渐变倒计时 */}
            <div style={{ textAlign: 'center' }}>
              <div className="eyebrow" style={{ color: 'var(--gold)' }}>
                {allDecrypted ? 'DECRYPTION COMPLETE' : openingCountdown === 0 ? 'READY TO DECRYPT' : 'COUNTDOWN TO OPENING'}
              </div>
              <div
                className="num"
                style={{
                  fontSize: 'clamp(40px, 5vw, 68px)',
                  lineHeight: 1.05,
                  background: 'var(--gold-grad)',
                  WebkitBackgroundClip: 'text',
                  color: 'transparent',
                  margin: '6px 0 10px',
                }}
              >
                {formatCountdown(openingCountdown)}
              </div>
              {openingCountdown > 0 && !allDecrypted && (
                <button
                  className="btn"
                  style={{ padding: '7px 14px', fontSize: 'var(--t-xs)' }}
                  onClick={() => {
                    setOpeningCountdown(0);
                    showToast('已快进至开标时间，请点击「一键批量解密」');
                  }}
                >
                  快进至开标时间
                </button>
              )}
            </div>

            {/* 右侧主持人控制台 */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap', position: 'relative', zIndex: 2 }}>
              <button
                className="btn"
                style={{ padding: '10px 12px', fontSize: 'var(--t-xs)', whiteSpace: 'nowrap' }}
                onClick={() => {
                  setSignInOpen(true);
                  showToast('签到通道已核验：5 / 5 家投标单位全部完成 CA 签到');
                }}
              >
                {signInOpen ? '已签到 5/5' : '开启签到'}
              </button>
              <button
                className="btn primary"
                style={{ padding: '10px 14px', fontSize: 'var(--t-xs)', whiteSpace: 'nowrap' }}
                onClick={triggerBatchDecrypt}
                disabled={decrypting || allDecrypted}
              >
                {allDecrypted ? '已完成全部解密' : decrypting ? '顺序解密中…' : '一键批量解密'}
              </button>
              <button
                className="btn"
                style={{ padding: '10px 12px', fontSize: 'var(--t-xs)', whiteSpace: 'nowrap' }}
                onClick={() => setRecordDrawerOpen(true)}
              >
                导出记录表
              </button>
            </div>
          </div>

          {/* 区域 2：5 家投标单位签到与解密矩阵 (.vault) */}
          <div style={{ marginTop: 'var(--s4)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <span className="eyebrow" style={{ color: 'var(--gold)' }}>
                SM4 ENCRYPTED VAULT · 投标文件国密解密矩阵
              </span>
              <span className="num" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)' }}>
                已解密 {openingBidders.filter((b) => b.decrypted).length} / {openingBidders.length} 家
              </span>
            </div>

            <div className="vault">
              {openingBidders.map((b) => {
                const overLimit = b.quotePrice > controlPrice;
                return (
                  <div key={b.id} className={b.decrypted ? 'open' : undefined}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                      <strong style={{ font: '700 var(--t-base)/1.3 var(--f-display)' }}>{b.bidderName}</strong>
                    </div>
                    <div className="num" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)', marginTop: '6px' }}>
                      已签到 {b.signInTime}
                    </div>

                    {b.decrypted ? (
                      <div style={{ marginTop: '16px' }}>
                        <div className="eyebrow" style={{ color: overLimit ? 'var(--seal)' : 'var(--gold)' }}>
                          {overLimit ? '超最高限价预警' : '唱标总报价'}
                        </div>
                        <div
                          className="num"
                          style={{
                            fontSize: '26px',
                            marginTop: '4px',
                            color: overLimit ? 'var(--seal)' : 'var(--gold-hi)',
                          }}
                        >
                          ¥ {b.quotePrice.toFixed(2)}
                          <span style={{ fontSize: '12px', marginLeft: '4px' }}>万</span>
                        </div>
                      </div>
                    ) : (
                      <div style={{ marginTop: '18px' }}>
                        <Dot status="warn">待解密</Dot>
                        <div className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '6px' }}>
                          SM4 已加密 · {b.cipherHash}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 区域 3：唱标一览表 + 报价对比线 */}
          {anyDecrypted && (
            <div style={{ marginTop: 'var(--s5)', display: 'grid', gap: 'var(--s4)' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                  <span className="eyebrow" style={{ color: 'var(--gold)' }}>
                    PRICE COMPARISON TRACK · 唱标报价对比线（红线控制价 ¥ {controlPrice.toFixed(2)} 万）
                  </span>
                  <button
                    className="btn primary"
                    style={{ padding: '8px 16px', fontSize: 'var(--t-xs)' }}
                    onClick={() => setStage('eval')}
                  >
                    进入阶段二：AI 辅助评标 →
                  </button>
                </div>

                <div style={{ borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', padding: '12px 0' }}>
                  {openingBidders
                    .filter((b) => b.decrypted)
                    .map((b) => {
                      const pct = priceToPct(b.quotePrice);
                      const overLimit = b.quotePrice > controlPrice;
                      return (
                        <div key={b.id} className="quote-track">
                          <span style={{ fontSize: 'var(--t-sm)' }}>{b.bidderName}</span>
                          <div className="quote-line">
                            <span
                              className="limit"
                              style={{ left: `${limitPct}%` }}
                              title={`控制价红线：¥ ${controlPrice.toFixed(2)} 万`}
                            />
                            <i
                              style={{
                                left: `${pct}%`,
                                background: overLimit ? 'var(--seal)' : 'var(--gold)',
                              }}
                              title={`${b.bidderName}：¥ ${b.quotePrice.toFixed(2)} 万`}
                            />
                          </div>
                          <span
                            className="num"
                            style={{
                              textAlign: 'right',
                              fontSize: 'var(--t-sm)',
                              color: overLimit ? 'var(--seal)' : 'var(--gold-hi)',
                            }}
                          >
                            ¥ {b.quotePrice.toFixed(2)} 万
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>

              <div>
                <div className="eyebrow" style={{ color: 'var(--gold)', marginBottom: '12px' }}>
                  OPENING RECORD LEDGER · 开标唱标一览表
                </div>
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>投标单位</th>
                      <th>签到时间</th>
                      <th>密文指纹</th>
                      <th className="r">投标报价（万元）</th>
                      <th className="r">限价核验</th>
                    </tr>
                  </thead>
                  <tbody>
                    {openingBidders
                      .filter((b) => b.decrypted)
                      .map((b) => {
                        const isBest = b.preliminaryPass && b.quotePrice === lowestValidPrice;
                        const overLimit = b.quotePrice > controlPrice;
                        return (
                          <tr key={b.id} className={isBest ? 'best' : overLimit ? 'risk' : undefined}>
                            <td style={{ fontWeight: 500 }}>{b.bidderName}</td>
                            <td className="num">{b.signInTime}</td>
                            <td className="mono" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)' }}>
                              {b.cipherHash}
                            </td>
                            <td className="r num" style={{ fontSize: 'var(--t-base)' }}>
                              {b.quotePrice.toFixed(2)}
                            </td>
                            <td className="r">
                              {isBest && <Seal>推荐基准价</Seal>}
                              {!isBest && !overLimit && <Dot status="ok">有效报价</Dot>}
                              {overLimit && <Seal>超控制价</Seal>}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================== 阶段二：AI 辅助评标工作台（回归宣纸底 + 天平巨物） ================== */}
      {stage === 'eval' && (
        <div style={{ display: 'grid', gap: 'var(--s5)' }}>
          {/* 顶部页头 + 天平巨物（#beam 随得分实时偏转） */}
          <div className="head" style={{ paddingRight: '230px' }}>
            <div>
              <div className="eyebrow">05.2 — AI-Assisted Evaluation · 评标专家打分工作台</div>
              <h1>
                多供应商横向<em>评分矩阵</em>
              </h1>
              <p>
                基于招标文件 100 分综合评分法生成 AI 预评基线；拖动专家打分滑块，右侧候选人排名与天平指针将实时联动重排。
              </p>
            </div>
            <div className="head-actions">
              <button className="btn primary" onClick={() => setReportDrawerOpen(true)}>
                生成评标报告与推荐名单
              </button>
            </div>

            {/* 内联天平 SVG：使用 userSpaceOnUse 渐变确保横杆与立柱清晰显色，横梁 2.5× 速左右摇摆 + 托盘重力水平配平 */}
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 400 320"
              aria-hidden="true"
              className="obj scale-svg"
              style={
                {
                  width: '220px',
                  right: '6px',
                  top: '-24px',
                  filter: 'drop-shadow(10px 14px 16px rgba(21,18,15,.16))',
                  '--scale-bias': `${scaleTiltDeg}deg`,
                } as React.CSSProperties
              }
            >
              <defs>
                <linearGradient id="evalScaleGrad" gradientUnits="userSpaceOnUse" x1="20" y1="30" x2="380" y2="300">
                  <stop offset="0" stopColor="#F5E3B3" />
                  <stop offset=".48" stopColor="#C9A15A" />
                  <stop offset="1" stopColor="#7A561E" />
                </linearGradient>
              </defs>
              {/* 立柱与底座 */}
              <g fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.2">
                <rect x="195" y="52" width="10" height="222" rx="3" />
                <path d="M132 284 h136 l-10 -14 h-116 z" />
                <circle cx="200" cy="42" r="12" />
              </g>

              {/* 摇摆横杆 + 重力配平左右托盘 */}
              <g id="beam" className="beam">
                {/* 清晰实体黄铜横杆与支点环 */}
                <path
                  d="M52 90 L200 83 L348 90 L200 97 Z"
                  fill="url(#evalScaleGrad)"
                  stroke="#6E4E1B"
                  strokeWidth="1.5"
                />
                <circle cx="200" cy="90" r="10" fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.5" />
                <circle cx="200" cy="90" r="3.5" fill="#5C4217" />
                <circle cx="60" cy="90" r="5" fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.2" />
                <circle cx="340" cy="90" r="5" fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.2" />

                {/* 左托盘（围绕左挂点 60,90 反向配平） */}
                <g className="scale-pan scale-pan-left">
                  <path d="M60 90 l-40 100 M60 90 l40 100" fill="none" stroke="url(#evalScaleGrad)" strokeWidth="4" strokeLinecap="round" />
                  <path d="M12 190 a48 28 0 0 0 96 0 z" fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.2" />
                </g>

                {/* 右托盘（围绕右挂点 340,90 反向配平） */}
                <g className="scale-pan scale-pan-right">
                  <path d="M340 90 l-40 100 M340 90 l40 100" fill="none" stroke="url(#evalScaleGrad)" strokeWidth="4" strokeLinecap="round" />
                  <path d="M292 190 a48 28 0 0 0 96 0 z" fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.2" />
                </g>
              </g>
            </svg>
          </div>

          {/* 区域 1：AI 初审结论汇总栏 */}
          <div className="panel" style={{ padding: 'var(--s3) var(--s4)' }}>
            <div className="eyebrow" style={{ marginBottom: '12px' }}>
              Preliminary Qualification Review · AI 初步评审（资格 + 符合性）结论
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
              {openingBidders.map((b) => (
                <div
                  key={b.id}
                  onClick={() => {
                    if (!b.preliminaryPass) setEvidenceBidder(b);
                  }}
                  style={{
                    padding: '12px',
                    border: `1px solid ${b.preliminaryPass ? 'var(--line)' : 'var(--seal)'}`,
                    background: b.preliminaryPass ? 'var(--paper)' : 'var(--seal-bg)',
                    cursor: b.preliminaryPass ? 'default' : 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: 'var(--t-sm)' }}>{b.bidderName}</strong>
                    {b.preliminaryPass ? (
                      <Dot status="ok">建议通过</Dot>
                    ) : (
                      <Seal>不合格</Seal>
                    )}
                  </div>
                  <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)', marginTop: '6px' }}>
                    {b.preliminaryPass
                      ? `报价 ¥${b.quotePrice.toFixed(2)} 万 · 资质与实质性条款齐备`
                      : `${b.preliminaryReason}（点击查看证据 ↗）`}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 区域 2：横向评分矩阵 + 右侧实时排名 */}
          <div className="eval-layout">
            <div style={{ overflowX: 'auto' }}>
              <div className="eyebrow" style={{ marginBottom: '10px' }}>
                Scoring Matrix · 悬停查看 AI 评分依据 · 拖动滑块实时校准专家分
              </div>
              <table className="tbl">
                <thead>
                  <tr>
                    <th style={{ minWidth: '175px' }}>评分细则（满分）</th>
                    {validBidders.map((b) => (
                      <th key={b.id} style={{ minWidth: '144px', whiteSpace: 'nowrap' }}>
                        {b.bidderName.replace('有限公司', '').replace('集团', '')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {openingCriteria.map((c) => {
                    const rowMax = Math.max(...validBidders.map((b) => c.expertScores[b.id] ?? 0));
                    return (
                      <tr key={c.id}>
                        <td>
                          <div style={{ fontWeight: 500 }}>{c.name}</div>
                          <div className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '2px' }}>
                            {c.category} · 满分 {c.maxScore} 分
                          </div>
                        </td>
                        {validBidders.map((b) => {
                          const val = c.expertScores[b.id] ?? 0;
                          const aiInfo = c.aiScores[b.id];
                          const ratio = val / c.maxScore;
                          const isTop = val === rowMax;
                          const levelCls = ratio >= 0.88 ? 'hi' : 'mid';
                          return (
                            <td key={b.id} style={{ padding: '10px 8px' }}>
                              <div className="score-cell-wrap">
                                <div className={`score-cell ${levelCls} ${isTop ? 'top' : ''}`}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '6px', whiteSpace: 'nowrap' }}>
                                    <span style={{ fontSize: 'var(--t-base)' }}>{val.toFixed(1)}</span>
                                    <span style={{ fontSize: '11px', color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>/ {c.maxScore}</span>
                                  </div>
                                  {c.category !== '价格' ? (
                                    <input
                                      type="range"
                                      className="score-slider"
                                      min={Math.max(0, Number((c.maxScore * 0.5).toFixed(1)))}
                                      max={c.maxScore}
                                      step={0.1}
                                      value={val}
                                      aria-label={`${b.bidderName} ${c.name} 专家打分`}
                                      onChange={(e) =>
                                        updateExpertScore(c.id, b.id, Number(e.target.value))
                                      }
                                    />
                                  ) : (
                                    <div style={{ fontSize: '10px', color: 'var(--ink-3)', marginTop: '6px' }}>
                                      系统公式自动核算
                                    </div>
                                  )}
                                </div>

                                {aiInfo && (
                                  <div className="popover score-cell-popover">
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                      <Seal variant="ai" />
                                      <span className="num">预评 {aiInfo.score.toFixed(1)} 分</span>
                                    </div>
                                    <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)' }}>
                                      {aiInfo.reason}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 右侧：实时综合得分与候选人排名 */}
            <aside className="panel" style={{ position: 'sticky', top: '20px' }}>
              <div className="eyebrow" style={{ marginBottom: '12px' }}>
                Live Ranking · 综合得分实时排序
              </div>
              <div style={{ display: 'grid', gap: '14px' }}>
                {rankedCandidates.map((cand, idx) => (
                  <div
                    key={cand.id}
                    style={{
                      paddingBottom: '12px',
                      borderBottom: '1px solid var(--line)',
                      boxShadow: idx === 0 ? 'inset 3px 0 var(--seal)' : undefined,
                      paddingLeft: idx === 0 ? '10px' : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <div>
                        <span className="num" style={{ color: idx === 0 ? 'var(--seal)' : 'var(--ink-3)', marginRight: '6px' }}>
                          0{idx + 1}
                        </span>
                        <strong style={{ font: '700 var(--t-sm)/1.3 var(--f-display)' }}>
                          {cand.bidderName}
                        </strong>
                      </div>
                      <span className="num" style={{ fontSize: '20px', color: idx === 0 ? 'var(--seal)' : 'var(--ink)' }}>
                        {cand.total.toFixed(2)}
                      </span>
                    </div>
                    <div className="bar" style={{ marginTop: '8px' }}>
                      <i
                        style={{
                          width: `${cand.total}%`,
                          background: idx === 0 ? 'var(--seal)' : 'var(--ink)',
                        }}
                      />
                    </div>
                    <div className="num" style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '6px' }}>
                      技术 {cand.techTotal} · 商务 {cand.commTotal} · 价格 {cand.priceTotal}
                    </div>
                  </div>
                ))}
              </div>

              <button
                className="btn primary"
                style={{ width: '100%', marginTop: 'var(--s4)' }}
                onClick={() => setReportDrawerOpen(true)}
              >
                生成评标报告与推荐名单
              </button>
            </aside>
          </div>
        </div>
      )}

      {/* 开标记录签字表抽屉 */}
      <Drawer
        open={recordDrawerOpen}
        eyebrow="Opening Record Sheet · 电子签章汇总表"
        title="开标唱标记录签字表"
        onClose={() => setRecordDrawerOpen(false)}
      >
        <div className="sheet" style={{ padding: 'var(--s4)', marginTop: 'var(--s3)' }}>
          <div style={{ textAlign: 'center', borderBottom: '1px solid var(--line-strong)', paddingBottom: '12px', marginBottom: '14px' }}>
            <div className="eyebrow">KAIDO ZHICAI ELECTRONIC BID OPENING RECORD</div>
            <h3 style={{ font: '900 var(--t-lg)/1.4 var(--f-display)', marginTop: '6px' }}>
              {activeProject.title}
            </h3>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '4px' }}>
              存证链高度 {INITIAL_OPENING_ROOM_DATA.blockHeight} · 控制价 ¥ {controlPrice.toFixed(2)} 万
            </div>
          </div>

          <table className="tbl">
            <thead>
              <tr>
                <th>投标单位</th>
                <th className="r">唱标报价（万）</th>
                <th className="r">签章核验</th>
              </tr>
            </thead>
            <tbody>
              {openingBidders.map((b) => (
                <tr key={b.id}>
                  <td>{b.bidderName}</td>
                  <td className="r num">{b.decrypted ? b.quotePrice.toFixed(2) : '未解密'}</td>
                  <td className="r">
                    <Dot status={b.decrypted ? 'ok' : 'warn'}>{b.decrypted ? 'CA 验签通过' : '待解密'}</Dot>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 'var(--t-xs)', color: 'var(--ink-2)' }}>
            <span>招标代理主持人：周工</span>
            <span>监督见证：公共资源交易中心</span>
          </div>
        </div>
      </Drawer>

      {/* 初审不合格证据抽屉 */}
      <Drawer
        open={Boolean(evidenceBidder)}
        eyebrow="Preliminary Rejection Evidence · AI 废标证据"
        title={evidenceBidder?.bidderName ?? ''}
        onClose={() => setEvidenceBidder(null)}
      >
        {evidenceBidder && (
          <div style={{ display: 'grid', gap: 'var(--s3)', marginTop: 'var(--s3)' }}>
            <Seal>初步评审不合格</Seal>
            <div className="panel">
              <div className="eyebrow" style={{ marginBottom: '8px' }}>
                违规摘要
              </div>
              <p style={{ fontSize: 'var(--t-sm)' }}>{evidenceBidder.preliminaryReason}</p>
            </div>
            <div className="sheet" style={{ padding: 'var(--s4)' }}>
              <p className="hl active" style={{ padding: '8px 10px', fontSize: 'var(--t-sm)' }}>
                {evidenceBidder.evidenceExcerpt}
              </p>
            </div>
          </div>
        )}
      </Drawer>

      {/* 中标候选人推荐报告预览抽屉（宣纸文书 + 标字朱印单次盖章） */}
      <Drawer
        open={reportDrawerOpen}
        eyebrow="Evaluation Report · 评标委员会正式推荐书"
        title="中标候选人推荐报告"
        onClose={() => setReportDrawerOpen(false)}
      >
        <div className="sheet" style={{ padding: 'var(--s4)', marginTop: 'var(--s3)', position: 'relative' }}>
          <div style={{ textAlign: 'center', borderBottom: '1px solid var(--line-strong)', paddingBottom: '14px', marginBottom: '16px' }}>
            <div className="eyebrow">EVALUATION COMMITTEE RECOMMENDATION</div>
            <h3 style={{ font: '900 var(--t-lg)/1.4 var(--f-display)', marginTop: '6px' }}>
              {activeProject.title}
            </h3>
            <div className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '4px' }}>
              综合评分法 · 有效投标人 {validBidders.length} 家 · 日期 2026.11.26
            </div>
          </div>

          <div style={{ display: 'grid', gap: '12px' }}>
            {rankedCandidates.slice(0, 3).map((cand, idx) => (
              <div
                key={cand.id}
                style={{
                  padding: '12px',
                  border: `1px solid ${idx === 0 ? 'var(--seal)' : 'var(--line)'}`,
                  background: idx === 0 ? 'var(--seal-bg)' : 'var(--paper)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '10px',
                }}
              >
                <div>
                  <div className="num" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)' }}>
                    0{idx + 1} · 第{['一', '二', '三'][idx]}中标候选人
                  </div>
                  <div style={{ font: '700 var(--t-base)/1.4 var(--f-display)', marginTop: '2px' }}>
                    {cand.bidderName}
                  </div>
                  <div className="num" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)', marginTop: '2px' }}>
                    投标报价 ¥ {cand.quotePrice.toFixed(2)} 万
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="num" style={{ fontSize: '26px', color: idx === 0 ? 'var(--seal)' : 'var(--ink)' }}>
                    {cand.total.toFixed(2)}
                  </div>
                  {idx === 0 && <Seal>第一候选人</Seal>}
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: '28px',
              paddingTop: '16px',
              borderTop: '1px solid var(--line)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              minHeight: '96px',
            }}
          >
            <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)', lineHeight: 1.8 }}>
              <div>评标委员会主任签章：陈教授</div>
              <div>AI 辅评校验码：KD-EVAL-20261126-OK</div>
            </div>
            <img
              key={`report-stamp-${reportDrawerOpen}`}
              src={stampBiaoUrl}
              alt="标字朱印"
              className="obj flat"
              style={{ position: 'static', width: '96px', height: '96px' }}
            />
          </div>
        </div>
      </Drawer>
    </section>
  );
}
