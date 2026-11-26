import { useState } from 'react';
import { ROLE_META, useDemo } from '../context/DemoContext';
import type { DemoRole } from '../mock/types';

const STEPS = [
  { index: '01/06', path: '/radar', title: '商机雷达全景与即时扫描', note: '输入“数字孪生”触发扫描，悬停匹配度查看推荐理由' },
  { index: '02/06', path: '/ai-reader', title: '招标文件 AI 解读（规划中）', note: '后续落地：双栏 A4 原文高亮与朱线溯源' },
  { index: '03/06', path: '/bid-writer', title: 'AI 标书编写工作台（规划中）', note: '后续落地：三栏协同 + RAG 素材拖拽' },
  { index: '04/06', path: '/compliance', title: '合规体检与防串标（规划中）', note: '后续落地：21 项落墨扫描与查重 Diff' },
  { index: '05/06', path: '/opening-eval', title: '开标大厅与 AI 评标（规划中）', note: '后续落地：海军蓝金锁解密与天平评分矩阵' },
  { index: '06/06', path: '/knowledge', title: '企业资质墙与 RAG 向量召回', note: '点击证书加防盗水印，或测试 Top-3 语义切片召回' },
];

export function DemoController() {
  const { route, navigate, role, setRole, resetAll, triggerNavPulse } = useDemo();
  const [expanded, setExpanded] = useState(false);

  const activeStep = STEPS.find((s) => s.path === route.path) ?? STEPS[0];

  return (
    <>
      {expanded && (
        <div className="dock-panel" role="dialog" aria-label="演示剧本控制台">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <span className="eyebrow" style={{ color: 'var(--gold)' }}>
              KaiDo智采 · 演示剧本
            </span>
            <button
              className="btn"
              style={{ padding: '4px 10px', fontSize: '12px', borderColor: 'rgba(242,238,228,.35)', color: 'var(--paper)' }}
              onClick={() => setExpanded(false)}
            >
              收起
            </button>
          </div>

          <div style={{ display: 'grid', gap: '8px', marginBottom: '14px' }}>
            {STEPS.map((step) => {
              const current = route.path === step.path;
              return (
                <button
                  key={step.index}
                  onClick={() => {
                    navigate(step.path);
                    triggerNavPulse(step.path);
                  }}
                  style={{
                    all: 'unset',
                    cursor: 'pointer',
                    display: 'grid',
                    gridTemplateColumns: '48px 1fr',
                    gap: '8px',
                    padding: '8px',
                    border: current ? '1px solid var(--gold)' : '1px solid rgba(242,238,228,.16)',
                    background: current ? 'rgba(201,161,90,.12)' : 'transparent',
                  }}
                >
                  <span className="num" style={{ color: current ? 'var(--gold-hi)' : 'rgba(242,238,228,.55)', fontSize: '12px' }}>
                    {step.index}
                  </span>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--paper)' }}>{step.title}</div>
                    <div style={{ fontSize: '11px', color: 'rgba(242,238,228,.6)', marginTop: '2px' }}>{step.note}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div style={{ borderTop: '1px solid rgba(242,238,228,.18)', paddingTop: '10px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {(Object.keys(ROLE_META) as DemoRole[]).map((r) => (
              <button
                key={r}
                className="chip"
                aria-pressed={role === r}
                style={{
                  borderColor: role === r ? 'var(--gold)' : 'rgba(242,238,228,.35)',
                  background: role === r ? 'var(--gold)' : 'transparent',
                  color: role === r ? 'var(--navy)' : 'var(--paper)',
                }}
                onClick={() => setRole(r)}
              >
                {ROLE_META[r].chip}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="dock">
        <span className="num" style={{ color: 'var(--gold-hi)' }}>
          {activeStep.index}
        </span>
        <span>演示助手 · {activeStep.title.split('（')[0]}</span>
        <button className="btn" onClick={() => setExpanded((v) => !v)}>
          {expanded ? '收起剧本' : '剧本指引'}
        </button>
        <button className="btn" onClick={resetAll}>
          重置演示
        </button>
      </div>
    </>
  );
}
