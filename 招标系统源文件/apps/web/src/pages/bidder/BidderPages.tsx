import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { WorkspaceShell } from '@/layouts/WorkspaceShell';
import { DocReader } from '@/components/DocReader';
import { Dot, Drawer, Seal } from '@/components/ui';
import { apiFetch, ApiError, streamPost, type StreamDoneMeta } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { ArchDiagramSvg } from '@/components/bidder/ArchDiagramSvg';
import { DEFAULT_DEVIATION_ROWS, DeviationDrawer } from '@/components/bidder/DeviationDrawer';
import { ExportPreviewDrawer } from '@/components/bidder/ExportPreviewDrawer';
import { INDUSTRY_DISTRIBUTION, TrendChart } from '@/components/bidder/TrendChart';
import stampBiaoUrl from '@/assets/objects/stamp-biao.svg';
import fengtiaoUrl from '@/assets/objects/obj-fengtiao.svg';
import officialSealUrl from '@/assets/objects/official-seal.svg';

function AiTagBar({ meta, streaming }: { meta: StreamDoneMeta | null; streaming?: boolean }) {
  return (
    <div className="ai-meta-tags">
      <Seal variant="ai" />
      <span className="seal quiet">通义千问</span>
      {meta && (
        <>
          <span className="seal quiet">已脱敏 {meta.masked ?? 0} 处</span>
          {meta.fallback && <span className="seal warn">离线示例</span>}
        </>
      )}
      {streaming && <span className="spinner" />}
    </div>
  );
}

/* ===== 1. 投标工作台首页 /b/home ===== */
export function BidderHomePage() {
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    apiFetch('/b/home').then(setData);
  }, []);

  return (
    <WorkspaceShell ws="bidder">
      <div className="head">
        <div>
          <span className="eyebrow">BIDDER WORKSPACE · OVERVIEW</span>
          <h1>投标协同<em>工作台</em></h1>
          <p>聚焦本企业寻标、读标、协同编标、内审封标与资质预警；数据按企业信封密钥物理隔离。</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => navigate('/b/reader')}>上传解读招标文件</button>
          <button type="button" className="btn primary" onClick={() => navigate('/b/writer')}>进入标书编写</button>
        </div>
      </div>

      {data && (
        <>
          <div className="stats">
            <div className="stat"><span className="eyebrow">在编投标项目</span><b className="num">{data.metrics.activeBids}</b><span>全流程协同推进</span></div>
            <div className="stat"><span className="eyebrow">待内审章节</span><b className="num">{data.metrics.inReviewSections}</b><span>写-审-签闭环</span></div>
            <div className="stat"><span className="eyebrow">临期资质提醒</span><b className="num">{data.metrics.expiringCerts}</b><span>30–60 天内到期</span></div>
            <div className="stat"><span className="eyebrow">高匹配商机</span><b className="num">{data.metrics.matchedNotices}</b><span>千问语义+资质加权</span></div>
          </div>

          <div className="grid-2" style={{ marginTop: 28 }}>
            <section className="panel stack-md">
              <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                <div>
                  <span className="eyebrow">MY ASSIGNED SECTIONS</span>
                  <h3>标书协同章节待办</h3>
                </div>
                <button type="button" className="btn sm" onClick={() => navigate('/b/approval')}>审批签章</button>
              </div>
              <table className="tbl">
                <thead>
                  <tr><th>章节</th><th>责任人</th><th>状态</th></tr>
                </thead>
                <tbody>
                  {data.assignedSections.map((s: any) => (
                    <tr key={s.sectionId} onClick={() => navigate('/b/writer')} style={{ cursor: 'pointer' }}>
                      <td><strong>{s.code}</strong> {s.title}</td>
                      <td>{s.assigneeName}</td>
                      <td><Dot status={s.status === 'approved' ? 'ok' : s.status === 'in_review' ? 'warn' : 'ai'}>{s.status}</Dot></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="panel stack-md">
              <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                <div>
                  <span className="eyebrow">EXPIRING CERTS & TOP OPPORTUNITIES</span>
                  <h3>临期资质与今日推荐商机</h3>
                </div>
                <button type="button" className="btn sm" onClick={() => navigate('/b/radar')}>全部商机</button>
              </div>
              {data.expiringCerts.map((c: any) => (
                <div key={c.id} className="row-actions" style={{ justifyContent: 'space-between', borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
                  <span><strong>{c.name}</strong>（余 {c.daysRemaining} 天）</span>
                  <Seal variant="warn">临期</Seal>
                </div>
              ))}
              {data.topNotices.map((n: any) => (
                <div key={n.id} className="row-actions" style={{ justifyContent: 'space-between', borderBottom: '1px solid var(--line)', paddingBottom: 8 }}>
                  <div>
                    <div><strong>{n.title}</strong></div>
                    <div className="eyebrow">{n.tenderer} · {n.budgetWan} 万</div>
                  </div>
                  <Seal variant="ok">{n.matchScore}%</Seal>
                </div>
              ))}
            </section>
          </div>
        </>
      )}
    </WorkspaceShell>
  );
}

/* ===== 2. 商机雷达 /b/radar（静态 stamp-biao.svg，无金币/无金钱雨）===== */
export function BidderRadarPage() {
  const { showToast } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('全部');
  const [tab, setTab] = useState<'all' | 'strong' | 'fav'>('all');
  const [budgetRange, setBudgetRange] = useState<'all' | 'lt2000' | '2000to4000' | 'gt4000'>('all');
  const [scanTick, setScanTick] = useState(0);
  const [newKw, setNewKw] = useState('');
  const [detail, setDetail] = useState<any>(null);

  const load = async () => {
    const apiTab = tab === 'fav' ? 'fav' : 'all';
    const res = await apiFetch(
      `/b/radar/notices?q=${encodeURIComponent(q)}&region=${encodeURIComponent(region)}&tab=${apiTab}`
    );
    setData(res);
  };

  useEffect(() => {
    load();
  }, [region, tab]);

  const filteredNotices = (data?.notices ?? []).filter((n: any) => {
    if (tab === 'strong' && n.matchScore < 90) return false;
    if (budgetRange === 'lt2000' && n.budgetWan >= 2000) return false;
    if (budgetRange === '2000to4000' && (n.budgetWan < 2000 || n.budgetWan > 4000)) return false;
    if (budgetRange === 'gt4000' && n.budgetWan <= 4000) return false;
    return true;
  });

  const toggleFav = async (id: string) => {
    await apiFetch(`/b/radar/notices/${id}/favorite`, { method: 'POST', body: '{}' });
    load();
  };

  const addKeyword = async () => {
    if (!newKw.trim() || !data) return;
    const next = Array.from(new Set([...data.keywords, newKw.trim()]));
    await apiFetch('/b/radar/keywords', { method: 'PUT', body: JSON.stringify({ keywords: next }) });
    setNewKw('');
    showToast('订阅关键词已保存');
    load();
  };

  return (
    <WorkspaceShell ws="bidder">
      <section className="hero">
        <div className="copy">
          <span className="eyebrow">01 — TODAY&apos;S OPPORTUNITIES</span>
          <h1>
            今日为您匹配 <em>{data?.notices.length ?? 0}</em> 则商机
          </h1>
          <p>
            基于贵司 {data?.validCertCount ?? 0} 项有效资质与 {data?.keywords?.length ?? 0} 个订阅关键词，由通义千问执行可解释语义加权匹配。
          </p>
          <div className="row-actions">
            <button type="button" className="btn primary" onClick={() => navigate('/b/reader')}>立即解读主项目</button>
            <button type="button" className="btn" onClick={() => navigate('/b/knowledge')}>核查临期资质（{data?.expiringCertCount ?? 0} 项）</button>
          </div>
        </div>
        <img className="obj flat" src={stampBiaoUrl} alt="标" width={160} style={{ right: 48, top: 28 }} />
      </section>

      <div className="stats">
        <div className="stat"><span className="eyebrow">匹配公告数</span><b className="num">{filteredNotices.length}</b><span>实时筛选结果</span></div>
        <div className="stat"><span className="eyebrow">有效核心资质</span><b className="num">{data?.validCertCount ?? 0}</b><span>自动参与资质命中</span></div>
        <div className="stat"><span className="eyebrow">资质临期提醒</span><b className="num">{data?.expiringCertCount ?? 0}</b><span>30–60 天内到期</span></div>
        <div className="stat"><span className="eyebrow">订阅关键词</span><b className="num">{data?.keywords?.length ?? 0}</b><span>持久化至企业库</span></div>
      </div>

      {/* 恢复 v0.2 双栏核心分析区：30 天招采趋势折线柱状图 + 行业分布与订阅扫描面板 */}
      <div className="radar-twin">
        <TrendChart />
        <div className="panel radar-scan-panel">
          {scanTick > 0 && <div key={scanTick} className="scan-sweep" aria-hidden="true" />}
          <div className="stack-md">
            <div className="row-actions" style={{ justifyContent: 'space-between' }}>
              <div>
                <div className="eyebrow">Industry Share · 行业分布</div>
                <h3 style={{ marginTop: 4 }}>高匹配商机赛道权重</h3>
              </div>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  setScanTick((t) => t + 1);
                  load();
                  showToast('已完成最新全网公告重扫');
                }}
              >
                重新扫描
              </button>
            </div>
            <div className="stack-sm">
              {INDUSTRY_DISTRIBUTION.map((item) => (
                <div key={item.name} className="stack-sm" style={{ gap: 4 }}>
                  <div className="row-actions" style={{ justifyContent: 'space-between', fontSize: 13 }}>
                    <span>{item.name}</span>
                    <span className="num">{item.share}%</span>
                  </div>
                  <div className="bar">
                    <i style={{ width: `${item.share}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="stack-sm" style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
            <span className="eyebrow">Subscribed Keywords · 企业订阅词</span>
            <div className="row-actions" style={{ flexWrap: 'wrap', gap: 6 }}>
              {(data?.keywords ?? []).map((kw: string) => (
                <span key={kw} className="seal quiet">{kw}</span>
              ))}
            </div>
            <div className="row-actions">
              <input
                placeholder="新增关键词"
                value={newKw}
                onChange={(e) => setNewKw(e.target.value)}
                style={{ flex: 1, padding: '6px 10px', border: '1px solid var(--field-line)', background: 'var(--field-bg)' }}
              />
              <button type="button" className="btn sm" onClick={addKeyword}>订阅</button>
            </div>
          </div>
        </div>
      </div>

      <div className="radar-toolbar">
        <div className="row-actions">
          <input
            placeholder="搜索项目名称 / 招标人 / 编号"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ padding: '10px 12px', border: '1px solid var(--field-line)', background: 'var(--field-bg)', minWidth: 240 }}
          />
          <button type="button" className="btn sm" onClick={load}>检索</button>
        </div>
        <div className="row-actions" style={{ flexWrap: 'wrap' }}>
          {['全部', '华东', '华北', '华南', '全国'].map((r) => (
            <button key={r} type="button" className="chip" aria-pressed={region === r} onClick={() => setRegion(r)}>{r}</button>
          ))}
          {(
            [
              { key: 'all', label: '全部预算' },
              { key: 'lt2000', label: '<2000万' },
              { key: '2000to4000', label: '2000-4000万' },
              { key: 'gt4000', label: '>4000万' },
            ] as const
          ).map((b) => (
            <button key={b.key} type="button" className="chip" aria-pressed={budgetRange === b.key} onClick={() => setBudgetRange(b.key)}>
              {b.label}
            </button>
          ))}
        </div>
        <div className="row-actions">
          <button type="button" className="chip" aria-pressed={tab === 'all'} onClick={() => setTab('all')}>全部</button>
          <button type="button" className="chip" aria-pressed={tab === 'strong'} onClick={() => setTab('strong')}>高匹配 ≥90%</button>
          <button type="button" className="chip" aria-pressed={tab === 'fav'} onClick={() => setTab('fav')}>已收藏</button>
        </div>
      </div>

      <div className="ledger">
        {filteredNotices.map((n: any) => (
          <div key={n.id} className="row radar-row" onClick={() => setDetail(n)}>
            <span className="idx mono">{n.code}</span>
            <div>
              <div className="ttl">{n.title}</div>
              <div className="meta">{n.tenderer} · {n.city} · 截止 {n.deadline}</div>
            </div>
            <div className="match-wrap">
              <Seal variant="ok">匹配 {n.matchScore}%</Seal>
              <div className="popover match-popover">
                <div className="eyebrow">可解释匹配公式</div>
                <div className="mono">{n.formulaNote}</div>
              </div>
            </div>
            <div className="amt num">{n.budgetWan} 万</div>
            <div><Dot status={n.riskCount > 0 ? 'warn' : 'ok'}>风险 {n.riskCount}</Dot></div>
            <button
              type="button"
              className="btn sm"
              onClick={(e) => {
                e.stopPropagation();
                toggleFav(n.id);
              }}
            >
              {n.isFavorited ? '已收藏' : '收藏'}
            </button>
          </div>
        ))}
      </div>

      <Drawer open={Boolean(detail)} eyebrow={detail?.code} title={detail?.title ?? ''} onClose={() => setDetail(null)}>
        {detail && (
          <div className="stack-md">
            <p>{detail.summary}</p>
            <div className="panel stack-sm">
              <span className="eyebrow">匹配度公式分解</span>
              <div className="mono">{detail.formulaNote}</div>
              <ul>{detail.matchReasons.map((r: string) => <li key={r}>{r}</li>)}</ul>
            </div>
            <div className="mono">联系方式：{detail.contact}</div>
            <button type="button" className="btn primary" onClick={() => navigate('/b/reader')}>进入 AI 招标解读</button>
          </div>
        )}
      </Drawer>
    </WorkspaceShell>
  );
}

/* ===== 3. 招标解读 /b/reader（真实上传 PDF/DOCX/TXT + AI-1/AI-2 RAG 流式追问）===== */
export function BidderReaderPage() {
  const { showToast } = useAuth();
  const [docs, setDocs] = useState<any[]>([]);
  const [activeDocIdx, setActiveDocIdx] = useState(0);
  const [activePage, setActivePage] = useState(12);
  const [activeAnchor, setActiveAnchor] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [aiMeta, setAiMeta] = useState<StreamDoneMeta | null>(null);
  const [uploading, setUploading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const load = async () => {
    const res = await apiFetch<{ docs: any[] }>('/b/tender-docs');
    setDocs(res.docs);
    const first = res.docs[0];
    if (first?.pageTexts?.[0]) setActivePage(first.pageTexts[0].pageNumber);
  };

  useEffect(() => {
    load();
  }, []);

  const doc = docs[activeDocIdx];

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await apiFetch<{ doc: any; aiMeta: StreamDoneMeta }>('/b/tender-docs', {
        method: 'POST',
        body: fd,
      });
      setDocs((prev) => [res.doc, ...prev]);
      setActiveDocIdx(0);
      setActivePage(res.doc.pageTexts?.[0]?.pageNumber ?? 1);
      setAiMeta(res.aiMeta);
      showToast(`已真实解析《${res.doc.fileName}》（${res.doc.pages} 页）`);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : '上传解析失败');
    } finally {
      setUploading(false);
    }
  };

  const askRag = async (qText = question) => {
    if (!doc || !qText.trim()) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStreaming(true);
    setAnswer('');
    setAiMeta(null);
    try {
      await streamPost(
        `/b/tender-docs/${doc.id}/ask`,
        { question: qText },
        (delta) => setAnswer((prev) => prev + delta),
        (meta) => {
          setAiMeta(meta);
          const firstCite = meta.citations?.[0];
          if (firstCite) {
            setActivePage(firstCite.page);
            if (firstCite.anchor) setActiveAnchor(firstCite.anchor);
          }
        },
        ctrl.signal
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        showToast(err instanceof Error ? err.message : '追问失败');
      }
    } finally {
      setStreaming(false);
    }
  };

  return (
    <WorkspaceShell ws="bidder">
      <div className="head">
        <div>
          <span className="eyebrow">AI-1 / AI-2 · TENDER DOCUMENT ANALYSIS</span>
          <h1>招标文件 <em>AI 解读</em></h1>
          <p>支持上传真实 PDF / DOCX / TXT 招标文件，自动抽取废标红线、资格条件与评分表，并支持流式 RAG 溯源追问。</p>
        </div>
        <div className="head-actions">
          <label className="btn primary">
            {uploading ? '正在解析...' : '上传真实招标文件'}
            <input type="file" accept=".pdf,.docx,.txt,.md" hidden onChange={handleUpload} />
          </label>
        </div>
      </div>

      {docs.length > 1 && (
        <div className="row-actions" style={{ margin: '16px 0' }}>
          {docs.map((d, idx) => (
            <button key={d.id} type="button" className="chip" aria-pressed={idx === activeDocIdx} onClick={() => { setActiveDocIdx(idx); setActivePage(d.pageTexts?.[0]?.pageNumber ?? 1); }}>
              {d.fileName} ({d.pages}P)
            </button>
          ))}
        </div>
      )}

      {doc && (
        <div style={{ marginTop: 20 }}>
          <DocReader
            title={`${doc.fileName} · ${doc.pages} 页 · SHA256 ${doc.sha256.slice(0, 10)}`}
            pages={doc.pageTexts}
            activePage={activePage}
            onPageChange={setActivePage}
            activeAnchorId={activeAnchor}
            rightPanel={
              <div className="stack-md">
                <div className="panel stack-sm">
                  <span className="eyebrow">AI 研判结论</span>
                  <p>{doc.analysis.profile.aiVerdict}</p>
                  <div className="mono">
                    最高限价：{doc.analysis.profile.ceilingPrice} · 工期：{doc.analysis.profile.duration} · 质保：{doc.analysis.profile.warranty}
                  </div>
                </div>

                <div className="stack-sm">
                  <span className="eyebrow">红线、资格与评分要点（点击定位原文页码）</span>
                  {doc.analysis.clauses.map((cl: any) => (
                    <div
                      key={cl.id}
                      className={`reader-clause ${cl.category === 'redline' ? 'is-redline' : ''} ${activeAnchor === cl.anchorId ? 'is-selected' : ''}`}
                      onClick={() => {
                        setActivePage(cl.pageNumber);
                        setActiveAnchor(cl.anchorId);
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                        <strong>{cl.title}</strong>
                        <div className="row-actions">
                          <Seal variant={cl.category === 'redline' ? 'default' : 'quiet'}>{cl.tag} · P.{cl.pageNumber}</Seal>
                          <button
                            type="button"
                            className="btn sm"
                            onClick={async (e) => {
                              e.stopPropagation();
                              await apiFetch(`/b/tender-docs/${doc.id}/clauses/${cl.id}/ack`, { method: 'POST', body: '{}' });
                              load();
                            }}
                          >
                            {cl.acknowledged ? '已核对 ✓' : '标记核对'}
                          </button>
                        </div>
                      </div>
                      <p style={{ marginTop: 6 }}>{cl.summary}</p>
                    </div>
                  ))}
                </div>

                <div className="ai-box stack-sm">
                  <div className="ai-box-head">
                    <strong>向招标文件 RAG 追问</strong>
                    <AiTagBar meta={aiMeta} streaming={streaming} />
                  </div>
                  <div className="row-actions">
                    <input
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                      placeholder="例如：本项目质保期和保证金有什么废标红线？"
                      style={{ flex: 1, padding: '10px 12px', border: '1px solid var(--field-line)', background: 'var(--field-bg)' }}
                    />
                    {streaming ? (
                      <button type="button" className="btn danger sm" onClick={() => abortRef.current?.abort()}>停止</button>
                    ) : (
                      <button type="button" className="btn primary sm" onClick={() => askRag()}>追问</button>
                    )}
                  </div>
                  {answer && (
                    <div className={`ai ${streaming ? 'streaming' : ''}`} style={{ whiteSpace: 'pre-wrap' }}>
                      {answer}
                    </div>
                  )}
                </div>
              </div>
            }
          />
        </div>
      )}
    </WorkspaceShell>
  );
}

/* ===== 4. 标书编写 /b/writer（协同分工 + AI-3 流式生成/改写 + 真实 .docx 导出）===== */
export function BidderWriterPage() {
  const { showToast, activeWorkspace } = useAuth();
  const [bid, setBid] = useState<any>(null);
  const [activeSecId, setActiveSecId] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamOut, setStreamOut] = useState('');
  const [aiMeta, setAiMeta] = useState<StreamDoneMeta | null>(null);
  const [instruction, setInstruction] = useState('');
  const [diagramVariant, setDiagramVariant] = useState<'none' | 'traffic-arch' | 'dual-active'>('traffic-arch');
  const [deviationOpen, setDeviationOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const load = async () => {
    const res = await apiFetch<{ bids: any[] }>('/b/bids');
    const first = res.bids[0];
    setBid(first);
    if (first && !activeSecId) setActiveSecId(first.sections[0]?.id ?? '');
  };

  useEffect(() => {
    load();
  }, []);

  const sec = bid?.sections.find((s: any) => s.id === activeSecId) ?? bid?.sections[0];

  const saveSection = async (nextParagraphs: any[]) => {
    if (!bid || !sec) return;
    await apiFetch(`/b/bids/${bid.id}/sections/${sec.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ paragraphs: nextParagraphs }),
    });
    showToast(`章节 ${sec.code} 已保存至数据库（版本递增）`);
    load();
  };

  const runAiGenerate = async () => {
    if (!bid || !sec) return;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStreaming(true);
    setStreamOut('');
    setAiMeta(null);
    let acc = '';
    try {
      await streamPost(
        `/b/bids/${bid.id}/sections/${sec.id}/ai-generate`,
        { instruction },
        (d) => {
          acc += d;
          setStreamOut(acc);
        },
        (meta) => setAiMeta(meta),
        ctrl.signal
      );
    } finally {
      setStreaming(false);
    }
  };

  const rewritePara = async (text: string, mode: 'expand' | 'formal' | 'quantify' | 'align') => {
    if (!bid) return;
    setStreaming(true);
    setStreamOut('');
    setAiMeta(null);
    let acc = '';
    try {
      await streamPost(
        `/b/bids/${bid.id}/paragraph-rewrite`,
        { text, mode },
        (d) => {
          acc += d;
          setStreamOut(acc);
        },
        (meta) => setAiMeta(meta)
      );
    } finally {
      setStreaming(false);
    }
  };

  const insertGenerated = async () => {
    if (!sec || !streamOut.trim()) return;
    const next = [
      ...sec.paragraphs,
      {
        id: `bp_${Date.now()}`,
        heading: 'AI 辅助生成响应段',
        text: streamOut.trim(),
        isAiGenerated: true,
        sourceLabel: '通义千问',
        maskedCount: aiMeta?.masked ?? 0,
      },
    ];
    await saveSection(next);
    setStreamOut('');
  };

  const exportDocx = async () => {
    if (!bid) return;
    const blob = await apiFetch<Blob>(`/b/bids/${bid.id}/export-docx`, { method: 'POST', body: '{}' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bid.code}-投标文件.docx`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('真实 .docx 投标文件已导出（含防泄密页眉水印）');
  };

  return (
    <WorkspaceShell ws="bidder">
      <div className="head">
        <div>
          <span className="eyebrow">AI-3 · COLLABORATIVE BID WRITER</span>
          <h1>AI <em>标书编写</em>工作台</h1>
          <p>{bid?.title} · 章节责任人分工、通义千问流式生成/润色与真实 .docx 导出。</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => setDeviationOpen(true)}>偏离响应表</button>
          <button type="button" className="btn" onClick={() => setExportOpen(true)}>排版预览</button>
          <button type="button" className="btn" onClick={() => window.print()}>打印 / PDF</button>
          <button type="button" className="btn primary" onClick={exportDocx}>下载真实 .docx</button>
        </div>
      </div>

      {bid && sec && (
        <div className="cols-3" style={{ marginTop: 22 }}>
          <div className="desk stack-sm">
            <span className="eyebrow">大纲与章节责任人</span>
            {bid.sections.map((s: any) => (
              <button
                key={s.id}
                type="button"
                className={`type-card ${s.id === sec.id ? 'selected' : ''}`}
                onClick={() => setActiveSecId(s.id)}
              >
                <div><strong>{s.code} {s.title}</strong></div>
                <div className="eyebrow" style={{ marginTop: 6 }}>
                  {s.linkedScore} 分 · {s.assigneeName} · v{s.version} · {s.status}
                </div>
              </button>
            ))}
          </div>

          <div className="desk stack-md">
            <div className="row-actions" style={{ justifyContent: 'space-between' }}>
              <div>
                <span className="eyebrow">SECTION {sec.code} · v{sec.version}</span>
                <h3>{sec.title}</h3>
              </div>
              <Seal variant={sec.status === 'approved' ? 'ok' : 'quiet'}>{sec.assigneeName}</Seal>
            </div>

            {sec.paragraphs.map((p: any, idx: number) => (
              <div key={p.id} className="panel stack-sm">
                <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                  <strong>{p.heading || `第 ${idx + 1} 段`}</strong>
                  <div className="row-actions">
                    {p.isAiGenerated && <Seal variant="ai" />}
                    <button type="button" className="btn sm" onClick={() => rewritePara(p.text, 'quantify')}>量化增强</button>
                    <button type="button" className="btn sm" onClick={() => rewritePara(p.text, 'formal')}>公文润色</button>
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={p.text}
                  onChange={(e) => {
                    const cloned = sec.paragraphs.map((item: any, i: number) =>
                      i === idx ? { ...item, text: e.target.value } : item
                    );
                    setBid({
                      ...bid,
                      sections: bid.sections.map((s: any) => (s.id === sec.id ? { ...s, paragraphs: cloned } : s)),
                    });
                  }}
                  style={{ width: '100%', padding: 10, border: '1px solid var(--line)', background: 'var(--field-bg)', fontFamily: 'var(--f-body)', lineHeight: 1.7 }}
                />
              </div>
            ))}

            <div className="row-actions" style={{ flexWrap: 'wrap' }}>
              <button type="button" className="btn primary sm" onClick={() => saveSection(sec.paragraphs)}>
                保存当前章节修订
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={diagramVariant === 'traffic-arch'}
                onClick={() => setDiagramVariant(diagramVariant === 'traffic-arch' ? 'none' : 'traffic-arch')}
              >
                系统架构图 FIG 4.1
              </button>
              <button
                type="button"
                className="chip"
                aria-pressed={diagramVariant === 'dual-active'}
                onClick={() => setDiagramVariant(diagramVariant === 'dual-active' ? 'none' : 'dual-active')}
              >
                双活容灾拓扑 FIG 4.2
              </button>
            </div>

            {diagramVariant !== 'none' && <ArchDiagramSvg variant={diagramVariant} />}
          </div>

          <div className="desk stack-md">
            <div className="ai-box stack-sm">
              <div className="ai-box-head">
                <strong>千问 AI 方案助手</strong>
                <AiTagBar meta={aiMeta} streaming={streaming} />
              </div>
              <textarea
                rows={3}
                placeholder="输入补充生成要求（如：强化同城双活 RTO/RPO 指标与信创适配）"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                style={{ width: '100%', padding: 10, border: '1px solid var(--field-line)', background: 'var(--field-bg)' }}
              />
              <div className="row-actions">
                <button type="button" className="btn primary sm" disabled={streaming} onClick={runAiGenerate}>
                  AI 生成本节方案
                </button>
                {streaming && (
                  <button type="button" className="btn danger sm" onClick={() => abortRef.current?.abort()}>停止</button>
                )}
              </div>
              {streamOut && (
                <>
                  <div className={`ai ${streaming ? 'streaming' : ''}`} style={{ whiteSpace: 'pre-wrap' }}>
                    {streamOut}
                  </div>
                  {!streaming && (
                    <button type="button" className="btn sm" onClick={insertGenerated}>采纳插入正文</button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {bid && sec && (
        <>
          <DeviationDrawer
            open={deviationOpen}
            onClose={() => setDeviationOpen(false)}
            rows={DEFAULT_DEVIATION_ROWS}
            activeNodeTitle={`${sec.code} ${sec.title}`}
            onInsertToChapter={async () => {
              const summaryText = DEFAULT_DEVIATION_ROWS.map(
                (r) => `[${r.clauseNo} ${r.type}·${r.deviation}] ${r.requirement} -> ${r.response}`
              ).join('\n');
              await saveSection([
                ...sec.paragraphs,
                {
                  id: `bp_dev_${Date.now()}`,
                  heading: '《技术 / 商务条款偏离响应表》（摘要）',
                  text: summaryText,
                  isAiGenerated: true,
                  sourceLabel: '偏离表生成',
                },
              ]);
              setDeviationOpen(false);
            }}
          />

          <ExportPreviewDrawer
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            projectTitle={bid.title}
            projectCode={bid.code}
            tenderer="XX市交通运输局"
            orgName={activeWorkspace?.orgName ?? '华信智联科技有限公司'}
            outlineNodes={bid.sections}
            deviationRows={DEFAULT_DEVIATION_ROWS}
            totalWordCount={bid.sections.reduce(
              (acc: number, s: any) =>
                acc + s.paragraphs.reduce((ps: number, p: any) => ps + String(p.text || '').length, 0),
              0
            ) + 12800}
            onExportDocx={() => {
              setExportOpen(false);
              exportDocx();
            }}
            onPrintPdf={() => {
              setExportOpen(false);
              window.print();
            }}
          />
        </>
      )}
    </WorkspaceShell>
  );
}

/* ===== 5. 审批签章与时间锁封标 /b/approval ===== */
export function BidderApprovalPage() {
  const { showToast } = useAuth();
  const [bid, setBid] = useState<any>(null);
  const [commentBySec, setCommentBySec] = useState<Record<string, string>>({});
  const [timelockMsg, setTimelockMsg] = useState('');

  const load = async () => {
    const res = await apiFetch<{ bids: any[] }>('/b/bids');
    setBid(res.bids[0]);
  };

  useEffect(() => {
    load();
  }, []);

  const act = async (secId: string, action: 'approve' | 'reject' | 'comment') => {
    if (!bid) return;
    await apiFetch(`/b/bids/${bid.id}/sections/${secId}/review-action`, {
      method: 'POST',
      body: JSON.stringify({ action, comment: commentBySec[secId] || '' }),
    });
    setCommentBySec((m) => ({ ...m, [secId]: '' }));
    showToast(action === 'approve' ? '章节审批已通过' : action === 'reject' ? '已退回编写员修改' : '批注已添加');
    load();
  };

  const sealBid = async () => {
    if (!bid) return;
    await apiFetch(`/b/bids/${bid.id}/seal`, { method: 'POST', body: '{}' });
    showToast('已执行 HKDF 时间锁加密封标，开标前任何人不可解密');
    load();
  };

  const testDecrypt = async () => {
    if (!bid) return;
    try {
      const res = await apiFetch<any>(`/b/bids/${bid.id}/decrypt-preview`, { method: 'POST', body: '{}' });
      setTimelockMsg(`开标时间已到，成功解密报价：${res.decrypted?.quoteWan} 万元`);
    } catch (err) {
      setTimelockMsg(err instanceof ApiError ? `[HTTP ${err.status} ${err.code}] ${err.message}` : '解密被拒');
    }
  };

  return (
    <WorkspaceShell ws="bidder">
      <div className="head">
        <div>
          <span className="eyebrow">APPROVAL & TIMELOCK SEAL</span>
          <h1>内部审批与<em>时间锁封标</em></h1>
          <p>写-审-签企业内办公协同闭环；确认封标后报价字段以 HKDF 时间锁密钥加密，开标前服务端拒绝派生。</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={testDecrypt}>测试开标前解密（验证 423）</button>
          <button type="button" className="btn primary" onClick={sealBid}>确认签章封标</button>
        </div>
      </div>

      {timelockMsg && (
        <div className="panel" style={{ marginTop: 18, borderLeft: '3px solid var(--seal)' }}>
          <strong className="mono">{timelockMsg}</strong>
        </div>
      )}

      {bid?.sealedAt && (
        <div className="focus-banner" style={{ marginTop: 18 }}>
          <div>
            <span className="eyebrow">BID SEALED · TIMELOCK ACTIVE</span>
            <h3>已封标 · 开标时间 {bid.openingAt.slice(0, 16).replace('T', ' ')} 前任何人（含平台）不可解密</h3>
            <div className="mono">SM3 封标摘要：{bid.sealDigest}</div>
          </div>
          <img src={fengtiaoUrl} alt="已封标" width={200} />
        </div>
      )}

      <div className="stack-md" style={{ marginTop: 24 }}>
        {(bid?.sections ?? []).map((s: any) => (
          <div key={s.id} className="panel stack-sm">
            <div className="row-actions" style={{ justifyContent: 'space-between' }}>
              <div>
                <strong>{s.code} {s.title}</strong> · 责任人 {s.assigneeName} · v{s.version}
              </div>
              <Seal variant={s.status === 'approved' ? 'ok' : 'warn'}>{s.status}</Seal>
            </div>
            {(s.reviewComments ?? []).map((c: any) => (
              <div key={c.id} className="meta">[{c.createdAt}] {c.author}：{c.text}</div>
            ))}
            <div className="row-actions">
              <input
                placeholder="输入内审意见或修订批注"
                value={commentBySec[s.id] ?? ''}
                onChange={(e) => setCommentBySec({ ...commentBySec, [s.id]: e.target.value })}
                style={{ flex: 1, padding: '8px 10px', border: '1px solid var(--field-line)', background: 'var(--field-bg)' }}
              />
              <button type="button" className="btn sm" onClick={() => act(s.id, 'comment')}>批注</button>
              <button type="button" className="btn danger sm" onClick={() => act(s.id, 'reject')}>退回修改</button>
              <button type="button" className="btn primary sm" onClick={() => act(s.id, 'approve')}>审批通过</button>
            </div>
          </div>
        ))}
      </div>
    </WorkspaceShell>
  );
}

/* ===== 6. 标前体检 /b/check（仅模式一 21 项自查；防串标已隔离迁往招采端）===== */
export function BidderCheckPage() {
  const { showToast } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [aiSummary, setAiSummary] = useState('');
  const [aiMeta, setAiMeta] = useState<StreamDoneMeta | null>(null);
  const [ruleFilter, setRuleFilter] = useState<'all' | 'risk'>('all');
  const [focusedRuleId, setFocusedRuleId] = useState<string | null>(null);
  const [scanStep, setScanStep] = useState(21);
  const [scanning, setScanning] = useState(false);

  const load = async () => {
    const res = await apiFetch('/b/check');
    setData(res);
  };

  useEffect(() => {
    load();
  }, []);

  const runCheck = async () => {
    if (scanning) return;
    setScanning(true);
    setScanStep(0);
    let cur = 0;
    const timer = window.setInterval(() => {
      cur += 1;
      setScanStep(cur);
      if (cur >= 21) {
        window.clearInterval(timer);
        setScanning(false);
      }
    }, 55);
    const res = await apiFetch<any>('/b/check/run', { method: 'POST', body: '{}' });
    setAiSummary(res.aiSummary);
    setAiMeta(res.aiMeta);
    setData((prev: any) => (prev ? { ...prev, score: res.score, rules: res.rules } : res));
    showToast('21 项标前体检 + 通义千问语义核查完成');
  };

  const fixRule = async (ruleId: string) => {
    await apiFetch(`/b/check/fix/${ruleId}`, { method: 'POST', body: '{}' });
    showToast('已一键修复该合规风险项');
    load();
  };

  const rules: any[] = data?.rules ?? [];
  const riskCount = rules.filter((r) => r.status === 'risk').length;
  const warnCount = rules.filter((r) => r.status === 'warn').length;
  const allFatalCleared = rules.length > 0 && riskCount === 0 && !scanning;
  const dims = ['废标红线', '资质签章', '报价校验', '工期质保'] as const;
  const visibleRules =
    ruleFilter === 'all'
      ? rules
      : rules.filter((r) => r.status === 'risk' || r.status === 'warn' || r.status === 'fixed');

  return (
    <WorkspaceShell ws="bidder">
      <div className="head">
        <div>
          <span className="eyebrow">AI-4 · 21-RULE PRE-BID SELF-CHECK</span>
          <h1>标前<em>合规体检</em></h1>
          <p>依据废标红线、资质签章、报价大小写与工期质保 21 项规则自检；他企串标分析按法规已物理隔离至招采端。</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => navigate('/b/approval')}>前往审批封标</button>
          <button type="button" className="btn primary" disabled={scanning} onClick={runCheck}>
            {scanning ? `逐项落墨扫描中 (${scanStep}/21)…` : '重新全量扫描 + AI 复核'}
          </button>
        </div>
      </div>

      {data && (
        <>
          <div className="panel compliance-hero" style={{ marginTop: 22 }}>
            <div style={{ borderRight: '1px solid var(--line)', paddingRight: 'var(--s4)' }}>
              <span className="eyebrow">COMPLIANCE HEALTH · 综合合规健康度</span>
              <div className={`gauge num ${data.score < 90 ? 'danger' : ''}`} style={{ marginTop: 10 }}>
                {data.score}<small>/ 100</small>
              </div>
              <p className="meta" style={{ marginTop: 10 }}>
                {riskCount > 0
                  ? `检出 ${riskCount} 项废标红线与 ${warnCount} 项待补充材料，修正后方可落印封标。`
                  : warnCount > 0
                    ? `废标红线已全部清零！剩余 ${warnCount} 项待核验材料可同步完善。`
                    : '全部 21 项规则检验通过，已加盖合规专用章。'}
              </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
              <div className="stack-sm">
                <span className="eyebrow">21-Rule Ink Matrix · 3×7 落墨方阵（点击定位）</span>
                <div className="matrix-21" role="grid" aria-label="21 项合规方阵">
                  {rules.map((r: any, idx: number) => {
                    const lit = idx < scanStep;
                    const cls = !lit ? '' : r.status === 'fixed' ? 'ok' : r.status;
                    return (
                      <i
                        key={r.id}
                        className={cls}
                        title={`#${String(r.index).padStart(2, '0')} ${r.title}`}
                        style={{
                          cursor: 'pointer',
                          outline: focusedRuleId === r.id ? '2px solid var(--seal)' : undefined,
                        }}
                        onClick={() => {
                          setFocusedRuleId(r.id);
                          if (r.status === 'ok') setRuleFilter('all');
                        }}
                      />
                    );
                  })}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(150px, 1fr))', gap: '8px 18px', marginTop: 8 }}>
                  {dims.map((dim) => {
                    const sub = rules.filter((r) => r.dimension === dim);
                    const rc = sub.filter((r) => r.status === 'risk').length;
                    const wc = sub.filter((r) => r.status === 'warn').length;
                    const st = rc > 0 ? 'danger' : wc > 0 ? 'warn' : 'ok';
                    const lbl = rc > 0 ? `${rc} 项未通过` : wc > 0 ? `${wc} 项待补充` : '全部通过';
                    return (
                      <Dot key={dim} status={st}>
                        <strong>{dim}</strong> · {lbl}
                      </Dot>
                    );
                  })}
                </div>
              </div>

              <div style={{ width: 176, height: 176, display: 'grid', placeItems: 'center' }}>
                {allFatalCleared ? (
                  <img
                    key={`seal-${riskCount}-${warnCount}`}
                    src={officialSealUrl}
                    alt="合规专用章"
                    className="obj flat"
                    style={{ position: 'static', width: 172, height: 172 }}
                  />
                ) : (
                  <div
                    style={{
                      width: 162,
                      height: 162,
                      border: '1px dashed var(--line-strong)',
                      display: 'grid',
                      placeItems: 'center',
                      textAlign: 'center',
                      padding: 14,
                      color: 'var(--ink-3)',
                      fontSize: 12,
                    }}
                  >
                    <div>
                      <div className="eyebrow">PENDING SEAL</div>
                      <div style={{ marginTop: 6 }}>修复废标红线后自动加盖合规专用章</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {aiSummary && (
            <div className="ai-box" style={{ marginTop: 18 }}>
              <div className="ai-box-head">
                <strong>千问语义体检总评</strong>
                <AiTagBar meta={aiMeta} />
              </div>
              <p>{aiSummary}</p>
            </div>
          )}

          <div className="row-actions" style={{ justifyContent: 'space-between', marginTop: 22 }}>
            <span className="eyebrow">Compliance Rules Ledger · 21 项规则明细</span>
            <div className="row-actions">
              <button type="button" className="chip" aria-pressed={ruleFilter === 'risk'} onClick={() => setRuleFilter('risk')}>
                仅看风险与修复项
              </button>
              <button type="button" className="chip" aria-pressed={ruleFilter === 'all'} onClick={() => setRuleFilter('all')}>
                全部 21 项
              </button>
            </div>
          </div>

          <table className="tbl" style={{ marginTop: 10 }}>
            <thead>
              <tr><th>#</th><th>维度</th><th>检查项与 AI 诊断</th><th>状态</th><th className="r">操作</th></tr>
            </thead>
            <tbody>
              {visibleRules.map((r: any) => (
                <tr
                  key={r.id}
                  className={r.status === 'risk' ? 'risk' : r.status === 'fixed' ? 'fixed' : ''}
                  style={focusedRuleId === r.id ? { background: 'var(--paper-2)' } : undefined}
                >
                  <td className="mono">{String(r.index).padStart(2, '0')}</td>
                  <td>{r.dimension}</td>
                  <td>
                    <div><strong>{r.title}</strong></div>
                    {r.diagnosis && <div className="meta">{r.diagnosis}</div>}
                  </td>
                  <td>
                    {r.status === 'risk' && <Seal>废标红线</Seal>}
                    {r.status === 'warn' && <Seal variant="warn">待补充</Seal>}
                    {r.status === 'fixed' && <Seal variant="ok">已修复</Seal>}
                    {r.status === 'ok' && <Dot status="ok">通过</Dot>}
                  </td>
                  <td className="r">
                    {(r.status === 'risk' || r.status === 'warn') && (
                      <button type="button" className="btn primary sm" onClick={() => fixRule(r.id)}>
                        {r.fixActionLabel || '一键修复'}
                      </button>
                    )}
                    {r.status === 'fixed' && (
                      <span className="num" style={{ fontSize: 12, color: 'var(--ok)' }}>健康度 +{r.scoreImpact} 分</span>
                    )}
                    {r.status === 'ok' && (
                      <span className="mono" style={{ fontSize: 12, color: 'var(--ink-3)' }}>已核验</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </WorkspaceShell>
  );
}

/* ===== 7. 资质与知识库 /b/knowledge（AI-5 OCR + RAG 检索）===== */
export function BidderKnowledgePage() {
  const { showToast } = useAuth();
  const [certs, setCerts] = useState<any[]>([]);
  const [chunks, setChunks] = useState<any[]>([]);
  const [query, setQuery] = useState('');

  const load = async () => {
    const res = await apiFetch<{ certs: any[]; chunks: any[] }>('/b/knowledge');
    setCerts(res.certs);
    setChunks(res.chunks);
  };

  useEffect(() => {
    load();
  }, []);

  const searchRag = async () => {
    const res = await apiFetch<{ results: any[] }>('/b/knowledge/search', {
      method: 'POST',
      body: JSON.stringify({ query }),
    });
    setChunks(res.results);
  };

  const ocrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    const res = await apiFetch<{ cert: any; model: string }>('/b/certs/ocr', {
      method: 'POST',
      body: JSON.stringify({ fileName: f?.name || '高新技术企业证书.png' }),
    });
    showToast(`千问 OCR（${res.model}）已识别入库：${res.cert.name}`);
    load();
  };

  return (
    <WorkspaceShell ws="bidder">
      <div className="head">
        <div>
          <span className="eyebrow">AI-5 · CERTIFICATES & ENTERPRISE RAG</span>
          <h1>企业资质与<em>知识库</em></h1>
          <p>通义千问 VL OCR 识别证书字段自动预警到期；企业私有方案切片供编标 RAG 检索。</p>
        </div>
        <label className="btn primary">
          OCR 上传识别新资质
          <input type="file" hidden onChange={ocrUpload} />
        </label>
      </div>

      <div className="cert-grid">
        {certs.map((c) => (
          <div key={c.id} className="cert">
            <span className="eyebrow">{c.category}</span>
            <h3 style={{ margin: '8px 0' }}>{c.name}</h3>
            <div className="mono">{c.certNo}</div>
            <div className="meta" style={{ marginTop: 6 }}>{c.issuer} · 有效期至 {c.validUntil}</div>
            <div className="meta" style={{ marginTop: 6 }}>{c.scope}</div>
            <Seal variant={c.status === 'valid' ? 'ok' : 'warn'}>
              {c.status === 'valid' ? '有效' : `余 ${c.daysRemaining} 天`}
            </Seal>
          </div>
        ))}
      </div>

      <section className="panel stack-md" style={{ marginTop: 28 }}>
        <div className="row-actions" style={{ justifyContent: 'space-between' }}>
          <div>
            <span className="eyebrow">RAG VECTOR SEARCH</span>
            <h3>企业标书知识切片检索</h3>
          </div>
          <div className="row-actions">
            <input
              placeholder="输入技术词如：双活 / 国密 / 信控 / 质保"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ padding: '8px 12px', border: '1px solid var(--field-line)', background: 'var(--field-bg)', minWidth: 260 }}
            />
            <button type="button" className="btn primary sm" onClick={searchRag}>语义检索</button>
          </div>
        </div>
        <div className="grid-2">
          {chunks.map((c) => (
            <div key={c.id} className="panel stack-sm">
              <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                <strong>{c.docName} · P.{c.page}</strong>
                {c.similarity && <Seal variant="ok">相似度 {(c.similarity * 100).toFixed(0)}%</Seal>}
              </div>
              <p>{c.content}</p>
            </div>
          ))}
        </div>
      </section>
    </WorkspaceShell>
  );
}

/* ===== 8. 投标看板 /b/projects（看板 + 甘特 Tab + 详情时间轴抽屉，无滚动金币堆）===== */
export function BidderProjectsPage() {
  const { showToast } = useAuth();
  const [bids, setBids] = useState<any[]>([]);
  const [openingView, setOpeningView] = useState<any>(null);
  const [viewTab, setViewTab] = useState<'kanban' | 'gantt'>('kanban');
  const [selected, setSelected] = useState<any>(null);

  const load = async () => {
    const res = await apiFetch<{ bids: any[]; publicOpeningView: any }>('/b/bids');
    setBids(res.bids);
    setOpeningView(res.publicOpeningView);
  };

  useEffect(() => {
    load();
  }, []);

  const stages = [
    { key: 'evaluating', label: '研判立项' },
    { key: 'writing', label: '协同编标' },
    { key: 'compliance', label: '标前体检' },
    { key: 'opening', label: '封标待开' },
    { key: 'archived', label: '归档复盘' },
  ] as const;

  return (
    <WorkspaceShell ws="bidder">
      <div className="head hub-head">
        <div>
          <span className="eyebrow">BIDDER PIPELINE</span>
          <h1>投标项目<em>全景看板</em></h1>
          <p>看板与甘特双视图管理企业投标进度；开标结果仅呈现法定公开唱标信息，严控三方数据边界。</p>
        </div>
        <div className="head-actions">
          <button type="button" className="chip" aria-pressed={viewTab === 'kanban'} onClick={() => setViewTab('kanban')}>看板视图</button>
          <button type="button" className="chip" aria-pressed={viewTab === 'gantt'} onClick={() => setViewTab('gantt')}>甘特进度</button>
        </div>
      </div>

      {viewTab === 'kanban' ? (
        <div className="lanes" style={{ marginTop: 22 }}>
          {stages.map((st) => (
            <div key={st.key} className="lane">
              <span className="eyebrow">{st.label}</span>
              {bids
                .filter((b) => b.stage === st.key)
                .map((b) => (
                  <div key={b.id} className={`tile ${b.hasRisk ? 'risk' : ''}`} onClick={() => setSelected(b)}>
                    <div className="mono">{b.code}</div>
                    <strong style={{ display: 'block', margin: '6px 0' }}>{b.title}</strong>
                    <div className="meta">进度 {b.progress}% · 合规 {b.complianceScore} 分</div>
                    <div className="row-actions" style={{ marginTop: 10 }}>
                      {st.key !== 'archived' && (
                        <button
                          type="button"
                          className="btn sm"
                          onClick={async (e) => {
                            e.stopPropagation();
                            const idx = stages.findIndex((s) => s.key === st.key);
                            const next = stages[Math.min(stages.length - 1, idx + 1)].key;
                            await apiFetch(`/b/projects/${b.id}/stage`, { method: 'PATCH', body: JSON.stringify({ stage: next }) });
                            showToast(`已流转至「${stages[idx + 1]?.label}」`);
                            load();
                          }}
                        >
                          推进阶段
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="gantt" style={{ marginTop: 22 }}>
          {bids.map((b) => (
            <div key={b.id} className="gantt-row">
              <div>
                <strong>{b.title}</strong>
                <div className="mono">{b.startDate} → {b.endDate}</div>
              </div>
              <div className="gantt-track">
                <div className="gantt-fill" style={{ left: `${b.startPct}%`, width: `${b.spanPct}%` }} />
                <div className="gantt-today" style={{ left: '42%' }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {openingView && (
        <section className="panel stack-sm" style={{ marginTop: 28 }}>
          <span className="eyebrow">PUBLIC OPENING RECORD (SERIALIZED · NO EXPERT / COLLUSION DATA)</span>
          <h3>公开唱标信息只读视图 · {openingView.title}</h3>
          <table className="tbl">
            <thead>
              <tr><th>投标单位</th><th className="r">公开唱标报价（万元）</th></tr>
            </thead>
            <tbody>
              {(openingView.bidders ?? []).map((b: any) => (
                <tr key={b.id}>
                  <td>{b.name}</td>
                  <td className="r mono">{b.quoteWan ? b.quoteWan.toFixed(2) : '未开标加密'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <Drawer open={Boolean(selected)} eyebrow={selected?.code} title={selected?.title ?? ''} onClose={() => setSelected(null)}>
        {selected && (
          <ul className="tl">
            {selected.timeline.map((t: any) => (
              <li key={t.step} className={t.status}>
                <strong>{t.step}</strong> · <span className="mono">{t.date}</span>
                {t.note && <div className="meta">{t.note}</div>}
              </li>
            ))}
          </ul>
        )}
      </Drawer>
    </WorkspaceShell>
  );
}
