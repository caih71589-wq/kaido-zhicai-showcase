import React, { useMemo, useState } from 'react';
import coinUrl from '../../assets/objects/coin.svg';
import { Drawer, Seal } from '../../components/ui';
import { ROLE_META, useDemo } from '../../context/DemoContext';
import { PIPELINE_STAGES } from '../../mock/projectHubData';
import type { DemoRole, HubProjectCard, PipelineStage } from '../../mock/types';

type HubView = 'kanban' | 'gantt';

export default function ProjectHubModule() {
  const { hubProjects, moveHubProjectStage, navigate, role, setRole } = useDemo();

  const [view, setView] = useState<HubView>('kanban');
  const [selectedCard, setSelectedCard] = useState<HubProjectCard | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropStage, setDropStage] = useState<PipelineStage | null>(null);

  const totalBudget = useMemo(
    () => hubProjects.reduce((sum, p) => sum + p.budget, 0),
    [hubProjects]
  );

  const stageOrder = PIPELINE_STAGES.map((s) => s.key);

  const advanceStage = (card: HubProjectCard) => {
    const idx = stageOrder.indexOf(card.stage);
    if (idx < stageOrder.length - 1) {
      moveHubProjectStage(card.id, stageOrder[idx + 1]);
    }
  };

  return (
    <section className="reveal" style={{ marginTop: 'var(--s3)' }}>
      {/* 页头：项目总金额 Hero 数字 + 金币巨物 + 角色切换 */}
      <div
        className="head"
        style={{
          '--i': 1,
          overflow: 'hidden',
          paddingRight: '240px',
          minHeight: '160px',
        } as React.CSSProperties}
      >
        <div>
          <div className="eyebrow">07 — Project Lifecycle Hub · 招采全生命周期全景看板</div>
          <h1>
            全流程项目<em>全景看板</em>
          </h1>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--s4)', marginTop: 'var(--s3)', flexWrap: 'wrap' }}>
            <div>
              <div className="eyebrow">在管招采项目总金额</div>
              <div className="num" style={{ font: '400 clamp(44px, 5vw, 68px)/1 var(--f-display)', marginTop: '4px' }}>
                ¥ {totalBudget.toLocaleString('zh-CN')}
                <span style={{ fontSize: 'var(--t-base)', color: 'var(--seal)', marginLeft: '6px' }}>万</span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <Seal>{ROLE_META[role].stamp} · {ROLE_META[role].chip}视角</Seal>
              {(Object.keys(ROLE_META) as DemoRole[]).map((r) => (
                <button
                  key={r}
                  className="chip"
                  aria-pressed={role === r}
                  onClick={() => setRole(r)}
                >
                  {ROLE_META[r].chip}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 右上出血金币巨物 */}
        <img
          src={coinUrl}
          alt=""
          aria-hidden="true"
          className="obj"
          style={{ width: '248px', right: '-34px', top: '-46px', opacity: 0.92 }}
        />
      </div>

      {/* 视图切换 Tabs */}
      <div
        style={{
          '--i': 2,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: 'var(--s3)',
          flexWrap: 'wrap',
          gap: '12px',
        } as React.CSSProperties}
      >
        <div className="tabs" role="tablist" style={{ borderBottom: 0 }}>
          <button role="tab" aria-selected={view === 'kanban'} onClick={() => setView('kanban')}>
            泳道看板视图（Kanban）
          </button>
          <button role="tab" aria-selected={view === 'gantt'} onClick={() => setView('gantt')}>
            甘特时间轴视图（Gantt）
          </button>
        </div>
        <span className="mono" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)' }}>
          {view === 'kanban'
            ? '支持拖拽卡片跨泳道推进流转 · 点击卡片查看 AI 提效时间轴'
            : '朱色竖线标注今日（2026.11.26） · 点击行查看项目周期详情'}
        </span>
      </div>

      {/* 视图 1：五列泳道看板视图 */}
      {view === 'kanban' && (
        <div className="hub-lanes-scroll" style={{ marginTop: 'var(--s3)' }}>
          <div className="lanes">
            {PIPELINE_STAGES.map((stage) => {
              const items = hubProjects.filter((p) => p.stage === stage.key);
              const isDropTarget = dropStage === stage.key;
              return (
                <div
                  key={stage.key}
                  className={`lane ${isDropTarget ? 'is-drop-target' : ''}`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropStage(stage.key);
                  }}
                  onDragLeave={() => setDropStage(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDropStage(null);
                    const id = e.dataTransfer.getData('text/plain') || draggingId;
                    if (id) moveHubProjectStage(id, stage.key);
                    setDraggingId(null);
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: '6px', borderBottom: '1px solid var(--line)' }}>
                    <div>
                      <span className="num" style={{ fontSize: 'var(--t-xs)', color: 'var(--seal)', marginRight: '6px' }}>
                        {stage.index}
                      </span>
                      <span style={{ font: '700 var(--t-base)/1.2 var(--f-display)' }}>{stage.label}</span>
                    </div>
                    <span className="num" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)' }}>
                      {items.length}
                    </span>
                  </div>

                  {items.map((card) => (
                    <article
                      key={card.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggingId(card.id);
                        e.dataTransfer.setData('text/plain', card.id);
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDropStage(null);
                      }}
                      className={`tile ${card.hasRisk ? 'risk' : ''}`}
                      onClick={() => setSelectedCard(card)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                        <span className="mono" style={{ fontSize: '11px', color: 'var(--ink-3)' }}>
                          {card.code}
                        </span>
                        <span className="num" style={{ fontSize: 'var(--t-sm)', fontWeight: 500 }}>
                          ¥ {card.budget.toLocaleString('zh-CN')}万
                        </span>
                      </div>

                      <h3 style={{ font: '700 var(--t-base)/1.4 var(--f-display)', margin: '8px 0 10px' }}>
                        {card.title}
                      </h3>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                        <div className="avatar-group" aria-label="项目负责人">
                          {card.owners.map((initial) => (
                            <span key={initial} className="avatar">
                              {initial}
                            </span>
                          ))}
                        </div>
                        {card.hasRisk ? (
                          <Seal>待排雷</Seal>
                        ) : (
                          <span className="num" style={{ fontSize: '11px', color: 'var(--ok)' }}>
                            合规 {card.complianceScore}分
                          </span>
                        )}
                      </div>

                      <div className="bar">
                        <i
                          style={{
                            width: `${card.progress}%`,
                            background: card.hasRisk ? 'var(--seal)' : 'var(--ink)',
                          }}
                        />
                      </div>
                      <div
                        className="num"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '11px',
                          color: 'var(--ink-3)',
                          marginTop: '6px',
                        }}
                      >
                        <span>进度 {card.progress}%</span>
                        <span>合规 {card.complianceScore} 分</span>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: '6px',
                          marginTop: '12px',
                          paddingTop: '10px',
                          borderTop: '1px solid var(--line)',
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          className="btn"
                          style={{ padding: '6px 10px', fontSize: '11px' }}
                          onClick={() => navigate(card.quickActionPath)}
                        >
                          {card.quickActionLabel}
                        </button>
                        {stage.key !== 'archived' && (
                          <button
                            className="chip"
                            style={{ padding: '5px 8px', fontSize: '11px' }}
                            onClick={() => advanceStage(card)}
                          >
                            推进 →
                          </button>
                        )}
                      </div>
                    </article>
                  ))}

                  {items.length === 0 && (
                    <div
                      style={{
                        border: '1px dashed var(--line)',
                        padding: 'var(--s4) var(--s3)',
                        textAlign: 'center',
                        fontSize: 'var(--t-xs)',
                        color: 'var(--ink-3)',
                      }}
                    >
                      拖入项目至此阶段
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 视图 2：甘特时间轴视图 (.gantt) — 贯通式今日朱色竖线 */}
      {view === 'gantt' && (
        <div className="gantt" style={{ marginTop: 'var(--s4)', position: 'relative' }}>
          {/* 贯通全部项目行的 1px 今日朱色竖线（对齐右侧 1fr 轨道 65% 处） */}
          <div
            className="gantt-today-full"
            style={{
              position: 'absolute',
              top: '38px',
              bottom: '0',
              left: 'calc(220px + var(--s3) + (100% - 220px - var(--s3)) * 0.65)',
              width: '1px',
              background: 'var(--seal)',
              pointerEvents: 'none',
              zIndex: 4,
            }}
            title="今日 · 2026.11.26"
          />

          <div
            className="gantt-row"
            style={{ padding: '10px 0', color: 'var(--ink-3)', fontSize: 'var(--t-xs)' }}
          >
            <span className="eyebrow">PROJECT · 项目与周期</span>
            <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between' }} className="mono">
              <span>10.28</span>
              <span>11.08</span>
              <span>11.18</span>
              <span style={{ color: 'var(--seal)', fontWeight: 500 }}>今日 11.26</span>
              <span>12.04</span>
              <span>12.12</span>
            </div>
          </div>

          {hubProjects.map((card, idx) => (
            <div
              key={card.id}
              className="gantt-row"
              style={{ cursor: 'pointer' }}
              onClick={() => setSelectedCard(card)}
            >
              <div>
                <div style={{ fontSize: 'var(--t-sm)', fontWeight: 500 }}>
                  <span className="num" style={{ color: 'var(--ink-3)', marginRight: '8px' }}>
                    0{idx + 1}
                  </span>
                  {card.title}
                </div>
                <div className="num" style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '2px' }}>
                  {card.startDate} — {card.endDate} · ¥ {card.budget.toLocaleString('zh-CN')}万
                </div>
              </div>

              <div className="gantt-track">
                <div
                  className="gantt-fill"
                  style={{
                    left: `${card.startPct}%`,
                    width: `${card.spanPct}%`,
                    background: card.hasRisk ? 'var(--seal)' : 'var(--ink)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 项目全周期时间轴详情抽屉 (.tl) */}
      <Drawer
        open={Boolean(selectedCard)}
        eyebrow={`Lifecycle Timeline · ${selectedCard?.code ?? ''}`}
        title={selectedCard?.title ?? ''}
        onClose={() => setSelectedCard(null)}
      >
        {selectedCard && (
          <div style={{ display: 'grid', gap: 'var(--s4)', marginTop: 'var(--s3)' }}>
            <div style={{ display: 'flex', gap: 'var(--s4)', borderBottom: '1px solid var(--line)', paddingBottom: 'var(--s3)' }}>
              <div>
                <div className="eyebrow">项目预算</div>
                <div className="num" style={{ fontSize: '24px', marginTop: '4px' }}>
                  ¥ {selectedCard.budget.toLocaleString('zh-CN')} 万
                </div>
              </div>
              <div>
                <div className="eyebrow">合规健康度</div>
                <div
                  className="num"
                  style={{
                    fontSize: '24px',
                    marginTop: '4px',
                    color: selectedCard.hasRisk ? 'var(--seal)' : 'var(--ok)',
                  }}
                >
                  {selectedCard.complianceScore} / 100
                </div>
              </div>
            </div>

            <div>
              <div className="eyebrow" style={{ marginBottom: '16px' }}>
                招采全周期节点与 AI 提效对比
              </div>
              <ul className="tl">
                {selectedCard.timeline.map((step) => (
                  <li key={step.step} className={step.status === 'todo' ? undefined : step.status}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                      <strong style={{ fontSize: 'var(--t-sm)' }}>{step.step}</strong>
                      <span className="num" style={{ fontSize: '11px', color: 'var(--ink-3)', whiteSpace: 'nowrap' }}>
                        {step.date}
                      </span>
                    </div>
                    {step.efficiencyNote && (
                      <div
                        style={{
                          marginTop: '6px',
                          padding: '6px 10px',
                          background: 'var(--card)',
                          borderLeft: '2px solid var(--seal)',
                          fontSize: 'var(--t-xs)',
                          color: 'var(--ink-2)',
                        }}
                      >
                        {step.efficiencyNote}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                className="btn primary"
                onClick={() => {
                  const path = selectedCard.quickActionPath;
                  setSelectedCard(null);
                  navigate(path);
                }}
              >
                {selectedCard.quickActionLabel} →
              </button>
              <button className="btn" onClick={() => setSelectedCard(null)}>
                返回看板
              </button>
            </div>
          </div>
        )}
      </Drawer>
    </section>
  );
}
