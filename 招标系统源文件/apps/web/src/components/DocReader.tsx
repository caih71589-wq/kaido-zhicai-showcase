import React, { useMemo } from 'react';

export interface DocReaderPage {
  pageNumber: number;
  chapterTitle: string;
  paragraphs: Array<{ id: string; text: string; clauseId?: string }>;
}

/**
 * 共享双栏 A4 文档溯源阅读器（投标解读 / 招采反向审查 / 评审独立审阅三处复用）
 */
export function DocReader({
  title,
  pages,
  activePage,
  onPageChange,
  activeAnchorId,
  rightPanel,
}: {
  title: string;
  pages: DocReaderPage[];
  activePage: number;
  onPageChange: (page: number) => void;
  activeAnchorId?: string | null;
  rightPanel: React.ReactNode;
}) {
  const current = useMemo(
    () => pages.find((p) => p.pageNumber === activePage) ?? pages[0],
    [pages, activePage]
  );

  return (
    <div className="split reader-split">
      <div className="desk">
        <div className="reader-toolbar">
          <span className="eyebrow">{title}</span>
          <div className="row-actions">
            {pages.map((p) => (
              <button
                key={p.pageNumber}
                type="button"
                className="chip"
                aria-pressed={current?.pageNumber === p.pageNumber}
                onClick={() => onPageChange(p.pageNumber)}
              >
                P.{p.pageNumber}
              </button>
            ))}
          </div>
        </div>
        <div className="reader-trace-bar">
          原文溯源锚点：<span className="mono">{activeAnchorId || `P.${current?.pageNumber ?? 1}`}</span> ·{' '}
          {current?.chapterTitle}
        </div>
        <div className="sheet reader-sheet">
          <div className="eyebrow">PAGE {current?.pageNumber ?? 1}</div>
          <h3>{current?.chapterTitle}</h3>
          <div className="stack-md">
            {(current?.paragraphs ?? []).map((para) => {
              const isHighlighted = activeAnchorId === para.id;
              return (
                <p key={para.id} id={para.id}>
                  <span className={isHighlighted ? 'hl active' : para.clauseId ? 'hl' : ''}>
                    {para.text}
                  </span>
                </p>
              );
            })}
          </div>
        </div>
      </div>

      <div className="desk">{rightPanel}</div>
    </div>
  );
}
