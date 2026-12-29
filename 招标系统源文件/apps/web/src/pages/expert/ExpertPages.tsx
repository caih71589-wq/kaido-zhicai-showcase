import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { WorkspaceShell } from '@/layouts/WorkspaceShell';
import { DocReader } from '@/components/DocReader';
import { Dot, Seal } from '@/components/ui';
import { apiFetch, ApiError, streamPost, type StreamDoneMeta } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';

function formatCountdown(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function resolveTaskId(paramId?: string): Promise<string | null> {
  if (paramId && paramId !== 'active') return paramId;
  const res = await apiFetch<{ tasks: Array<{ id: string }> }>('/e/tasks');
  return res.tasks[0]?.id ?? null;
}

/* ===== 1. 评审任务列表 /e/tasks ===== */
export function ExpertTasksPage() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<any[]>([]);

  useEffect(() => {
    apiFetch<{ tasks: any[] }>('/e/tasks').then((r) => setTasks(r.tasks));
  }, []);

  return (
    <WorkspaceShell ws="expert">
      <div className="head">
        <div>
          <span className="eyebrow">EXPERT WORKSPACE · STRICT TIME WINDOW</span>
          <h1>独立评审<em>任务大厅</em></h1>
          <p>仅展示本人被抽取分配且处于法定评审时间窗内的项目；评审端强制开启水印、禁复制与防锚定机制。</p>
        </div>
      </div>

      <div className="stack-md" style={{ marginTop: 24 }}>
        {tasks.map((t) => (
          <div key={t.id} className="panel stack-sm">
            <div className="row-actions" style={{ justifyContent: 'space-between' }}>
              <div>
                <span className="eyebrow">{t.projectCode} · {t.isLeader ? '评标委员会组长' : '评标专家'}</span>
                <h3 style={{ marginTop: 4 }}>{t.projectTitle}</h3>
              </div>
              <div className="ws-countdown-pill">剩余时间窗 {formatCountdown(t.remainingSec)}</div>
            </div>
            <div className="row-actions" style={{ justifyContent: 'space-between', marginTop: 8 }}>
              <div className="row-actions">
                <Dot status={t.pledgeSigned ? 'ok' : 'warn'}>{t.pledgeSigned ? '已签署回避与保密承诺' : '未签署回避承诺（必签）'}</Dot>
                <span className="mono">打分进度 {t.scoredPairs}/{t.totalPairs} ({t.progressPct}%)</span>
              </div>
              <div className="row-actions">
                {!t.pledgeSigned ? (
                  <button type="button" className="btn primary sm" onClick={() => navigate(`/e/tasks/${t.id}/pledge`)}>
                    去签署回避与保密承诺
                  </button>
                ) : (
                  <>
                    <button type="button" className="btn primary sm" onClick={() => navigate(`/e/tasks/${t.id}/review`)}>
                      进入独立评审
                    </button>
                    <button type="button" className="btn sm" onClick={() => navigate(`/e/tasks/${t.id}/opinion`)}>
                      评审意见
                    </button>
                    {t.isLeader && (
                      <button type="button" className="btn sm" onClick={() => navigate(`/e/tasks/${t.id}/summary`)}>
                        组长汇总
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </WorkspaceShell>
  );
}

/* ===== 2. 回避声明与保密承诺签署 /e/tasks/:id/pledge ===== */
export function ExpertPledgePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useAuth();
  const [task, setTask] = useState<any>(null);
  const [checkedBidders, setCheckedBidders] = useState<string[]>([]);
  const [confChecked, setConfChecked] = useState(false);
  const [hasSigned, setHasSigned] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    resolveTaskId(id).then((tid) => {
      if (!tid) return;
      apiFetch(`/e/tasks/${tid}?mode=pledge`).then((res: any) => {
        setTask(res);
      });
    });
  }, [id]);

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    ctx.strokeStyle = '#15120F';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
    setHasSigned(true);
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasSigned(false);
  };

  const submitPledge = async () => {
    if (!task || !canvasRef.current) return;
    try {
      const sig = canvasRef.current.toDataURL('image/png');
      await apiFetch(`/e/tasks/${task.id}/pledge`, {
        method: 'POST',
        body: JSON.stringify({
          confirmedBidders: checkedBidders,
          confidentialityAccepted: confChecked,
          signatureDataUrl: sig,
        }),
      });
      showToast('回避声明与保密承诺签署完成，已开启独立评审权限');
      navigate(`/e/tasks/${task.id}/review`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '请完整勾选并手写签名');
    }
  };

  return (
    <WorkspaceShell ws="expert">
      <div className="head">
        <div>
          <span className="eyebrow">MANDATORY PLEDGE · ARTICLE 37 & 38</span>
          <h1>回避声明与<em>保密承诺</em></h1>
          <p>未完成逐家利益回避确认与电子签名前，系统后端严格拦截进入评审页（HTTP 403 PLEDGE_REQUIRED）。</p>
        </div>
      </div>

      {task && (
        <div className="panel stack-md" style={{ marginTop: 24, maxWidth: 760 }}>
          <h3>{task.projectTitle}</h3>
          <div className="stack-sm">
            <span className="eyebrow">一、逐家投标人无利害关系确认（必选）</span>
            {task.bidders.map((b: any) => {
              const checked = checkedBidders.includes(b.key);
              return (
                <label key={b.key} className="auth-check" style={{ padding: '8px 10px', border: '1px solid var(--line)' }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => {
                      setCheckedBidders((prev) =>
                        e.target.checked ? [...prev, b.key] : prev.filter((x) => x !== b.key)
                      );
                    }}
                  />
                  <span>本人确认与投标人「<strong>{b.realName}</strong>」不存在近亲属、任职、持股或其他利害关系</span>
                </label>
              );
            })}
          </div>

          <label className="auth-check">
            <input type="checkbox" checked={confChecked} onChange={(e) => setConfChecked(e.target.checked)} />
            <span>本人承诺严格遵守《招标投标法》第三十八条保密规定，不抄录、不拍照、不泄露评审过程与结果。</span>
          </label>

          <div className="stack-sm">
            <div className="row-actions" style={{ justifyContent: 'space-between' }}>
              <span className="eyebrow">二、手写电子签名板</span>
              <button type="button" className="btn ghost sm" onClick={clearCanvas}>清空重签</button>
            </div>
            <canvas
              ref={canvasRef}
              width={680}
              height={160}
              className="sig-canvas"
              onPointerDown={startDraw}
              onPointerMove={moveDraw}
              onPointerUp={endDraw}
              onPointerLeave={endDraw}
            />
          </div>

          <button
            type="button"
            className="btn primary"
            disabled={!confChecked || checkedBidders.length < task.bidders.length || !hasSigned}
            onClick={submitPledge}
          >
            确认签署并进入独立评审
          </button>
        </div>
      )}
    </WorkspaceShell>
  );
}

/* ===== 3. 防锚定独立评审 /e/tasks/:id/review（提交前不返回 AI 分；提交后解锁 AI-9 + 偏差提醒）===== */
export function ExpertReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useAuth();
  const [task, setTask] = useState<any>(null);
  const [activeBidder, setActiveBidder] = useState('B1');
  const [activePage, setActivePage] = useState(12);
  const [draftScores, setDraftScores] = useState<Record<string, string>>({});
  const [draftReasons, setDraftReasons] = useState<Record<string, string>>({});
  const [settling, setSettling] = useState(false);

  const load = async () => {
    const tid = await resolveTaskId(id);
    if (!tid) return;
    try {
      const res = await apiFetch<any>(`/e/tasks/${tid}?mode=review`);
      setTask(res);
      setActivePage(res.referencePages?.[0]?.pageNumber ?? 12);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PLEDGE_REQUIRED') {
        showToast('请先完成回避声明与保密承诺签署');
        navigate(`/e/tasks/${tid}/pledge`, { replace: true });
      }
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const submitScore = async (criterionId: string, maxScore: number) => {
    if (!task) return;
    const key = `${activeBidder}:${criterionId}`;
    const num = Number(draftScores[key]);
    if (Number.isNaN(num) || num < 0 || num > maxScore) {
      showToast(`请输入 0 至 ${maxScore} 之间的有效分值`);
      return;
    }
    const res = await apiFetch<any>(`/e/tasks/${task.id}/scores`, {
      method: 'PUT',
      body: JSON.stringify({
        bidderKey: activeBidder,
        criterionId,
        score: num,
        reason: draftReasons[key] || '',
      }),
    });
    setSettling(true);
    window.setTimeout(() => setSettling(false), 900);
    showToast(
      res.needsReason
        ? `已提交 ${num} 分（与 AI 参考相差 ${res.deviationPct}%，建议补充说明理由）`
        : `已提交 ${num} 分，AI 独立对照已解锁`
    );
    load();
  };

  const ranked = (task?.bidders ?? [])
    .map((b: any) => {
      const total = (task?.criteria ?? []).reduce((sum: number, c: any) => {
        const s = task.scores?.[`${b.key}:${c.id}`]?.score;
        return sum + (typeof s === 'number' ? s : 0);
      }, 0);
      return { ...b, total: Number(total.toFixed(1)) };
    })
    .sort((a: any, b: any) => b.total - a.total);
  const scaleTiltDeg =
    ranked.length >= 2 ? Math.max(-7, Math.min(7, Number(((ranked[0].total - ranked[1].total) * 0.8).toFixed(2)))) : 0;

  return (
    <WorkspaceShell ws="expert">
      <div className="head" style={{ paddingRight: 230 }}>
        <div>
          <span className="eyebrow">AI-9 · ANTI-ANCHORING INDEPENDENT EVALUATION</span>
          <h1>防锚定<em>独立评审</em></h1>
          <p>遵循评标委员会独立评审原则：后端在您提交某项评分前绝不下发 AI 参考分；提交后展示 AI 参考与偏差提醒（不强制改分）。</p>
        </div>
        <div className="head-actions">
          {task && <span className="ws-countdown-pill">剩余 {formatCountdown(task.remainingSec)}</span>}
          <button type="button" className="btn" onClick={() => task && navigate(`/e/tasks/${task.id}/opinion`)}>
            撰写评审意见
          </button>
        </div>

        {/* 恢复 v0.2 黄铜评标天平（仅在提交评分后单次校准，平时静止） */}
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 400 320"
          aria-hidden="true"
          className={`obj scale-svg ${settling ? 'is-settling' : ''}`}
          style={
            {
              width: 210,
              right: 6,
              top: -22,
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
          <g fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.2">
            <rect x="195" y="52" width="10" height="222" rx="3" />
            <path d="M132 284 h136 l-10 -14 h-116 z" />
            <circle cx="200" cy="42" r="12" />
          </g>
          <g className="beam">
            <path d="M52 90 L200 83 L348 90 L200 97 Z" fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.5" />
            <circle cx="200" cy="90" r="10" fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.5" />
            <circle cx="200" cy="90" r="3.5" fill="#5C4217" />
            <circle cx="60" cy="90" r="5" fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.2" />
            <circle cx="340" cy="90" r="5" fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.2" />
            <g className="scale-pan scale-pan-left">
              <path d="M60 90 l-40 100 M60 90 l40 100" fill="none" stroke="url(#evalScaleGrad)" strokeWidth="4" strokeLinecap="round" />
              <path d="M12 190 a48 28 0 0 0 96 0 z" fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.2" />
            </g>
            <g className="scale-pan scale-pan-right">
              <path d="M340 90 l-40 100 M340 90 l40 100" fill="none" stroke="url(#evalScaleGrad)" strokeWidth="4" strokeLinecap="round" />
              <path d="M292 190 a48 28 0 0 0 96 0 z" fill="url(#evalScaleGrad)" stroke="#6E4E1B" strokeWidth="1.2" />
            </g>
          </g>
        </svg>
      </div>

      {task && (
        <>
          <div className="row-actions" style={{ margin: '18px 0', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div className="row-actions">
              {task.bidders.map((b: any) => (
                <button
                  key={b.key}
                  type="button"
                  className="chip"
                  aria-pressed={activeBidder === b.key}
                  onClick={() => setActiveBidder(b.key)}
                >
                  {b.label}
                </button>
              ))}
            </div>
            <span className={`seal quiet ${settling ? 'pulse' : ''}`}>
              天平平衡态：{settling ? '单次校准 900ms' : '静止锁定'} · 实时领先 {ranked[0]?.label ?? '-'}（{ranked[0]?.total ?? 0} 分）
            </span>
          </div>

          <div className="eval-layout" style={{ marginBottom: 20 }}>
            <DocReader
            title={`暗标技术文件审阅 · ${task.bidders.find((b: any) => b.key === activeBidder)?.label ?? ''}`}
            pages={task.referencePages}
            activePage={activePage}
            onPageChange={setActivePage}
            rightPanel={
              <div className="stack-md">
                {task.criteria.map((c: any) => {
                  const scoreKey = `${activeBidder}:${c.id}`;
                  const submitted = task.scores[scoreKey];
                  const revealed = c.revealedAiRef?.[activeBidder];
                  return (
                    <div key={c.id} className="panel stack-sm">
                      <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                        <strong>{c.name}</strong>
                        <Seal variant="quiet">{c.category} · 满分 {c.maxScore}</Seal>
                      </div>
                      <div className="meta">{c.rule}</div>

                      <div className="row-actions">
                        <input
                          type="number"
                          min={0}
                          max={c.maxScore}
                          step="0.5"
                          className="mono"
                          placeholder={`0 ~ ${c.maxScore}`}
                          value={draftScores[scoreKey] ?? (submitted ? String(submitted.score) : '')}
                          onChange={(e) => setDraftScores({ ...draftScores, [scoreKey]: e.target.value })}
                          style={{ width: 110, padding: '8px 10px', border: '1px solid var(--field-line)', background: 'var(--field-bg)' }}
                        />
                        <input
                          placeholder="评分理由 / 批注（偏差 > 20% 建议填写）"
                          value={draftReasons[scoreKey] ?? (submitted?.reason ?? '')}
                          onChange={(e) => setDraftReasons({ ...draftReasons, [scoreKey]: e.target.value })}
                          style={{ flex: 1, padding: '8px 10px', border: '1px solid var(--field-line)', background: 'var(--field-bg)' }}
                        />
                        <button type="button" className="btn primary sm" onClick={() => submitScore(c.id, c.maxScore)}>
                          {submitted ? '更新评分' : '提交独立评分'}
                        </button>
                      </div>

                      {!revealed ? (
                        <div className="review-locked-box">
                          <span>提交本项评分后显示 AI 参考 · 保障独立评审（接口未下发 aiRefScore）</span>
                          <Seal variant="quiet">已封锁</Seal>
                        </div>
                      ) : (
                        <div className="ai-box stack-sm">
                          <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                            <span style={{ color: 'var(--ink-3)' }}>
                              AI 参考分：<strong className="mono">{revealed.score}</strong> / {c.maxScore} · 原文 P.{revealed.page}
                            </span>
                            <Seal variant="ai" />
                          </div>
                          <div className="meta">{revealed.reason}</div>
                          {submitted?.needsReason && (
                            <div className="review-deviation-alert">
                              与 AI 参考分差达 {submitted.deviationPct}%（≥ 20%），建议补充书面评分理由（系统不强制改分）。
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            }
          />

          {/* 恢复 v0.2 右侧实时综合得分排名面板 */}
          <aside className="panel" style={{ position: 'sticky', top: 20 }}>
            <div className="eyebrow" style={{ marginBottom: 12 }}>
              Live Ranking · 独立打分实时排序
            </div>
            <div style={{ display: 'grid', gap: 14 }}>
              {ranked.map((cand: any, idx: number) => {
                const maxPossible = (task.criteria ?? []).reduce((acc: number, c: any) => acc + c.maxScore, 0) || 100;
                return (
                  <div
                    key={cand.key}
                    style={{
                      paddingBottom: 12,
                      borderBottom: '1px solid var(--line)',
                      boxShadow: idx === 0 ? 'inset 3px 0 var(--seal)' : undefined,
                      paddingLeft: idx === 0 ? 10 : undefined,
                      cursor: 'pointer',
                    }}
                    onClick={() => setActiveBidder(cand.key)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <div>
                        <span className="num" style={{ color: idx === 0 ? 'var(--seal)' : 'var(--ink-3)', marginRight: 6 }}>
                          0{idx + 1}
                        </span>
                        <strong style={{ font: '700 var(--t-sm)/1.3 var(--f-display)' }}>{cand.label}</strong>
                      </div>
                      <span className="num" style={{ fontSize: 20, color: idx === 0 ? 'var(--seal)' : 'var(--ink)' }}>
                        {cand.total.toFixed(1)}
                      </span>
                    </div>
                    <div className="bar" style={{ marginTop: 8 }}>
                      <i style={{ width: `${Math.min(100, (cand.total / maxPossible) * 100)}%`, background: idx === 0 ? 'var(--seal)' : 'var(--ink)' }} />
                    </div>
                    <div className="num" style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 6 }}>
                      已评 {(task.criteria ?? []).filter((c: any) => task.scores?.[`${cand.key}:${c.id}`]).length} / {(task.criteria ?? []).length} 项
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
        </>
      )}
    </WorkspaceShell>
  );
}

/* ===== 4. 评审意见撰写 /e/tasks/:id/opinion（AI-10 流式起草）===== */
export function ExpertOpinionPage() {
  const { id } = useParams();
  const { showToast } = useAuth();
  const [taskId, setTaskId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [opinion, setOpinion] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [meta, setMeta] = useState<StreamDoneMeta | null>(null);

  useEffect(() => {
    resolveTaskId(id).then((tid) => {
      setTaskId(tid);
      if (tid) {
        apiFetch<any>(`/e/tasks/${tid}?mode=pledge`).then((res) => {
          if (res.opinionDraft) setOpinion(res.opinionDraft);
        });
      }
    });
  }, [id]);

  const generateOpinion = async () => {
    if (!taskId) return;
    setStreaming(true);
    setOpinion('');
    setMeta(null);
    try {
      await streamPost(
        `/e/tasks/${taskId}/opinion`,
        { notes },
        (d) => setOpinion((p) => p + d),
        (m) => setMeta(m)
      );
      showToast('评审意见初稿已生成，可自由修改确认');
    } finally {
      setStreaming(false);
    }
  };

  return (
    <WorkspaceShell ws="expert">
      <div className="head">
        <div>
          <span className="eyebrow">AI-10 · PERSONAL EVALUATION OPINION</span>
          <h1>专家<em>评审意见</em>撰写</h1>
          <p>通义千问依据您已提交的独立打分与批注自动起草规范评审意见，专家核定修改后归档。</p>
        </div>
        <button type="button" className="btn primary" disabled={streaming} onClick={generateOpinion}>
          {streaming ? '生成中...' : 'AI 生成意见初稿'}
        </button>
      </div>

      <div className="panel stack-md" style={{ marginTop: 22 }}>
        <div className="field">
          <label>专家补充要点（可选）</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="如：重点指出投标人 A 在国密与双活方案上的量化优势" />
        </div>
        <div className="ai-box stack-sm">
          <div className="ai-box-head">
            <strong>个人评审意见正文</strong>
            <div className="ai-meta-tags">
              <Seal variant="ai" />
              <span className="seal quiet">通义千问</span>
              {meta && <span className="seal quiet">已脱敏 {meta.masked ?? 0} 处</span>}
            </div>
          </div>
          <textarea
            rows={12}
            value={opinion}
            onChange={(e) => setOpinion(e.target.value)}
            placeholder="点击右上角「AI 生成意见初稿」或直接撰写..."
            style={{ width: '100%', padding: 12, border: '1px solid var(--line)', background: 'var(--field-bg)', fontFamily: 'var(--f-display)', lineHeight: 1.9 }}
          />
        </div>
      </div>
    </WorkspaceShell>
  );
}

/* ===== 5. 组长汇总 /e/tasks/:id/summary（仅 E_LEADER）===== */
export function ExpertSummaryPage() {
  const { id } = useParams();
  const { showToast } = useAuth();
  const [data, setData] = useState<any>(null);

  const load = async () => {
    const tid = await resolveTaskId(id);
    if (!tid) return;
    const res = await apiFetch(`/e/tasks/${tid}/summary`);
    setData(res);
  };

  useEffect(() => {
    load();
  }, [id]);

  const signSummary = async () => {
    if (!data) return;
    await apiFetch(`/e/tasks/${data.taskId}/summary/sign`, { method: 'POST', body: '{}' });
    showToast('评标委员会汇总结果已电子签章确认');
    load();
  };

  return (
    <WorkspaceShell ws="expert">
      <div className="head">
        <div>
          <span className="eyebrow">E_LEADER ONLY · COMMITTEE SUMMARY</span>
          <h1>评标组长<em>综合汇总</em></h1>
          <p>自动汇总技术商务得分与价格分，生成推荐中标候选人排序并完成电子签章。</p>
        </div>
        <button type="button" className="btn primary" onClick={signSummary}>
          {data?.summarySignedAt ? '已电子签章 ✓' : '确认并电子签章'}
        </button>
      </div>

      {data && (
        <table className="tbl" style={{ marginTop: 24 }}>
          <thead>
            <tr><th>排名</th><th>暗标主体</th><th className="r">报价（万）</th><th className="r">技术商务分</th><th className="r">价格分 (30)</th><th className="r">综合总分</th></tr>
          </thead>
          <tbody>
            {data.ranking.map((r: any, idx: number) => (
              <tr key={r.key} className={idx === 0 ? 'best' : ''}>
                <td className="mono">#{idx + 1}</td>
                <td><strong>{r.anonymousLabel}</strong> {idx === 0 && <Seal>第一候选人</Seal>}</td>
                <td className="r mono">{r.quoteWan.toFixed(2)}</td>
                <td className="r mono">{r.techBizScore}</td>
                <td className="r mono">{r.priceScore}</td>
                <td className="r mono"><strong>{r.totalScore}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </WorkspaceShell>
  );
}
