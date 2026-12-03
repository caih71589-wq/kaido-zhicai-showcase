import React, { useEffect, useMemo, useRef, useState } from 'react';
import complianceGlanceUrl from '../../assets/objects/compliance-glance.png';
import officialSealUrl from '../../assets/objects/official-seal.svg';
import { Dot, Seal } from '../../components/ui';
import { useDemo } from '../../context/DemoContext';
import {
  COLLUSION_EDGES,
  COLLUSION_NODES,
  DIFF_COMPARISON,
  METADATA_EVIDENCE,
} from '../../mock/complianceData';

type ComplianceMode = 'precheck' | 'collusion';
type RuleFilter = 'risk' | 'all';

export default function ComplianceModule() {
  const { complianceRules, complianceScore, fixComplianceRule, navigate, projects, activeProjectId, showToast } =
    useDemo();

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const [mode, setMode] = useState<ComplianceMode>('precheck');
  const [ruleFilter, setRuleFilter] = useState<RuleFilter>('all');
  const [focusedRuleId, setFocusedRuleId] = useState<string | null>(null);

  // Rolling score gauge + 1.5s sequential 21-cell scan
  const [displayScore, setDisplayScore] = useState(0);
  const [scanStep, setScanStep] = useState(21);
  const [scanning, setScanning] = useState(false);

  // Sync scroll refs for Mode 2 Diff
  const diffLeftRef = useRef<HTMLDivElement | null>(null);
  const diffRightRef = useRef<HTMLDivElement | null>(null);
  const syncingScrollRef = useRef(false);

  // Animate gauge number rolling smoothly to complianceScore
  useEffect(() => {
    let frame = 0;
    const startVal = displayScore;
    const diff = complianceScore - startVal;
    if (diff === 0) return;
    const totalFrames = 22;
    const timer = window.setInterval(() => {
      frame += 1;
      const eased = 1 - Math.pow(1 - frame / totalFrames, 3);
      setDisplayScore(Math.round(startVal + diff * eased));
      if (frame >= totalFrames) {
        setDisplayScore(complianceScore);
        window.clearInterval(timer);
      }
    }, 24);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complianceScore]);

  const runFullScan = () => {
    if (scanning) return;
    setScanning(true);
    setScanStep(0);
    setDisplayScore(0);

    let current = 0;
    const interval = window.setInterval(() => {
      current += 1;
      setScanStep(current);
      setDisplayScore(Math.round((current / 21) * complianceScore));
      if (current >= 21) {
        window.clearInterval(interval);
        setScanning(false);
        setDisplayScore(complianceScore);
        showToast(`21 项规则扫描完成：当前合规健康度 ${complianceScore} 分`);
      }
    }, 70);
  };

  const riskCount = useMemo(
    () => complianceRules.filter((r) => r.status === 'risk').length,
    [complianceRules]
  );
  const warnCount = useMemo(
    () => complianceRules.filter((r) => r.status === 'warn').length,
    [complianceRules]
  );
  const allFatalCleared = riskCount === 0 && !scanning;

  const dimensionSummary = useMemo(() => {
    const dims: ('废标红线' | '资质签章' | '报价校验' | '工期质保')[] = [
      '废标红线',
      '资质签章',
      '报价校验',
      '工期质保',
    ];
    return dims.map((dim) => {
      const subset = complianceRules.filter((r) => r.dimension === dim);
      const rCnt = subset.filter((r) => r.status === 'risk').length;
      const wCnt = subset.filter((r) => r.status === 'warn').length;
      if (rCnt > 0) return { dim, status: 'danger' as const, label: `${rCnt} 项未通过` };
      if (wCnt > 0) return { dim, status: 'warn' as const, label: `${wCnt} 项待补充` };
      return { dim, status: 'ok' as const, label: '全部通过' };
    });
  }, [complianceRules]);

  const visibleRules = useMemo(() => {
    if (ruleFilter === 'all') return complianceRules;
    return complianceRules.filter((r) => r.status === 'risk' || r.status === 'warn' || r.status === 'fixed');
  }, [complianceRules, ruleFilter]);

  const handleSyncScroll = (source: 'left' | 'right') => {
    if (syncingScrollRef.current) return;
    syncingScrollRef.current = true;
    const from = source === 'left' ? diffLeftRef.current : diffRightRef.current;
    const to = source === 'left' ? diffRightRef.current : diffLeftRef.current;
    if (from && to) {
      to.scrollTop = from.scrollTop;
    }
    window.requestAnimationFrame(() => {
      syncingScrollRef.current = false;
    });
  };

  return (
    <section className="reveal" style={{ marginTop: 'var(--s3)' }}>
      {/* 页头 */}
      <div className="head compliance-head" style={{ '--i': 1 } as React.CSSProperties}>
        <div>
          <div className="eyebrow">04 — Compliance & Anti-Collusion · 合规体检与风控</div>
          <h1>
            合规体检与<em>防串标</em>风控中心
          </h1>
          <p>
            当前关联项目：{activeProject.title}（{activeProject.code}）。标前 21 项实质性排雷 + 标后元数据与双栏查重稽核。
          </p>
        </div>
        <div className="compliance-head-right">
          <div className="head-actions">
            <button className="btn" onClick={() => navigate('/opening-eval')}>
              进入开标大厅 →
            </button>
          </div>
          <div className="compliance-head-art">
            <img src={complianceGlanceUrl} alt="惊鸿一瞥 · 合规稽核插画" />
          </div>
        </div>
      </div>

      {/* 双模式切换 */}
      <div className="tabs" role="tablist" style={{ '--i': 2, marginTop: 'var(--s3)' } as React.CSSProperties}>
        <button role="tab" aria-selected={mode === 'precheck'} onClick={() => setMode('precheck')}>
          模式一 · 投标前 21 项合规体检
        </button>
        <button role="tab" aria-selected={mode === 'collusion'} onClick={() => setMode('collusion')}>
          模式二 · 智能清标与防串标风控
        </button>
      </div>

      {/* 模式一：标前 21 项合规体检 */}
      {mode === 'precheck' && (
        <div style={{ marginTop: 'var(--s4)', display: 'grid', gap: 'var(--s5)' }}>
          {/* 顶部总览：1/3 健康度大数字 + 2/3 3×7 落墨方阵 + 公章巨物 */}
          <div className="compliance-hero panel">
            <div style={{ borderRight: '1px solid var(--line)', paddingRight: 'var(--s4)' }}>
              <div className="eyebrow">Compliance Health · 综合合规健康度</div>
              <div
                className={`gauge num ${displayScore < 80 ? 'danger' : ''}`}
                style={{ marginTop: '12px' }}
              >
                {displayScore}
                <small>/100 健康度</small>
              </div>
              <p style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)', margin: '12px 0 18px' }}>
                {riskCount > 0
                  ? `检出 ${riskCount} 项废标红线与 ${warnCount} 项待补充材料，修正后方可落印封标。`
                  : warnCount > 0
                    ? `废标红线已全部清零！剩余 ${warnCount} 项待核验材料可同步完善。`
                    : '全部 21 项实质性与商务规则检验通过，已加盖合规专用章。'}
              </p>
              <button className="btn primary" onClick={runFullScan} disabled={scanning}>
                {scanning ? `逐项落墨扫描中 (${scanStep}/21)…` : '重新全量扫描'}
              </button>
            </div>

            <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', gap: 'var(--s4)', flexWrap: 'wrap', alignItems: 'center' }}>
              <div>
                <div className="eyebrow" style={{ marginBottom: '12px' }}>
                  21-Rule Ink Matrix · 3×7 落墨检查方阵（点击方格定位）
                </div>
                <div className="matrix-21" role="grid" aria-label="21 项合规方阵">
                  {complianceRules.map((rule, idx) => {
                    const lit = idx < scanStep;
                    const cls = !lit
                      ? ''
                      : rule.status === 'risk'
                        ? 'risk'
                        : rule.status === 'warn'
                          ? 'warn'
                          : 'ok';
                    return (
                      <i
                        key={rule.id}
                        className={cls}
                        title={`#${String(rule.index).padStart(2, '0')} ${rule.title}`}
                        style={{
                          cursor: 'pointer',
                          outline: focusedRuleId === rule.id ? '2px solid var(--seal)' : undefined,
                        }}
                        onClick={() => {
                          setFocusedRuleId(rule.id);
                          if (rule.status === 'ok') setRuleFilter('all');
                        }}
                      />
                    );
                  })}
                </div>

                {/* 4 维状态汇总 */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(170px, 1fr))', gap: '10px 20px', marginTop: 'var(--s4)' }}>
                  {dimensionSummary.map((d) => (
                    <Dot key={d.dim} status={d.status}>
                      <strong style={{ color: 'var(--ink)', fontWeight: 500 }}>{d.dim}</strong>
                      <span>· {d.label}</span>
                    </Dot>
                  ))}
                </div>
              </div>

              {/* 公章巨物：仅高危废标项全部修复通过时盖下并旋回 */}
              <div style={{ width: '200px', height: '200px', position: 'relative', display: 'grid', placeItems: 'center' }}>
                {allFatalCleared ? (
                  <img
                    key={`seal-${riskCount}-${warnCount}`}
                    src={officialSealUrl}
                    alt="合规专用章"
                    className="obj flat"
                    style={{ position: 'static', width: '196px', height: '196px' }}
                  />
                ) : (
                  <div
                    style={{
                      width: '176px',
                      height: '176px',
                      border: '1px dashed var(--line-strong)',
                      display: 'grid',
                      placeItems: 'center',
                      textAlign: 'center',
                      padding: '16px',
                      color: 'var(--ink-3)',
                      fontSize: 'var(--t-xs)',
                    }}
                  >
                    <div>
                      <div className="eyebrow">PENDING SEAL</div>
                      <div style={{ marginTop: '6px' }}>修复废标红线后自动加盖合规专用章</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 下方明细区：.tbl 账本规则清单 */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--s3)', flexWrap: 'wrap', gap: '12px' }}>
              <div className="eyebrow">Compliance Rules Ledger · 21 项规则明细</div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button className="chip" aria-pressed={ruleFilter === 'risk'} onClick={() => setRuleFilter('risk')}>
                  仅看风险与修复项
                </button>
                <button className="chip" aria-pressed={ruleFilter === 'all'} onClick={() => setRuleFilter('all')}>
                  全部 21 项
                </button>
              </div>
            </div>

            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: '64px' }}>序号</th>
                  <th style={{ width: '100px' }}>检查维度</th>
                  <th>规则条款与 AI 诊断</th>
                  <th style={{ width: '120px' }}>状态</th>
                  <th className="r" style={{ width: '240px' }}>处置操作</th>
                </tr>
              </thead>
              <tbody>
                {visibleRules.map((rule) => {
                  const rowCls =
                    rule.status === 'risk'
                      ? 'risk'
                      : rule.status === 'fixed'
                        ? 'fixed'
                        : undefined;
                  const isFocused = focusedRuleId === rule.id;
                  return (
                    <tr
                      key={rule.id}
                      className={rowCls}
                      style={isFocused ? { background: 'var(--paper-2)' } : undefined}
                    >
                      <td className="num" style={{ color: 'var(--ink-3)' }}>
                        {String(rule.index).padStart(2, '0')}
                      </td>
                      <td className="mono" style={{ fontSize: 'var(--t-xs)' }}>
                        {rule.dimension}
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{rule.title}</div>
                        {rule.diagnosis && (
                          <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)', marginTop: '4px' }}>
                            <span className="mono" style={{ color: 'var(--seal)', marginRight: '6px' }}>
                              AI 诊断
                            </span>
                            {rule.diagnosis}
                          </div>
                        )}
                      </td>
                      <td>
                        {rule.status === 'risk' && <Seal>废标红线</Seal>}
                        {rule.status === 'warn' && <Seal variant="warn">待补充</Seal>}
                        {rule.status === 'fixed' && <Seal variant="ok">已修复</Seal>}
                        {rule.status === 'ok' && <Dot status="ok">通过</Dot>}
                      </td>
                      <td className="r">
                        {rule.status === 'risk' && (
                          <button
                            className="btn primary"
                            style={{ padding: '8px 14px', fontSize: 'var(--t-xs)' }}
                            onClick={() => fixComplianceRule(rule.id)}
                          >
                            {rule.fixActionLabel}
                          </button>
                        )}
                        {rule.status === 'warn' && (
                          <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            {rule.secondaryAction === 'knowledge' && (
                              <button
                                className="btn"
                                style={{ padding: '7px 10px', fontSize: 'var(--t-xs)' }}
                                onClick={() => navigate('/knowledge')}
                              >
                                前往资质库补充
                              </button>
                            )}
                            <button
                              className="btn primary"
                              style={{ padding: '7px 10px', fontSize: 'var(--t-xs)' }}
                              onClick={() => fixComplianceRule(rule.id)}
                            >
                              标记已知晓
                            </button>
                          </div>
                        )}
                        {rule.status === 'fixed' && (
                          <span className="num" style={{ fontSize: 'var(--t-xs)', color: 'var(--ok)' }}>
                            健康度 +{rule.scoreImpact} 分
                          </span>
                        )}
                        {rule.status === 'ok' && (
                          <span className="mono" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)' }}>
                            已核验
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 模式二：智能清标与防串标风控 */}
      {mode === 'collusion' && (
        <div style={{ marginTop: 'var(--s4)', display: 'grid', gap: 'var(--s5)' }}>
          {/* 上半区：关系异常图谱 + 异常证据摘要表 */}
          <div className="collusion-grid">
            <div className="panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <div>
                  <div className="eyebrow">Collusion Relation Graph · 投标人异常关联图谱</div>
                  <h3 style={{ font: '700 var(--t-lg)/1.4 var(--f-display)', marginTop: '4px' }}>
                    4 家投标单位元数据交叉稽核
                  </h3>
                </div>
                <Seal>检出 1 组高危关联</Seal>
              </div>

              <svg viewBox="0 0 460 270" style={{ width: '100%', height: '250px', display: 'block', background: 'var(--paper)' }}>
                {/* 网格细线 */}
                <line x1="0" y1="135" x2="460" y2="135" stroke="rgba(21,18,15,.06)" />
                <line x1="230" y1="0" x2="230" y2="270" stroke="rgba(21,18,15,.06)" />

                {/* 连线 */}
                {COLLUSION_EDGES.map((edge) => {
                  const fromNode = COLLUSION_NODES.find((n) => n.id === edge.from)!;
                  const toNode = COLLUSION_NODES.find((n) => n.id === edge.to)!;
                  const mx = (fromNode.x + toNode.x) / 2;
                  const my = (fromNode.y + toNode.y) / 2;
                  return (
                    <g key={`${edge.from}-${edge.to}`}>
                      <line
                        x1={fromNode.x}
                        y1={fromNode.y}
                        x2={toNode.x}
                        y2={toNode.y}
                        stroke={edge.suspicious ? '#C8321C' : 'rgba(21,18,15,.18)'}
                        strokeWidth={edge.suspicious ? 2 : 1}
                        strokeDasharray={edge.suspicious ? undefined : '4 4'}
                      />
                      {edge.suspicious && (
                        <g transform={`translate(${mx - 110}, ${my - 26})`}>
                          <rect
                            width="236"
                            height="40"
                            fill="#F8F5ED"
                            stroke="#C8321C"
                            strokeWidth="1"
                          />
                          <text x="8" y="16" fontSize="10" fill="#C8321C" fontFamily="JetBrains Mono, monospace">
                            异常关联：A ↔ C
                          </text>
                          <text x="8" y="31" fontSize="10" fill="#15120F">
                            PDF Author 一致 (Admin_PC09) + 同 C 段 IP
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* 8px 墨色方块节点 */}
                {COLLUSION_NODES.map((node) => (
                  <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                    <rect
                      x="-5"
                      y="-5"
                      width="10"
                      height="10"
                      fill={node.flagged ? '#C8321C' : '#15120F'}
                    />
                    <text
                      x="0"
                      y="-14"
                      textAnchor="middle"
                      fontSize="12"
                      fontWeight="700"
                      fill={node.flagged ? '#C8321C' : '#15120F'}
                      fontFamily="Noto Serif SC, serif"
                    >
                      {node.shortCode} · {node.bidderName}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            <div className="panel">
              <div className="eyebrow" style={{ marginBottom: '10px' }}>
                Metadata Forensics · 电子标书指纹证据链
              </div>
              <table className="tbl">
                <thead>
                  <tr>
                    <th>比对维度</th>
                    <th>A · 智联科技</th>
                    <th>C · 云端数科</th>
                  </tr>
                </thead>
                <tbody>
                  {METADATA_EVIDENCE.map((ev) => (
                    <tr key={ev.field} className={ev.risk ? 'risk' : undefined}>
                      <td style={{ fontWeight: 500 }}>{ev.field}</td>
                      <td className="mono" style={{ fontSize: 'var(--t-xs)' }}>{ev.bidderA}</td>
                      <td
                        className="mono"
                        style={{
                          fontSize: 'var(--t-xs)',
                          color: ev.risk ? 'var(--seal)' : 'var(--ink-2)',
                        }}
                      >
                        {ev.bidderC}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 下半区：双栏文本雷同度 Diff 对比器（同步滚动） */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 'var(--s3)', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div className="eyebrow">Text Plagiarism Diff · 双栏文本雷同度同步核查</div>
                <div style={{ fontSize: 'var(--t-sm)', color: 'var(--ink-2)', marginTop: '4px' }}>
                  自动剥离招标文件共有模板条款，精准捕获非公有技术描述与异常一致错别字
                </div>
              </div>
              <div style={{ display: 'flex', gap: 'var(--s4)', alignItems: 'baseline' }}>
                <div>
                  <span className="eyebrow">整体文字相似度</span>
                  <div className="num" style={{ fontSize: '28px', color: 'var(--seal)', fontWeight: 500 }}>
                    {DIFF_COMPARISON.overallSimilarity}%
                    <span style={{ fontSize: 'var(--t-xs)', marginLeft: '6px' }}>（超 60% 朱色预警）</span>
                  </div>
                </div>
                <div>
                  <span className="eyebrow">去模板净相似度</span>
                  <div className="num" style={{ fontSize: '24px', color: 'var(--ink)' }}>
                    {DIFF_COMPARISON.netSimilarity}%
                  </div>
                </div>
              </div>
            </div>

            <div className="diff">
              <div>
                <div className="diff-head">
                  <strong style={{ fontSize: 'var(--t-sm)' }}>{DIFF_COMPARISON.bidderA}</strong>
                  <Seal>异常样本 A</Seal>
                </div>
                <div
                  ref={diffLeftRef}
                  className="diff-body"
                  onScroll={() => handleSyncScroll('left')}
                >
                  {DIFF_COMPARISON.segmentsA.map((seg, i) => (
                    <p key={i} style={{ marginBottom: '14px' }}>
                      {seg.matched ? (
                        <mark title={seg.note}>{seg.text}</mark>
                      ) : (
                        seg.text
                      )}
                    </p>
                  ))}
                </div>
              </div>

              <div>
                <div className="diff-head">
                  <strong style={{ fontSize: 'var(--t-sm)' }}>{DIFF_COMPARISON.bidderB}</strong>
                  <Seal>异常样本 C</Seal>
                </div>
                <div
                  ref={diffRightRef}
                  className="diff-body"
                  onScroll={() => handleSyncScroll('right')}
                >
                  {DIFF_COMPARISON.segmentsB.map((seg, i) => (
                    <p key={i} style={{ marginBottom: '14px' }}>
                      {seg.matched ? (
                        <mark title={seg.note}>{seg.text}</mark>
                      ) : (
                        seg.text
                      )}
                    </p>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
