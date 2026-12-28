import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import stampBiaoUrl from '../../assets/objects/stamp-biao.svg';
import { Dot, Drawer, Seal } from '../../components/ui';
import { useDemo } from '../../context/DemoContext';
import { getTenderAnalysisForProject } from '../../mock/tenderAnalysis';
import type { ParsedClause, QaPreset } from '../../mock/types';

type ReaderTab = 'profile' | 'redline' | 'scoring' | 'qa';

interface ConnectorLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  key: number;
}

const PARSE_STAGES = [
  { pct: 24, page: 18, label: 'OCR 版面识别与印章去噪' },
  { pct: 52, page: 56, label: '章节目录树自动重构' },
  { pct: 79, page: 92, label: '★ 实质性废标红线语义提取' },
  { pct: 100, page: 118, label: '评标办法分值与权重矩阵计算' },
];

export default function AiReaderModule() {
  const {
    projects,
    activeProjectId,
    navigate,
    acknowledgedClauses,
    toggleClauseAck,
    showToast,
  } = useDemo();

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const analysis = useMemo(() => getTenderAnalysisForProject(activeProject), [activeProject]);

  const [tab, setTab] = useState<ReaderTab>('redline');
  const [splitPct, setSplitPct] = useState(50);
  const [zoom, setZoom] = useState<90 | 100 | 115>(100);
  const [activePage, setActivePage] = useState<number>(analysis.pages[0]?.pageNumber ?? 1);
  const [activeAnchorId, setActiveAnchorId] = useState<string | null>('p6-2');
  const [traceBanner, setTraceBanner] = useState<string>(
    '已定位至证据来源：第一章 投标人须知前附表 · 第 1.6.1 条'
  );
  const [connector, setConnector] = useState<ConnectorLine | null>(null);

  // Upload & 3s parse simulation
  const [uploadOpen, setUploadOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseStageIdx, setParseStageIdx] = useState(0);
  const [parsePageCount, setParsePageCount] = useState(1);

  // Q&A streaming state
  const [qaInput, setQaInput] = useState('');
  const [qaHistory, setQaHistory] = useState<
    { id: string; question: string; fullAnswer: string; shownAnswer: string; streaming: boolean; citationPage: number; anchorId: string }[]
  >([]);

  const splitRef = useRef<HTMLDivElement | null>(null);
  const deskRef = useRef<HTMLDivElement | null>(null);
  const paraRefs = useRef<Record<string, HTMLParagraphElement | null>>({});
  const clauseBtnRefs = useRef<Record<string, HTMLElement | null>>({});
  const draggingSplitRef = useRef(false);
  const streamTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);
    };
  }, []);

  // Drag to resize split pane
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingSplitRef.current || !splitRef.current) return;
      const rect = splitRef.current.getBoundingClientRect();
      const raw = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.max(36, Math.min(64, raw)));
    };
    const onUp = () => {
      draggingSplitRef.current = false;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const redlineClauses = useMemo(
    () => analysis.clauses.filter((c) => c.category === 'redline'),
    [analysis.clauses]
  );
  const qualClauses = useMemo(
    () => analysis.clauses.filter((c) => c.category === 'qualification'),
    [analysis.clauses]
  );
  const scoringClauses = useMemo(
    () => analysis.clauses.filter((c) => c.category === 'scoring'),
    [analysis.clauses]
  );

  const totalRedlineAndQual = redlineClauses.length + qualClauses.length;
  const ackCount = useMemo(
    () =>
      [...redlineClauses, ...qualClauses].filter((c) => acknowledgedClauses[c.id]).length,
    [redlineClauses, qualClauses, acknowledgedClauses]
  );

  const drawConnector = useCallback((sourceEl: HTMLElement | null, anchorId: string) => {
    window.setTimeout(() => {
      const container = splitRef.current;
      const targetEl = paraRefs.current[anchorId];
      if (!container || !sourceEl || !targetEl) return;
      const cRect = container.getBoundingClientRect();
      const sRect = sourceEl.getBoundingClientRect();
      const tRect = targetEl.getBoundingClientRect();
      // Only draw if both endpoints are within vertical viewport of split
      if (tRect.bottom < cRect.top || tRect.top > cRect.bottom) return;
      setConnector({
        x1: sRect.left - cRect.left,
        y1: sRect.top + sRect.height / 2 - cRect.top,
        x2: tRect.right - cRect.left,
        y2: tRect.top + tRect.height / 2 - cRect.top,
        key: Date.now(),
      });
    }, 360);
  }, []);

  const locateEvidence = useCallback(
    (anchorId: string, pageNumber: number, label: string, sourceEl?: HTMLElement | null) => {
      setActivePage(pageNumber);
      setActiveAnchorId(anchorId);
      setTraceBanner(`已定位至证据来源：第 P.${pageNumber} 页 · ${label}`);
      const targetEl = paraRefs.current[anchorId];
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (sourceEl) {
        drawConnector(sourceEl, anchorId);
      } else {
        setConnector(null);
      }
    },
    [drawConnector]
  );

  const jumpToPage = (pageNumber: number) => {
    setActivePage(pageNumber);
    setConnector(null);
    const pageObj = analysis.pages.find((p) => p.pageNumber === pageNumber);
    const firstPara = pageObj?.paragraphs[0];
    if (firstPara && paraRefs.current[firstPara.id]) {
      paraRefs.current[firstPara.id]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Simulated 3s staged tender document parsing
  const triggerSimulatedParse = (fileLabel: string) => {
    setUploadOpen(false);
    setParsing(true);
    setParseStageIdx(0);
    setParsePageCount(6);
    setConnector(null);

    const steps = [
      { delay: 450, idx: 0, page: 24 },
      { delay: 1150, idx: 1, page: 58 },
      { delay: 1950, idx: 2, page: 94 },
      { delay: 2650, idx: 3, page: 118 },
    ];
    steps.forEach((s) => {
      window.setTimeout(() => {
        setParseStageIdx(s.idx);
        setParsePageCount(s.page);
      }, s.delay);
    });
    window.setTimeout(() => {
      setParsing(false);
      showToast(`AI 解析完成：${fileLabel}（已提取 8 项红线与 100 分权重表）`);
    }, 3050);
  };

  // Ask AI Q&A with 40ms/char streaming
  const askQuestion = (questionText: string, preset?: QaPreset) => {
    const clean = questionText.trim();
    if (!clean) return;
    setQaInput('');
    if (streamTimerRef.current) window.clearInterval(streamTimerRef.current);

    let matched = preset;
    if (!matched) {
      if (clean.includes('联合体') || clean.includes('分包')) {
        matched = analysis.qaPresets[0];
      } else if (clean.includes('业绩') || clean.includes('合同') || clean.includes('时间')) {
        matched = analysis.qaPresets[1];
      } else if (clean.includes('报价') || clean.includes('价格') || clean.includes('公式')) {
        matched = analysis.qaPresets[2];
      } else {
        matched = {
          id: `custom-${Date.now()}`,
          question: clean,
          answer: `根据招标文件综合核验：关于「${clean}」，招标文件要求全栈响应实质性条款（投标有效期 ≥ 90 日历天、最高限价 1,450 万元、项目经理近 3 个月连续社保），技术标重点聚焦双活容灾（RTO ≤ 30s）与高并发实时计算（< 200ms）。建议同步核查原文对应章节。`,
          citationPage: 34,
          anchorId: 'p34-2',
        };
      }
    }

    const entryId = `qa-msg-${Date.now()}`;
    const fullAnswer = matched.answer;
    const citationPage = matched.citationPage;
    const anchorId = matched.anchorId;

    setQaHistory((prev) => [
      {
        id: entryId,
        question: clean,
        fullAnswer,
        shownAnswer: '',
        streaming: true,
        citationPage,
        anchorId,
      },
      ...prev,
    ]);

    window.setTimeout(() => {
      let cursor = 0;
      streamTimerRef.current = window.setInterval(() => {
        cursor += 1;
        setQaHistory((prev) =>
          prev.map((item) =>
            item.id === entryId
              ? {
                  ...item,
                  shownAnswer: fullAnswer.slice(0, cursor),
                  streaming: cursor < fullAnswer.length,
                }
              : item
          )
        );
        if (cursor >= fullAnswer.length && streamTimerRef.current) {
          window.clearInterval(streamTimerRef.current);
          streamTimerRef.current = null;
        }
      }, 40);
    }, 450);
  };

  const renderClauseCard = (clause: ParsedClause) => {
    const isAck = Boolean(acknowledgedClauses[clause.id]);
    const isActive = activeAnchorId === clause.anchorId;
    return (
      <div
        key={clause.id}
        ref={(el) => {
          clauseBtnRefs.current[clause.id] = el;
        }}
        className={`reader-clause ${clause.category === 'redline' ? 'is-redline' : ''} ${isActive ? 'is-selected' : ''}`}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Seal variant={clause.category === 'redline' ? 'default' : 'warn'}>{clause.tag}</Seal>
            <strong style={{ font: '700 var(--t-base)/1.35 var(--f-display)' }}>{clause.title}</strong>
          </div>
          <button
            className="chip"
            onClick={(e) => locateEvidence(clause.anchorId, clause.pageNumber, clause.title, e.currentTarget)}
          >
            原文 P.{clause.pageNumber} ↗
          </button>
        </div>

        <p style={{ marginTop: '8px', fontSize: 'var(--t-sm)', color: 'var(--ink-2)' }}>{clause.summary}</p>
        <div
          style={{
            marginTop: '8px',
            paddingTop: '8px',
            borderTop: '1px dashed var(--line)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 'var(--t-xs)', color: 'var(--ink)' }}>
            <span className="mono" style={{ color: 'var(--seal)', marginRight: '6px' }}>
              AI 建议
            </span>
            {clause.suggestion}
          </span>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: 'var(--t-xs)',
              color: isAck ? 'var(--ok)' : 'var(--ink-3)',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <input
              type="checkbox"
              checked={isAck}
              onChange={() => toggleClauseAck(clause.id)}
              style={{ accentColor: 'var(--ink)' }}
            />
            {isAck ? '已确认知晓' : '标记已知晓'}
          </label>
        </div>
      </div>
    );
  };

  return (
    <section className="reveal" style={{ marginTop: 'var(--s3)' }}>
      {/* 顶部操作栏 + 标字朱印 */}
      <div className="head" style={{ '--i': 1, paddingRight: '132px' } as React.CSSProperties}>
        <div>
          <div className="eyebrow">02 — Tender AI Reader · 招标文件智能拆解</div>
          <h1 style={{ fontSize: 'clamp(28px, 3.2vw, 38px)' }}>
            {activeProject.title}
          </h1>
          <p className="mono" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)', maxWidth: 'none' }}>
            {analysis.fileName} · {analysis.totalPages} 页 · {analysis.fileSize} · 证据溯源 100% 对齐
          </p>
        </div>

        <div className="head-actions" style={{ justifyContent: 'flex-end' }}>
          <button
            className="btn"
            style={{ padding: '11px 16px', whiteSpace: 'nowrap' }}
            onClick={() => setUploadOpen(true)}
          >
            重新上传 / 模拟解析
          </button>
          <button
            className="btn"
            style={{ padding: '11px 16px', whiteSpace: 'nowrap' }}
            onClick={() => navigate(`/compliance?projectId=${activeProject.id}`)}
          >
            标前合规体检
          </button>
          <button
            className="btn primary"
            style={{ padding: '11px 16px', whiteSpace: 'nowrap' }}
            onClick={() => navigate(`/bid-writer?projectId=${activeProject.id}`)}
          >
            一键生成投标大纲 →
          </button>
        </div>

        <img
          src={stampBiaoUrl}
          alt=""
          aria-hidden="true"
          className="obj flat"
          style={{ width: '108px', right: '8px', top: '-12px' }}
        />
      </div>

      {/* 3秒分步解析纸面态 */}
      {parsing ? (
        <div
          className="panel"
          style={{
            marginTop: 'var(--s4)',
            minHeight: '520px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            textAlign: 'center',
            gap: 'var(--s4)',
          }}
        >
          <div className="eyebrow">AI Tender Parsing Pipeline</div>
          <div className="gauge num">
            {String(parsePageCount).padStart(3, '0')}
            <small>/ {analysis.totalPages} 页</small>
          </div>
          <div style={{ width: 'min(520px, 90%)' }}>
            <div className="bar seal">
              <i style={{ width: `${PARSE_STAGES[parseStageIdx].pct}%` }} />
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: '8px',
                marginTop: '14px',
                textAlign: 'left',
              }}
            >
              {PARSE_STAGES.map((st, idx) => (
                <div
                  key={st.label}
                  style={{
                    fontSize: 'var(--t-xs)',
                    color: idx <= parseStageIdx ? 'var(--ink)' : 'var(--ink-3)',
                    borderTop: `1px solid ${idx <= parseStageIdx ? 'var(--seal)' : 'var(--line)'}`,
                    paddingTop: '8px',
                  }}
                >
                  <div className="mono">0{idx + 1}</div>
                  <div style={{ marginTop: '4px' }}>{st.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* 双栏分屏工作台（支持拖拽调节比例 + 1px 朱色 SVG 溯源连线） */
        <div
          ref={splitRef}
          className="split reader-split"
          style={{
            '--i': 2,
            marginTop: 'var(--s4)',
            gridTemplateColumns: `${splitPct}% ${100 - splitPct}%`,
            position: 'relative',
          } as React.CSSProperties}
        >
          {/* 可拖拽分栏手柄 */}
          <div
            className="split-resizer"
            style={{ left: `${splitPct}%` }}
            title="左右拖拽调节分栏比例"
            onMouseDown={() => {
              draggingSplitRef.current = true;
              document.body.style.cursor = 'col-resize';
            }}
          />

          {/* 1px 朱色 SVG 溯源连线（单次绘制 600ms，无循环发光） */}
          {connector && (
            <svg
              key={connector.key}
              className="trace-svg"
              aria-hidden="true"
            >
              <circle cx={connector.x1} cy={connector.y1} r="3" fill="#C8321C" />
              <circle cx={connector.x2} cy={connector.y2} r="3" fill="#C8321C" />
              <path
                d={`M ${connector.x1} ${connector.y1} C ${(connector.x1 + connector.x2) / 2} ${connector.y1}, ${(connector.x1 + connector.x2) / 2} ${connector.y2}, ${connector.x2} ${connector.y2}`}
                fill="none"
                stroke="#C8321C"
                strokeWidth="1.2"
                className="trace-path-once"
              />
            </svg>
          )}

          {/* 左栏：仿真实 PDF A4 原文预览器 */}
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <div className="reader-toolbar">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="num" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink)' }}>
                  第 {activePage} / {analysis.totalPages} 页
                </span>
                {analysis.pages.map((p) => (
                  <button
                    key={p.pageNumber}
                    className="chip"
                    aria-pressed={activePage === p.pageNumber}
                    onClick={() => jumpToPage(p.pageNumber)}
                    style={{ padding: '4px 8px' }}
                  >
                    P.{p.pageNumber}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                {([90, 100, 115] as const).map((z) => (
                  <button
                    key={z}
                    className="chip"
                    aria-pressed={zoom === z}
                    onClick={() => setZoom(z)}
                    style={{ padding: '4px 7px' }}
                  >
                    {z}%
                  </button>
                ))}
              </div>
            </div>

            <div className="reader-trace-bar">
              <Dot status="ai">{traceBanner}</Dot>
            </div>

            <div
              ref={deskRef}
              className="desk"
              style={{ maxHeight: '680px', flex: 1 }}
              onScroll={() => setConnector(null)}
            >
              <div
                style={{
                  display: 'grid',
                  gap: 'var(--s4)',
                  transform: zoom === 100 ? undefined : `scale(${zoom / 100})`,
                  transformOrigin: 'top center',
                }}
              >
                {analysis.pages.map((page) => (
                  <article key={page.pageNumber} className="sheet reader-sheet">
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        borderBottom: '1px solid var(--line-strong)',
                        paddingBottom: '8px',
                        marginBottom: '16px',
                      }}
                    >
                      <span className="eyebrow">{page.chapterTitle}</span>
                      <span className="num" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)' }}>
                        P.{String(page.pageNumber).padStart(2, '0')} / {analysis.totalPages}
                      </span>
                    </div>

                    <div style={{ display: 'grid', gap: '14px' }}>
                      {page.paragraphs.map((para) => {
                        const isLinked = Boolean(para.clauseId);
                        const isActive = activeAnchorId === para.id;
                        return (
                          <p
                            key={para.id}
                            ref={(el) => {
                              paraRefs.current[para.id] = el;
                            }}
                            className={isActive ? 'hl active' : isLinked ? 'hl' : undefined}
                            style={{
                              padding: isLinked ? '6px 10px' : '2px 0',
                              fontSize: 'var(--t-sm)',
                              cursor: isLinked ? 'pointer' : 'default',
                            }}
                            onClick={() => {
                              if (!isLinked) return;
                              setActiveAnchorId(para.id);
                              setActivePage(page.pageNumber);
                              setTraceBanner(`已选中原文锚点：${page.chapterTitle} · P.${page.pageNumber}`);
                            }}
                          >
                            {para.text}
                          </p>
                        );
                      })}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>

          {/* 右栏：AI 结构化解读面板（4 Tabs） */}
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, background: 'var(--paper)' }}>
            <div style={{ padding: '0 var(--s4)', borderBottom: '1px solid var(--line)' }}>
              <div className="tabs" role="tablist" aria-label="AI 解读维度" style={{ borderBottom: 0 }}>
                <button role="tab" aria-selected={tab === 'profile'} onClick={() => { setTab('profile'); setConnector(null); }}>
                  核心画像
                </button>
                <button role="tab" aria-selected={tab === 'redline'} onClick={() => { setTab('redline'); setConnector(null); }}>
                  废标红线
                </button>
                <button role="tab" aria-selected={tab === 'scoring'} onClick={() => { setTab('scoring'); setConnector(null); }}>
                  评分标准
                </button>
                <button role="tab" aria-selected={tab === 'qa'} onClick={() => { setTab('qa'); setConnector(null); }}>
                  向 AI 追问
                </button>
              </div>
            </div>

            <div style={{ padding: 'var(--s4)', maxHeight: '720px', overflowY: 'auto', flex: 1 }}>
              {/* Tab 1: 核心画像 */}
              {tab === 'profile' && (
                <div style={{ display: 'grid', gap: 'var(--s4)' }}>
                  <div className="panel" style={{ padding: 'var(--s3) var(--s4)' }}>
                    <div className="eyebrow" style={{ marginBottom: '12px' }}>
                      Tender Key Ledger · 核心招采要素账本
                    </div>
                    <table className="tbl">
                      <tbody>
                        <tr>
                          <td style={{ color: 'var(--ink-3)', width: '110px' }}>项目预算</td>
                          <td className="num" style={{ fontWeight: 500 }}>{analysis.profile.budget}</td>
                        </tr>
                        <tr>
                          <td style={{ color: 'var(--ink-3)' }}>最高限价</td>
                          <td className="num" style={{ color: 'var(--seal)' }}>{analysis.profile.ceilingPrice}</td>
                        </tr>
                        <tr>
                          <td style={{ color: 'var(--ink-3)' }}>投标保证金</td>
                          <td>
                            <div className="num">{analysis.profile.deposit}</div>
                            <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)', marginTop: '2px' }}>
                              {analysis.profile.depositAccount} · {analysis.profile.depositDeadline}
                            </div>
                          </td>
                        </tr>
                        <tr>
                          <td style={{ color: 'var(--ink-3)' }}>建设工期</td>
                          <td>{analysis.profile.duration}</td>
                        </tr>
                        <tr>
                          <td style={{ color: 'var(--ink-3)' }}>免费质保</td>
                          <td>{analysis.profile.warranty}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* 付款阶段 1px 分段条 */}
                  <div className="panel" style={{ padding: 'var(--s3) var(--s4)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <span className="eyebrow">Payment Milestones · 付款节点占比</span>
                      <span className="num" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)' }}>
                        30% — 40% — 25% — 5%
                      </span>
                    </div>
                    <div className="seg-bar">
                      {analysis.profile.paymentStages.map((st, idx) => (
                        <div
                          key={st.label}
                          style={{
                            width: `${st.pct}%`,
                            background:
                              idx === 1 ? 'var(--ink)' : idx === 0 ? 'var(--ink-2)' : idx === 2 ? 'var(--ink-3)' : 'var(--seal)',
                          }}
                        />
                      ))}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px', marginTop: '10px' }}>
                      {analysis.profile.paymentStages.map((st) => (
                        <div key={st.label}>
                          <div className="num" style={{ fontSize: 'var(--t-base)' }}>{st.pct}%</div>
                          <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)' }}>{st.label}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* AI 综合评估批注 */}
                  <div className="panel">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Seal variant="ai" />
                        <span className="eyebrow">AI 综合胜负手评估</span>
                      </div>
                      <span className="mono" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)' }}>
                        难度：{analysis.profile.difficultyIndex}
                      </span>
                    </div>
                    <p className="ai" style={{ fontSize: 'var(--t-base)' }}>
                      {analysis.profile.aiVerdict}
                    </p>
                  </div>
                </div>
              )}

              {/* Tab 2: 废标红线与资格门槛 */}
              {tab === 'redline' && (
                <div style={{ display: 'grid', gap: 'var(--s4)' }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-end',
                      borderBottom: '1px solid var(--line)',
                      paddingBottom: 'var(--s3)',
                      gap: '16px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <div>
                      <div className="eyebrow">Fatal Clauses · 废标红线与准入总数</div>
                      <div className="gauge danger num" style={{ fontSize: '56px', marginTop: '4px' }}>
                        0{totalRedlineAndQual}
                        <small>/ 红线条款</small>
                      </div>
                    </div>
                    <div style={{ minWidth: '180px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--t-xs)', marginBottom: '6px' }}>
                        <span style={{ color: 'var(--ink-3)' }}>核对进度</span>
                        <span className="num">
                          已核对 {ackCount} / {totalRedlineAndQual}
                        </span>
                      </div>
                      <div className="bar seal">
                        <i style={{ width: `${Math.round((ackCount / totalRedlineAndQual) * 100)}%` }} />
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="eyebrow" style={{ marginBottom: '10px', color: 'var(--seal)' }}>
                      ★ 实质性响应 / 一票否决项（{redlineClauses.length} 项）
                    </div>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {redlineClauses.map(renderClauseCard)}
                    </div>
                  </div>

                  <div>
                    <div className="eyebrow" style={{ marginBottom: '10px' }}>
                      资格硬性准入条件（{qualClauses.length} 项）
                    </div>
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {qualClauses.map(renderClauseCard)}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: 评分标准权重拆解 */}
              {tab === 'scoring' && (
                <div style={{ display: 'grid', gap: 'var(--s4)' }}>
                  <div className="panel" style={{ padding: 'var(--s3) var(--s4)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '12px' }}>
                      <div className="eyebrow">Weight Breakdown · 100 分综合评分法</div>
                      <div className="num" style={{ fontSize: 'var(--t-sm)' }}>
                        <span style={{ color: 'var(--ink-3)' }}>商务 15 分</span> ·{' '}
                        <span style={{ color: 'var(--ink)', fontWeight: 500 }}>技术 55 分</span> ·{' '}
                        <span style={{ color: 'var(--seal)', fontWeight: 500 }}>价格 30 分</span> = 100 分
                      </div>
                    </div>
                    <div className="seg-bar" style={{ marginTop: '12px' }}>
                      <div style={{ width: '15%', background: 'var(--ink-3)' }} />
                      <div style={{ width: '55%', background: 'var(--ink)' }} />
                      <div style={{ width: '30%', background: 'var(--seal)' }} />
                    </div>
                  </div>

                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>大类</th>
                        <th>评分细则与得分要点</th>
                        <th className="r">分值</th>
                        <th className="r">溯源</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scoringClauses.map((sc) => {
                        const isHigh = (sc.score ?? 0) >= 8;
                        return (
                          <tr key={sc.id} className={isHigh ? 'best' : undefined}>
                            <td className="mono" style={{ fontSize: 'var(--t-xs)', whiteSpace: 'nowrap' }}>
                              {sc.scoreGroup}
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <strong>{sc.title}</strong>
                                {isHigh && <Seal>高权重</Seal>}
                              </div>
                              <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)', marginTop: '4px' }}>
                                {sc.summary}
                              </div>
                            </td>
                            <td className="r num" style={{ fontSize: 'var(--t-lg)', whiteSpace: 'nowrap' }}>
                              {sc.score}
                              <span style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)' }}> 分</span>
                            </td>
                            <td className="r">
                              <button
                                className="chip"
                                onClick={(e) => locateEvidence(sc.anchorId, sc.pageNumber, sc.title, e.currentTarget)}
                              >
                                P.{sc.pageNumber} ↗
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab 4: 向 AI 追问标书 */}
              {tab === 'qa' && (
                <div style={{ display: 'grid', gap: 'var(--s4)' }}>
                  <div>
                    <div className="eyebrow" style={{ marginBottom: '10px' }}>
                      快捷预设追问 · 点击即刻检索全文
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {analysis.qaPresets.map((preset) => (
                        <button
                          key={preset.id}
                          className="chip"
                          onClick={() => askQuestion(preset.question, preset)}
                        >
                          {preset.question}
                        </button>
                      ))}
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      askQuestion(qaInput);
                    }}
                    style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '12px', alignItems: 'end' }}
                  >
                    <label className="field">
                      <span className="eyebrow">向 AI 追问当前招标文件</span>
                      <input
                        value={qaInput}
                        onChange={(e) => setQaInput(e.target.value)}
                        placeholder="输入问题，如：质保期要求几年？保证金何时截止？"
                      />
                    </label>
                    <button type="submit" className="btn primary" style={{ padding: '10px 18px' }}>
                      追问标书
                    </button>
                  </form>

                  {qaHistory.length === 0 ? (
                    <div className="panel" style={{ color: 'var(--ink-3)', fontSize: 'var(--t-sm)' }}>
                      请选择上方预设问题或自由输入提问，AI 将结合 118 页招标原文逐字作答并自动标注可点击溯源页码。
                    </div>
                  ) : (
                    <div style={{ display: 'grid', gap: 'var(--s3)' }}>
                      {qaHistory.map((item) => (
                        <div key={item.id} className="panel">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                            <strong style={{ fontSize: 'var(--t-sm)' }}>问：{item.question}</strong>
                            <Seal variant="ai" />
                          </div>
                          <p className={`ai ${item.streaming ? 'streaming' : ''}`} style={{ fontSize: 'var(--t-sm)' }}>
                            {item.shownAnswer || '正在检索招标原文条款…'}
                          </p>
                          {!item.streaming && (
                            <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
                              <button
                                className="chip"
                                onClick={(e) =>
                                  locateEvidence(
                                    item.anchorId,
                                    item.citationPage,
                                    `AI 问答引用 · P.${item.citationPage}`,
                                    e.currentTarget
                                  )
                                }
                              >
                                引用来源：P.{item.citationPage} ↗
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 重新上传 / 模拟解析抽屉 */}
      <Drawer
        open={uploadOpen}
        eyebrow="Upload & Parse · 模拟上传招标文件"
        title="重新上传招标文件并执行 AI 拆解"
        onClose={() => setUploadOpen(false)}
      >
        <p style={{ fontSize: 'var(--t-sm)', color: 'var(--ink-2)', marginBottom: 'var(--s4)' }}>
          拖入任意 PDF/DOCX 招标文件，或直接点选下方课堂示例标书，体验 3 秒四阶段 AI 流水线拆解。
        </p>
        <div
          className={`dropzone ${dragOver ? 'over' : ''}`}
          style={{ textAlign: 'center', padding: 'var(--s5) var(--s4)', marginBottom: 'var(--s4)' }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files?.[0]?.name || analysis.fileName;
            triggerSimulatedParse(f);
          }}
        >
          <div className="eyebrow">DROP PDF / DOCX HERE</div>
          <div style={{ font: '700 var(--t-lg)/1.5 var(--f-display)', margin: '10px 0 6px' }}>
            将招标文件拖放至此区域
          </div>
          <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)' }}>
            自动执行 OCR 识别 → 目录重构 → 废标红线提取 → 评分权重计算
          </div>
        </div>

        <div className="eyebrow" style={{ marginBottom: '10px' }}>
          或一键载入课堂示例标书
        </div>
        <div style={{ display: 'grid', gap: '10px' }}>
          <button
            className="btn primary"
            onClick={() => triggerSimulatedParse(analysis.fileName)}
          >
            立即模拟解析：{analysis.fileName}（118 页）
          </button>
          <button
            className="btn"
            onClick={() => triggerSimulatedParse('《省政务云信创升级及大模型知识库招标文件.pdf》')}
          >
            切换解析：省政务云信创升级招标文件（96 页）
          </button>
        </div>
      </Drawer>
    </section>
  );
}
