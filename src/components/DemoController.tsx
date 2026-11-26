import { useState } from 'react';
import stampBiaoUrl from '../assets/objects/stamp-biao.svg';
import { ROLE_META, useDemo } from '../context/DemoContext';
import { DEMO_SCRIPT_STEPS } from '../mock/projectHubData';
import type { DemoRole } from '../mock/types';
import { Drawer, Seal } from './ui';

export function DemoController() {
  const { route, navigate, role, setRole, resetAll, triggerNavPulse } = useDemo();
  const [expanded, setExpanded] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);

  const activeStep =
    route.path === '/bid-writer'
      ? { index: '三期', route: '/bid-writer', title: 'AI 标书编写（三期规划）', talkingPoint: '按计划留待三期交付' }
      : DEMO_SCRIPT_STEPS.find((s) => s.route === route.path) ?? DEMO_SCRIPT_STEPS[0];

  return (
    <>
      {expanded && (
        <div className="dock-panel" role="dialog" aria-label="演示剧本控制台">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <span className="eyebrow" style={{ color: 'var(--gold)' }}>
              KaiDo智采 · 二期演示剧本
            </span>
            <button
              className="btn"
              style={{ padding: '4px 10px', fontSize: '12px', borderColor: 'rgba(242,238,228,.35)', color: 'var(--paper)' }}
              onClick={() => setExpanded(false)}
            >
              收起
            </button>
          </div>

          <div style={{ display: 'grid', gap: '8px', marginBottom: '12px', maxHeight: '340px', overflowY: 'auto' }}>
            {DEMO_SCRIPT_STEPS.map((step) => {
              const current = route.path === step.route;
              return (
                <button
                  key={step.index}
                  onClick={() => {
                    navigate(step.route);
                    triggerNavPulse(step.route);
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
                    <div style={{ fontSize: '11px', color: 'rgba(242,238,228,.62)', marginTop: '2px', lineHeight: 1.5 }}>
                      {step.talkingPoint}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div style={{ fontSize: '11px', color: 'rgba(242,238,228,.52)', marginBottom: '10px' }}>
            注：板块 03「AI 标书智能编写工作台」按计划留待三期交付。
          </div>

          <div style={{ borderTop: '1px solid rgba(242,238,228,.18)', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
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

            <button
              className="btn"
              style={{
                padding: '6px 10px',
                fontSize: '11px',
                borderColor: 'var(--gold)',
                color: 'var(--gold-hi)',
              }}
              onClick={() => {
                setExpanded(false);
                setSummaryOpen(true);
              }}
            >
              AI 提效总卡
            </button>
          </div>
        </div>
      )}

      <div className="dock">
        <span className="num" style={{ color: 'var(--gold-hi)' }}>
          {activeStep.index}
        </span>
        <span>演示助手 · {activeStep.title}</span>
        <button className="btn" onClick={() => setExpanded((v) => !v)}>
          {expanded ? '收起剧本' : '剧本指引'}
        </button>
        <button className="btn" onClick={() => setSummaryOpen(true)}>
          提效总卡
        </button>
        <button className="btn" onClick={resetAll}>
          重置演示
        </button>
      </div>

      {/* 课堂汇报收尾：AI 提效对比总结浮卡 */}
      <Drawer
        open={summaryOpen}
        eyebrow="Executive Closing Report · 课堂汇报收尾总结"
        title="KaiDo智采 · AI 全链路招采提效对比"
        onClose={() => setSummaryOpen(false)}
      >
        <div className="sheet" style={{ padding: 'var(--s4)', marginTop: 'var(--s3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--line-strong)', paddingBottom: '12px', marginBottom: '18px' }}>
            <div>
              <div className="eyebrow">PHASE 1 & PHASE 2 DELIVERY SUMMARY</div>
              <div style={{ font: '700 var(--t-lg)/1.4 var(--f-display)', marginTop: '4px' }}>
                六大核心板块闭环实测指标
              </div>
            </div>
            <Seal>汇报定稿</Seal>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, 1fr)',
              gap: '16px',
              borderBottom: '1px solid var(--line)',
              paddingBottom: '18px',
              marginBottom: '18px',
            }}
          >
            <div style={{ borderRight: '1px solid var(--line)', paddingRight: '12px' }}>
              <div className="eyebrow">招标文件 AI 解读</div>
              <div className="num" style={{ font: '400 44px/1 var(--f-display)', color: 'var(--seal)', margin: '8px 0 4px' }}>
                -85%
              </div>
              <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)' }}>
                118 页标书拆解由 3 天缩至 25 分钟
              </div>
            </div>

            <div>
              <div className="eyebrow">标前合规防废标</div>
              <div className="num" style={{ font: '400 44px/1 var(--f-display)', color: 'var(--ink)', margin: '8px 0 4px' }}>
                -92%
              </div>
              <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)' }}>
                21 项实质性红线自动拦截与一键修正
              </div>
            </div>

            <div style={{ borderRight: '1px solid var(--line)', paddingRight: '12px', paddingTop: '8px', borderTop: '1px solid var(--line)' }}>
              <div className="eyebrow">RAG 知识库复编效率</div>
              <div className="num" style={{ font: '400 44px/1 var(--f-display)', color: 'var(--ink)', margin: '8px 0 4px' }}>
                +400%
              </div>
              <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)' }}>
                资质水印核验 + 语义切片毫秒级召回
              </div>
            </div>

            <div style={{ paddingTop: '8px', borderTop: '1px solid var(--line)' }}>
              <div className="eyebrow">远程清标与 AI 辅评</div>
              <div className="num" style={{ font: '400 44px/1 var(--f-display)', color: 'var(--ok)', margin: '8px 0 4px' }}>
                30×
              </div>
              <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)' }}>
                国密一键解密 + 元数据串标稽核秒级完成
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)', lineHeight: 1.8 }}>
              <div>已上线：01 雷达 · 02 读标 · 04 合规 · 05 开评标 · 06 知识库 · 07 看板</div>
              <div>三期规划：03 AI 标书智能编写工作台</div>
            </div>
            <img
              src={stampBiaoUrl}
              alt="标字朱印"
              className="obj flat"
              style={{ position: 'static', width: '82px', height: '82px' }}
            />
          </div>
        </div>
      </Drawer>
    </>
  );
}
