import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import scrollUrl from '../../assets/objects/scroll.svg';
import { Dot, Seal } from '../../components/ui';
import { useDemo } from '../../context/DemoContext';
import {
  BID_COPILOT_PRESETS,
  BID_DEVIATION_ROWS,
  BID_KNOWLEDGE_SNIPPETS,
  PARAGRAPH_AI_REWRITES,
} from '../../mock/bidEditorData';
import type { BidParagraph, KnowledgeSnippet, OutlineNode } from '../../mock/types';
import '../../styles/bid-writer.css';
import { ArchDiagramSvg } from './ArchDiagramSvg';
import { DeviationDrawer } from './DeviationDrawer';
import { ExportPreviewDrawer } from './ExportPreviewDrawer';

type LeftTab = 'outline' | 'knowledge';
type RewriteMode = keyof typeof PARAGRAPH_AI_REWRITES;

interface CopilotFeedItem {
  id: string;
  prompt: string;
  fullReply: string;
  shownReply: string;
  streaming: boolean;
  patchTargetNodeId?: string;
  patchHeading: string;
  patchText: string;
  patchTable?: {
    caption?: string;
    headers: string[];
    rows: string[][];
  };
  isDeviation?: boolean;
  markDoneOnApply?: boolean;
}

function AutoResizeTextarea({
  value,
  onChange,
  onFocus,
  ariaLabel,
  className,
}: {
  value: string;
  onChange: (val: string) => void;
  onFocus: () => void;
  ariaLabel: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  const syncHeight = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    syncHeight();
  }, [value, syncHeight]);

  useEffect(() => {
    window.addEventListener('resize', syncHeight);
    return () => window.removeEventListener('resize', syncHeight);
  }, [syncHeight]);

  return (
    <textarea
      ref={ref}
      rows={1}
      className={className}
      aria-label={ariaLabel}
      value={value}
      onFocus={onFocus}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function countNodeChars(nodes: OutlineNode[]): number {
  return nodes.reduce((sum, node) => {
    const nodeChars = node.paragraphs.reduce((pSum, p) => {
      const headingLen = p.heading ? p.heading.replace(/\s+/g, '').length : 0;
      const textLen = p.text.replace(/\s+/g, '').length;
      const tableLen = p.table
        ? p.table.headers.join('').length +
          p.table.rows.reduce((rSum, r) => rSum + r.join('').length, 0)
        : 0;
      return pSum + headingLen + textLen + tableLen;
    }, 0);
    return sum + nodeChars;
  }, 0);
}

export default function BidWriterModule() {
  const {
    projects,
    activeProjectId,
    navigate,
    showToast,
    bidOutlineNodes,
    bidLastSavedAt,
    updateBidParagraphText,
    appendBidParagraph,
    adoptBidDraft,
    insertBidDeviationTable,
  } = useDemo();

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];

  const [leftTab, setLeftTab] = useState<LeftTab>('outline');
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  const [activeNodeId, setActiveNodeId] = useState<string>('sec-2-1');
  const activeNode = useMemo(
    () => bidOutlineNodes.find((n) => n.id === activeNodeId) ?? bidOutlineNodes[0],
    [bidOutlineNodes, activeNodeId]
  );

  // Drawers
  const [deviationOpen, setDeviationOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Paragraph popover & highlight state
  const [openPopoverParaId, setOpenPopoverParaId] = useState<string | null>(null);
  const [focusedParaId, setFocusedParaId] = useState<string | null>(null);
  const [patchedParaIds, setPatchedParaIds] = useState<Record<string, boolean>>({});

  // Knowledge drag-and-drop state
  const [draggingSnippetId, setDraggingSnippetId] = useState<string | null>(null);
  const [dropOver, setDropOver] = useState(false);

  // Center AI streaming state (40ms/char)
  const [streamNodeId, setStreamNodeId] = useState<string | null>(null);
  const [streamedText, setStreamedText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const streamTimerRef = useRef<number | null>(null);

  // Copilot feed & streaming state
  const [copilotInput, setCopilotInput] = useState('');
  const [copilotFeed, setCopilotFeed] = useState<CopilotFeedItem[]>(() => {
    const first = BID_COPILOT_PRESETS[0];
    return [
      {
        id: `init-${first.id}`,
        prompt: first.prompt,
        fullReply: first.reply,
        shownReply: first.reply,
        streaming: false,
        patchTargetNodeId: first.patchTargetNodeId,
        patchHeading: first.patchHeading,
        patchText: first.patchText,
        patchTable: first.patchTable,
        markDoneOnApply: true,
      },
    ];
  });
  const copilotTimerRef = useRef<number | null>(null);

  const deskRef = useRef<HTMLDivElement | null>(null);
  const paraWrapperRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const patchTimersRef = useRef<number[]>([]);

  const clearStreamTimer = useCallback(() => {
    if (streamTimerRef.current !== null) {
      window.clearInterval(streamTimerRef.current);
      streamTimerRef.current = null;
    }
  }, []);

  const clearCopilotTimer = useCallback(() => {
    if (copilotTimerRef.current !== null) {
      window.clearInterval(copilotTimerRef.current);
      copilotTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearStreamTimer();
      clearCopilotTimer();
      patchTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, [clearStreamTimer, clearCopilotTimer]);

  // Close paragraph AI popover on outside click or Escape
  useEffect(() => {
    if (!openPopoverParaId) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.bw-popover') || target?.closest('.bw-para-trigger')) return;
      setOpenPopoverParaId(null);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPopoverParaId(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [openPopoverParaId]);

  const highlightParagraph = useCallback((paraId: string) => {
    setPatchedParaIds((prev) => ({ ...prev, [paraId]: true }));
    const timer = window.setTimeout(() => {
      setPatchedParaIds((prev) => {
        const next = { ...prev };
        delete next[paraId];
        return next;
      });
    }, 2400);
    patchTimersRef.current.push(timer);
  }, []);

  // Metrics
  const totalWords = useMemo(() => countNodeChars(bidOutlineNodes), [bidOutlineNodes]);

  const { covered, total, pct } = useMemo(() => {
    const cov = bidOutlineNodes.reduce((s, n) => s + n.coveredPoints, 0);
    const tot = bidOutlineNodes.reduce((s, n) => s + n.totalPoints, 0);
    const ratio = tot > 0 ? Math.round((cov / tot) * 1000) / 10 : 0;
    return { covered: cov, total: tot, pct: ratio };
  }, [bidOutlineNodes]);

  // Switch chapter safely (clears streaming timer)
  const handleSelectNode = useCallback(
    (nodeId: string) => {
      clearStreamTimer();
      setIsStreaming(false);
      setStreamNodeId(null);
      setStreamedText('');
      setOpenPopoverParaId(null);
      setFocusedParaId(null);
      setActiveNodeId(nodeId);
      if (deskRef.current) {
        deskRef.current.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [clearStreamTimer]
  );

  // Paragraph AI rewrite
  const handleRewriteParagraph = useCallback(
    (para: BidParagraph, mode: RewriteMode) => {
      const rewritten = PARAGRAPH_AI_REWRITES[mode](para.text, activeNode.title);
      updateBidParagraphText(activeNode.id, para.id, rewritten, true);
      setOpenPopoverParaId(null);
      highlightParagraph(para.id);
      showToast('已完成段落 AI 改写并同步更新');
    },
    [activeNode.id, activeNode.title, updateBidParagraphText, highlightParagraph, showToast]
  );

  // Center AI 40ms/char streaming
  const handleStartAiStream = useCallback(() => {
    clearStreamTimer();
    const targetId = activeNode.id;
    const fullText = activeNode.aiDraftText;
    setStreamNodeId(targetId);
    setStreamedText('');
    setIsStreaming(true);

    let index = 0;
    streamTimerRef.current = window.setInterval(() => {
      index += 1;
      setStreamedText(fullText.slice(0, index));
      if (index >= fullText.length) {
        clearStreamTimer();
        setIsStreaming(false);
      }
    }, 40);
  }, [activeNode.id, activeNode.aiDraftText, clearStreamTimer]);

  const handleStopStream = useCallback(() => {
    clearStreamTimer();
    setIsStreaming(false);
  }, [clearStreamTimer]);

  const handleAdoptDraft = useCallback(() => {
    clearStreamTimer();
    setIsStreaming(false);
    const finalText = streamedText.trim() ? streamedText : activeNode.aiDraftText;
    adoptBidDraft(
      activeNode.id,
      finalText,
      activeNode.aiDraftTable,
      activeNode.aiDraftDiagramId
    );
    setStreamNodeId(null);
    setStreamedText('');
    showToast(`已采纳「${activeNode.code} ${activeNode.title}」AI 方案并刷新评分点覆盖率`);
  }, [
    clearStreamTimer,
    streamedText,
    activeNode,
    adoptBidDraft,
    showToast,
  ]);

  // Knowledge snippet click / drag-drop insert
  const handleInsertSnippet = useCallback(
    (snippet: KnowledgeSnippet) => {
      const newId = `p-ks-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      appendBidParagraph(activeNode.id, {
        id: newId,
        heading: snippet.title.replace(/^《|》$/g, ''),
        headingLevel: 3,
        text: snippet.insertText,
        isAiGenerated: true,
        table: snippet.table,
        diagramId: snippet.diagramId,
      });
      highlightParagraph(newId);
      showToast('已引用知识库素材');
    },
    [activeNode.id, appendBidParagraph, highlightParagraph, showToast]
  );

  // Minimal toolbar actions
  const handleToolbarHeading = useCallback(
    (level: 2 | 3) => {
      const newId = `p-hd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      appendBidParagraph(activeNode.id, {
        id: newId,
        heading: level === 2 ? `${activeNode.code}.x 补充技术实施专章` : '关键响应要点与保障细则',
        headingLevel: level,
        text: '围绕招标文件评分细则，本节补充具体技术路线、量化性能指标及节点交付保障承诺。',
      });
      highlightParagraph(newId);
      showToast(`已插入 H${level} 结构段落`);
    },
    [activeNode.id, activeNode.code, appendBidParagraph, highlightParagraph, showToast]
  );

  const handleToolbarBold = useCallback(() => {
    const targetPara =
      activeNode.paragraphs.find((p) => p.id === focusedParaId) ??
      activeNode.paragraphs[activeNode.paragraphs.length - 1];
    if (!targetPara) return;
    const marker = '【核心量化承诺：P99 ≤ 145ms，零负偏离】';
    const nextText = targetPara.text.includes(marker)
      ? targetPara.text
      : `${targetPara.text} ${marker}`;
    updateBidParagraphText(activeNode.id, targetPara.id, nextText);
    highlightParagraph(targetPara.id);
    showToast('已为当前段落添加加粗重点标记');
  }, [activeNode, focusedParaId, updateBidParagraphText, highlightParagraph, showToast]);

  const handleToolbarList = useCallback(() => {
    const targetPara =
      activeNode.paragraphs.find((p) => p.id === focusedParaId) ??
      activeNode.paragraphs[activeNode.paragraphs.length - 1];
    if (!targetPara) return;
    const listBlock = '\n1. 响应要点一：全栈信创环境兼容互认证；\n2. 响应要点二：7×24 小时本地驻场运维保障。';
    updateBidParagraphText(activeNode.id, targetPara.id, `${targetPara.text}${listBlock}`);
    highlightParagraph(targetPara.id);
    showToast('已插入条列式响应要点');
  }, [activeNode, focusedParaId, updateBidParagraphText, highlightParagraph, showToast]);

  const handleToolbarTable = useCallback(() => {
    const newId = `p-tbl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    appendBidParagraph(activeNode.id, {
      id: newId,
      heading: `${activeNode.code} 关键指标响应对照表`,
      headingLevel: 3,
      text: '以下为本章节对应招标要求的核心技术指标点对点响应对照：',
      table: {
        caption: `表 ${activeNode.code}-1 技术指标点对点响应表`,
        headers: ['考核维度', '招标基准要求', '我方实测承诺', '偏离结论'],
        rows: [
          ['并发吞吐能力', '≥ 10 万条/秒', '≥ 12.5 万条/秒', '正偏离'],
          ['端到端响应延迟', '< 200ms', 'P99 ≤ 145ms', '正偏离'],
          ['系统连续可用率', '≥ 99.9%', '≥ 99.995%（双活容灾）', '正偏离'],
        ],
      },
    });
    highlightParagraph(newId);
    showToast('已插入 .tbl 技术响应表格');
  }, [activeNode.id, activeNode.code, appendBidParagraph, highlightParagraph, showToast]);

  const handleToolbarDiagram = useCallback(() => {
    const newId = `p-dia-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const diagramId: 'traffic-arch' | 'dual-active' =
      activeNode.code === '2' || activeNode.code === '4' ? 'dual-active' : 'traffic-arch';
    appendBidParagraph(activeNode.id, {
      id: newId,
      heading:
        diagramId === 'dual-active'
          ? '同城双活高可用容灾架构拓扑'
          : '城市智慧交通微服务与 AI 推理中台架构',
      headingLevel: 3,
      text: '系统架构遵循“分层解耦、信创兼容、双活高可用”原则，核心组件拓扑关系如下图所示：',
      diagramId,
    });
    highlightParagraph(newId);
    showToast('已插入矢量架构拓扑图');
  }, [activeNode.id, activeNode.code, appendBidParagraph, highlightParagraph, showToast]);

  // Copilot query streaming
  const submitCopilotPrompt = useCallback(
    (rawPrompt: string) => {
      const prompt = rawPrompt.trim();
      if (!prompt) return;

      clearCopilotTimer();
      setCopilotFeed((prev) => prev.map((item) => ({ ...item, streaming: false })));

      const matchedPreset = BID_COPILOT_PRESETS.find(
        (p) => p.prompt === prompt || prompt.includes(p.prompt.slice(0, 4))
      );

      const isDeviation =
        matchedPreset?.id === 'cp-dev' || prompt.includes('偏离表');

      const fullReply = matchedPreset
        ? matchedPreset.reply
        : `已结合「${activeNode.code} ${activeNode.title}」及评分点（${activeNode.requirementSummary}）完成审阅：建议在正文中补充端到端压测指标、国产化适配清单及可验证的交付里程碑，确保评审专家快速定位采分锚点。`;

      const itemId = `cp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const newItem: CopilotFeedItem = {
        id: itemId,
        prompt,
        fullReply,
        shownReply: '',
        streaming: true,
        patchTargetNodeId: matchedPreset?.patchTargetNodeId,
        patchHeading:
          matchedPreset?.patchHeading ?? `${activeNode.code} AI Copilot 评分强化补全`,
        patchText:
          matchedPreset?.patchText ??
          `针对「${prompt}」审阅要求，我方补充专项保障说明：严格对照招标技术规格与评分办法逐条落实，在鲲鹏 920 + 昇腾 910B 国产化环境下实现 420 处路口毫秒级流式调度与 P99 ≤ 145ms 闭环响应，全过程可量化、可验证、无任何负偏离。`,
        patchTable: matchedPreset?.patchTable,
        isDeviation,
        markDoneOnApply: matchedPreset?.id === 'cp-miss',
      };

      setCopilotFeed((prev) => [newItem, ...prev]);
      setCopilotInput('');

      let idx = 0;
      copilotTimerRef.current = window.setInterval(() => {
        idx += 1;
        setCopilotFeed((prev) =>
          prev.map((item) => {
            if (item.id !== itemId) return item;
            const done = idx >= fullReply.length;
            return {
              ...item,
              shownReply: fullReply.slice(0, idx),
              streaming: !done,
            };
          })
        );
        if (idx >= fullReply.length) {
          clearCopilotTimer();
        }
      }, 28);
    },
    [activeNode.code, activeNode.title, activeNode.requirementSummary, clearCopilotTimer]
  );

  const handleApplyCopilotPatch = useCallback(
    (item: CopilotFeedItem) => {
      const targetId = item.patchTargetNodeId ?? activeNode.id;
      if (targetId !== activeNode.id) {
        setActiveNodeId(targetId);
      }

      if (item.isDeviation) {
        insertBidDeviationTable(targetId, BID_DEVIATION_ROWS);
        showToast('已将《技术规格偏离表》应用至当前章节正文');
      } else {
        const newParaId = `p-cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        appendBidParagraph(
          targetId,
          {
            id: newParaId,
            heading: item.patchHeading,
            headingLevel: 3,
            text: item.patchText,
            isAiGenerated: true,
            table: item.patchTable,
          },
          item.markDoneOnApply
        );
        highlightParagraph(newParaId);
        showToast('已将 AI Copilot 建议一键应用到正文');
      }

      window.setTimeout(() => {
        if (deskRef.current) {
          deskRef.current.scrollTo({
            top: deskRef.current.scrollHeight,
            behavior: 'smooth',
          });
        }
      }, 80);
    },
    [
      activeNode.id,
      insertBidDeviationTable,
      appendBidParagraph,
      highlightParagraph,
      showToast,
    ]
  );

  const colsClass = [
    'cols-3',
    'bw-cols',
    leftCollapsed && rightCollapsed
      ? 'bw-cols--both-collapsed'
      : leftCollapsed
        ? 'bw-cols--left-collapsed'
        : rightCollapsed
          ? 'bw-cols--right-collapsed'
          : '',
  ]
    .filter(Boolean)
    .join(' ');

  const isStreamVisibleForActive = streamNodeId === activeNode.id;

  return (
    <section className="reveal bw-root" style={{ marginTop: 'var(--s3)' }}>
      {/* 顶部操作栏 */}
      <div className="head bw-head" style={{ '--i': 1 } as React.CSSProperties}>
        <div className="bw-head-main">
          <div className="eyebrow">03 — AI Bid Writer · 标书智能编写工作台</div>
          <h1 style={{ fontSize: 'clamp(24px, 2.5vw, 32px)', marginTop: '6px' }}>
            {activeProject.title} - 技术投标文件
          </h1>
          <div className="bw-head-meta">
            <span className="mono">已撰写 {totalWords.toLocaleString()} 字</span>
            <Dot status="ok">{bidLastSavedAt}</Dot>
          </div>
        </div>

        <div className="bw-coverage">
          <div className="bw-coverage-top">
            <span>评分点覆盖率</span>
            <span className="num">
              {covered} / {total} · {pct}%
            </span>
          </div>
          <span className="bar gold" aria-label={`评分点覆盖率 ${pct}%`}>
            <i style={{ width: `${pct}%` }} />
          </span>
        </div>

        <div className="head-actions" style={{ justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn bw-mini-btn"
            onClick={() => setLeftCollapsed((v) => !v)}
          >
            {leftCollapsed ? '展开左栏' : '收起左栏'}
          </button>
          <button
            type="button"
            className="btn bw-mini-btn"
            onClick={() => setRightCollapsed((v) => !v)}
          >
            {rightCollapsed ? '展开右栏' : '收起右栏'}
          </button>
          <button
            type="button"
            className="btn"
            style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}
            onClick={() => setDeviationOpen(true)}
          >
            生成偏离表
          </button>
          <button
            type="button"
            className="btn"
            style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}
            onClick={() => navigate(`/compliance?projectId=${activeProject.id}`)}
          >
            标前合规体检 →
          </button>
          <button
            type="button"
            className="btn primary"
            style={{ padding: '10px 16px', whiteSpace: 'nowrap' }}
            onClick={() => setExportOpen(true)}
          >
            排版与导出预览
          </button>
        </div>
      </div>

      {/* 三栏协同工作台 */}
      <div className={colsClass} style={{ '--i': 2 } as React.CSSProperties}>
        {/* 左栏：智能目录大纲 & 企业知识库 */}
        <aside className="bw-col-left" aria-label="大纲与企业知识库">
          <div className="tabs bw-left-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'outline'}
              onClick={() => setLeftTab('outline')}
            >
              智能目录大纲
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === 'knowledge'}
              onClick={() => setLeftTab('knowledge')}
            >
              企业知识库
            </button>
          </div>

          <div className="bw-pane-scroll">
            {leftTab === 'outline' ? (
              <ul className="tl bw-outline-list">
                {bidOutlineNodes.map((node) => {
                  const statusClass =
                    node.status === 'done'
                      ? 'done'
                      : node.status === 'writing'
                        ? 'now'
                        : '';
                  return (
                    <li key={node.id} className={statusClass}>
                      <button
                        type="button"
                        className="bw-outline-btn"
                        aria-current={node.id === activeNode.id ? 'true' : undefined}
                        onClick={() => handleSelectNode(node.id)}
                      >
                        <div>
                          <div className="bw-outline-title">
                            {node.code}. {node.title}
                          </div>
                          <div
                            className="mono"
                            style={{
                              fontSize: '11px',
                              color: 'var(--ink-3)',
                              marginTop: '2px',
                            }}
                          >
                            采分点 {node.coveredPoints}/{node.totalPoints}
                          </div>
                        </div>
                        <span className="bw-outline-score mono">{node.linkedScore}分</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="bw-snippet-list">
                {BID_KNOWLEDGE_SNIPPETS.map((snippet) => (
                  <article
                    key={snippet.id}
                    className="tile bw-snippet-card"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', snippet.id);
                      e.dataTransfer.effectAllowed = 'copy';
                      setDraggingSnippetId(snippet.id);
                    }}
                    onDragEnd={() => {
                      setDraggingSnippetId(null);
                      setDropOver(false);
                    }}
                  >
                    <div className="bw-snippet-top">
                      <span className="seal quiet">{snippet.type}</span>
                      <span
                        className="mono"
                        style={{ fontSize: 'var(--t-xs)', color: 'var(--seal)' }}
                      >
                        {snippet.relevance}% 相关
                      </span>
                    </div>
                    <div className="bw-snippet-title">{snippet.title}</div>
                    <div className="bw-snippet-meta">{snippet.sourceDoc}</div>
                    <div className="bw-snippet-actions">
                      <button
                        type="button"
                        className="btn bw-mini-btn"
                        onClick={() => handleInsertSnippet(snippet)}
                      >
                        [+ 引用到正文]
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </aside>

        {/* 中栏：宣纸 A4 纸面编辑器 */}
        <div className="bw-col-center">
          <div className="bw-toolbar">
            <div className="bw-toolbar-group" aria-label="文档格式工具栏">
              <button
                type="button"
                className="bw-tool-btn"
                onClick={() => handleToolbarHeading(2)}
              >
                H2
              </button>
              <button
                type="button"
                className="bw-tool-btn"
                onClick={() => handleToolbarHeading(3)}
              >
                H3
              </button>
              <button type="button" className="bw-tool-btn" onClick={handleToolbarBold}>
                B 加粗
              </button>
              <button type="button" className="bw-tool-btn" onClick={handleToolbarList}>
                列表
              </button>
              <button type="button" className="bw-tool-btn" onClick={handleToolbarTable}>
                插表
              </button>
              <button type="button" className="bw-tool-btn" onClick={handleToolbarDiagram}>
                插架构图
              </button>
            </div>

            <div className="bw-toolbar-group">
              <button
                type="button"
                className="btn primary bw-mini-btn"
                onClick={handleStartAiStream}
              >
                {isStreaming && isStreamVisibleForActive
                  ? 'AI 正在生成中…'
                  : 'AI 一键生成本节方案'}
              </button>
            </div>
          </div>

          <div ref={deskRef} className="desk bw-desk">
            <article className="sheet bw-sheet" aria-label="标书正文编辑器">
              <header className="bw-chapter-header">
                <div className="eyebrow">
                  CHAPTER {activeNode.code} · 关联评分 {activeNode.linkedScore} 分（已覆盖{' '}
                  {activeNode.coveredPoints}/{activeNode.totalPoints}）
                </div>
                <h2 className="bw-chapter-title">
                  {activeNode.code}. {activeNode.title}
                </h2>
              </header>

              {activeNode.paragraphs.map((para) => {
                const isPopoverOpen = openPopoverParaId === para.id;
                const isPatched = Boolean(patchedParaIds[para.id]);
                const paraClass = [
                  'bw-para',
                  isPopoverOpen ? 'bw-para--active' : '',
                  isPatched ? 'bw-para--patched' : '',
                ]
                  .filter(Boolean)
                  .join(' ');

                return (
                  <div
                    key={para.id}
                    ref={(el) => {
                      paraWrapperRefs.current[para.id] = el;
                    }}
                    className={paraClass}
                  >
                    <button
                      type="button"
                      className="bw-para-trigger"
                      aria-label="段落 AI 改写菜单"
                      aria-expanded={isPopoverOpen}
                      onClick={() =>
                        setOpenPopoverParaId((prev) => (prev === para.id ? null : para.id))
                      }
                    >
                      <Seal variant="ai" />
                    </button>

                    {isPopoverOpen && (
                      <div className="popover bw-popover" role="menu">
                        <div className="bw-popover-head eyebrow">段落 AI 辅助改写</div>
                        <button
                          type="button"
                          className="bw-popover-item"
                          role="menuitem"
                          onClick={() => handleRewriteParagraph(para, 'expand')}
                        >
                          AI 扩写细节
                        </button>
                        <button
                          type="button"
                          className="bw-popover-item"
                          role="menuitem"
                          onClick={() => handleRewriteParagraph(para, 'formal')}
                        >
                          改为正式标书口吻
                        </button>
                        <button
                          type="button"
                          className="bw-popover-item"
                          role="menuitem"
                          onClick={() => handleRewriteParagraph(para, 'metrics')}
                        >
                          补充量化指标
                        </button>
                        <button
                          type="button"
                          className="bw-popover-item"
                          role="menuitem"
                          onClick={() => handleRewriteParagraph(para, 'scoring')}
                        >
                          对照评分点润色
                        </button>
                      </div>
                    )}

                    {para.heading && (
                      <h3
                        className={
                          para.headingLevel === 3 ? 'bw-para-heading h3' : 'bw-para-heading'
                        }
                      >
                        {para.heading}
                        {para.isAiGenerated && (
                          <span
                            className="eyebrow"
                            style={{ color: 'var(--seal)', marginLeft: '10px' }}
                          >
                            AI 拟稿
                          </span>
                        )}
                      </h3>
                    )}

                    <AutoResizeTextarea
                      className="bw-para-editor"
                      ariaLabel={para.heading || '标书正文段落'}
                      value={para.text}
                      onFocus={() => setFocusedParaId(para.id)}
                      onChange={(nextVal) =>
                        updateBidParagraphText(activeNode.id, para.id, nextVal)
                      }
                    />

                    {para.table && (
                      <div style={{ marginTop: 'var(--s3)', overflowX: 'auto' }}>
                        {para.table.caption && (
                          <div
                            className="mono"
                            style={{
                              fontSize: 'var(--t-xs)',
                              color: 'var(--ink-2)',
                              marginBottom: '6px',
                            }}
                          >
                            {para.table.caption}
                          </div>
                        )}
                        <table className="tbl">
                          <thead>
                            <tr>
                              {para.table.headers.map((h) => (
                                <th key={h}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {para.table.rows.map((row, rIdx) => (
                              <tr key={`${para.id}-row-${rIdx}`}>
                                {row.map((cell, cIdx) => (
                                  <td key={`${para.id}-cell-${rIdx}-${cIdx}`}>{cell}</td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {para.diagramId && <ArchDiagramSvg variant={para.diagramId} />}
                  </div>
                );
              })}

              {/* AI 流式落字预览区 */}
              {isStreamVisibleForActive && (
                <section className="bw-stream-box" aria-live="polite">
                  <div className="bw-stream-head">
                    <Seal variant="ai" />
                    <span className="eyebrow">
                      {isStreaming ? 'AI 落墨生成中 · 40ms/字' : 'AI 本节方案草稿就绪'}
                    </span>
                  </div>

                  <div
                    className={isStreaming ? 'ai streaming' : 'ai'}
                    style={{ whiteSpace: 'pre-wrap', fontSize: 'var(--t-base)' }}
                  >
                    {streamedText}
                  </div>

                  {activeNode.aiDraftTable && (
                    <div style={{ marginTop: 'var(--s4)', overflowX: 'auto' }}>
                      {activeNode.aiDraftTable.caption && (
                        <div
                          className="mono"
                          style={{
                            fontSize: 'var(--t-xs)',
                            color: 'var(--ink-2)',
                            marginBottom: '6px',
                          }}
                        >
                          {activeNode.aiDraftTable.caption}
                        </div>
                      )}
                      <table className="tbl">
                        <thead>
                          <tr>
                            {activeNode.aiDraftTable.headers.map((h) => (
                              <th key={h}>{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {activeNode.aiDraftTable.rows.map((row, rIdx) => (
                            <tr key={`draft-row-${rIdx}`}>
                              {row.map((cell, cIdx) => (
                                <td key={`draft-cell-${rIdx}-${cIdx}`}>{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {activeNode.aiDraftDiagramId && (
                    <ArchDiagramSvg variant={activeNode.aiDraftDiagramId} />
                  )}

                  <div className="bw-stream-actions">
                    <button
                      type="button"
                      className="btn bw-mini-btn"
                      disabled={!isStreaming}
                      onClick={handleStopStream}
                    >
                      停止
                    </button>
                    <button
                      type="button"
                      className="btn bw-mini-btn"
                      onClick={handleStartAiStream}
                    >
                      重新生成
                    </button>
                    <button
                      type="button"
                      className="btn primary bw-mini-btn"
                      onClick={handleAdoptDraft}
                    >
                      采纳插入
                    </button>
                  </div>
                </section>
              )}

              {/* 知识库拖拽落点区 */}
              <div
                className={`dropzone bw-dropzone ${dropOver ? 'over' : ''}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                  if (!dropOver) setDropOver(true);
                }}
                onDragLeave={() => setDropOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropOver(false);
                  const snippetId = e.dataTransfer.getData('text/plain') || draggingSnippetId;
                  const snippet = BID_KNOWLEDGE_SNIPPETS.find((s) => s.id === snippetId);
                  if (snippet) {
                    handleInsertSnippet(snippet);
                  }
                }}
              >
                拖拽左侧「企业知识库」素材至此插入正文（或切换左栏点击 [+ 引用到正文]）
              </div>
            </article>
          </div>
        </div>

        {/* 右栏：AI Copilot 衬线批注栏 */}
        <aside className="bw-col-right" aria-label="AI Copilot 批注栏">
          <div className="bw-copilot-scroll-art">
            <img src={scrollUrl} alt="标书卷轴" />
            <div style={{ minWidth: 0 }}>
              <div className="eyebrow">AI COPILOT · 衬线批注</div>
              <div
                style={{
                  fontSize: 'var(--t-xs)',
                  color: 'var(--ink-2)',
                  marginTop: '4px',
                  lineHeight: 1.5,
                }}
              >
                对照招标评分要点实时核验，点击下方指令可一键生成并插入正文。
              </div>
            </div>
          </div>

          <div className="panel bw-score-summary">
            <div className="eyebrow">本节招标评分摘要</div>
            <p
              style={{
                fontSize: 'var(--t-sm)',
                color: 'var(--ink)',
                marginTop: '6px',
                lineHeight: 1.65,
              }}
            >
              {activeNode.requirementSummary}
            </p>
          </div>

          <div className="bw-copilot-feed">
            {copilotFeed.map((item) => (
              <div key={item.id} className="bw-copilot-advice">
                <div className="bw-copilot-advice-head">
                  <Seal variant="ai" />
                  <span
                    className="mono"
                    style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)' }}
                  >
                    {item.prompt}
                  </span>
                </div>
                <p
                  className={item.streaming ? 'ai streaming' : 'ai'}
                  style={{ fontSize: 'var(--t-sm)' }}
                >
                  {item.shownReply}
                </p>
                {!item.streaming && (
                  <button
                    type="button"
                    className="btn primary bw-mini-btn"
                    style={{ alignSelf: 'flex-start' }}
                    onClick={() => handleApplyCopilotPatch(item)}
                  >
                    一键应用到正文
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="bw-copilot-input-area">
            <div className="bw-quick-chips" role="group" aria-label="Copilot 快捷指令">
              {BID_COPILOT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className="chip"
                  onClick={() => submitCopilotPrompt(preset.prompt)}
                >
                  {preset.prompt}
                </button>
              ))}
            </div>

            <form
              className="bw-copilot-form"
              onSubmit={(e) => {
                e.preventDefault();
                submitCopilotPrompt(copilotInput);
              }}
            >
              <label className="field">
                <span className="eyebrow" style={{ display: 'none' }}>
                  输入自定义编标指令
                </span>
                <input
                  type="text"
                  value={copilotInput}
                  onChange={(e) => setCopilotInput(e.target.value)}
                  placeholder="输入评分点核查或扩写指令…"
                />
              </label>
              <button type="submit" className="btn bw-mini-btn">
                发送
              </button>
            </form>
          </div>
        </aside>
      </div>

      {/* 偏离表生成抽屉 */}
      <DeviationDrawer
        open={deviationOpen}
        onClose={() => setDeviationOpen(false)}
        rows={BID_DEVIATION_ROWS}
        activeNodeTitle={`${activeNode.code}. ${activeNode.title}`}
        onInsertToChapter={() => {
          insertBidDeviationTable(activeNode.id, BID_DEVIATION_ROWS);
          setDeviationOpen(false);
          showToast('已将《技术/商务条款偏离响应表》插入当前章节');
        }}
      />

      {/* 排版与导出预览抽屉 */}
      <ExportPreviewDrawer
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        projectTitle={activeProject.title}
        projectCode={activeProject.code}
        tenderer={activeProject.tenderer}
        outlineNodes={bidOutlineNodes}
        deviationRows={BID_DEVIATION_ROWS}
        totalWordCount={totalWords}
        onConfirmExport={() => {
          setExportOpen(false);
          showToast(`已导出《${activeProject.title}-技术投标文件.docx》`);
        }}
      />
    </section>
  );
}
