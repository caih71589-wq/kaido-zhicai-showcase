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

  return (
    <WorkspaceShell ws="expert">
      <div className="head">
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
      </div>

      {task && (
        <>
          <div className="row-actions" style={{ margin: '18px 0' }}>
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
            <span className={`seal quiet ${settling ? 'pulse' : ''}`}>天平平衡态：{settling ? '单次校准 900ms' : '静止锁定'}</span>
          </div>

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
