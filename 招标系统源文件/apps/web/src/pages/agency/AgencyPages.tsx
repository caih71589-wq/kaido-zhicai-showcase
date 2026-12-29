import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { WorkspaceShell } from '@/layouts/WorkspaceShell';
import { DocReader } from '@/components/DocReader';
import { Dot, Seal } from '@/components/ui';
import { apiFetch, ApiError, streamPost, type StreamDoneMeta } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import officialSealUrl from '@/assets/objects/official-seal.svg';
import complianceGlanceUrl from '@/assets/objects/compliance-glance.png';

const COLLUSION_NODES = [
  { id: 'A', shortCode: 'A', bidderName: '智联科技有限公司', x: 96, y: 74, flagged: true },
  { id: 'B', shortCode: 'B', bidderName: '数科未来集团', x: 356, y: 66, flagged: false },
  { id: 'C', shortCode: 'C', bidderName: '云端数科有限公司', x: 320, y: 204, flagged: true },
  { id: 'D', shortCode: 'D', bidderName: '城市大脑科技', x: 108, y: 212, flagged: false },
];

const COLLUSION_EDGES = [
  { from: 'A', to: 'C', suspicious: true },
  { from: 'A', to: 'B', suspicious: false },
  { from: 'B', to: 'D', suspicious: false },
  { from: 'C', to: 'D', suspicious: false },
];

const DIFF_COMPARISON = {
  bidderA: '投标人 A：智联科技有限公司',
  bidderB: '投标人 C：云端数科有限公司',
  overallSimilarity: 68.4,
  netSimilarity: 54.2,
  segmentsA: [
    { text: '第 4.2 节 实时数据采集与接口规范：本系统采用分布式边缘网关汇聚全城 420 处路口信号机及高清卡口数据。', matched: false },
    {
      text: '在底层通信链路设计中，严格遵循《城市交通管控平台接囗规范 V2.1》实施异步消息封装，单节点心跳超时阈值统一设定为 3,750 毫秒，并在重连退避算法中引入固定种子 0x4A2F 防止瞬时雪崩。',
      matched: true,
      note: '异常雷同：均将“接口规范”误写为“接囗规范”，且自定义私有参数 3,750ms / 0x4A2F 完全一致',
    },
    { text: '前端大屏展示模块基于我司自研三维时空引擎构建，支持早晚高峰历史对比回放。', matched: false },
    {
      text: '售后应急演练每逢单月第二个周四凌晨 02:30 启动全链路故障注入，由驻场组长双人复核日志并归档至电子台账系统。',
      matched: true,
      note: '非招标模板私有运维细则完全一致',
    },
  ],
  segmentsB: [
    { text: '第四章 数据汇聚与通信标准：项目面向主城区 420 个重点交叉口部署边缘计算盒子并回传交通流信息。', matched: false },
    {
      text: '在底层通信链路设计中，严格遵循《城市交通管控平台接囗规范 V2.1》实施异步消息封装，单节点心跳超时阈值统一设定为 3,750 毫秒，并在重连退避算法中引入固定种子 0x4A2F 防止瞬时雪崩。',
      matched: true,
      note: '与投标人 A 逐字一致，含相同错别字“接囗规范”',
    },
    { text: '业务可视化驾驶舱采用国产 WebGL 图形渲染框架，兼容主流信创浏览器环境。', matched: false },
    {
      text: '售后应急演练每逢单月第二个周四凌晨 02:30 启动全链路故障注入，由驻场组长双人复核日志并归档至电子台账系统。',
      matched: true,
      note: '与投标人 A 私有演练排班完全雷同',
    },
  ],
};

const AGENCY_DRAFT_PAGES = [
  {
    pageNumber: 6,
    chapterTitle: '第一章 招标公告（时间安排）',
    paragraphs: [
      { id: 'a-p6-1', text: '1.1 本项目经批准采用公开招标方式组织采购，最高投标限价 4,860.00 万元。' },
      { id: 'a-p6-2', clauseId: 'dri_3', text: '1.4 招标文件获取时间：2026 年 12 月 21 日至 2026 年 12 月 23 日（共 3 日）。' },
    ],
  },
  {
    pageNumber: 18,
    chapterTitle: '第五章 技术规范与设备清单',
    paragraphs: [
      { id: 'a-p18-1', clauseId: 'dri_1', text: '5.2.3 核心汇聚交换机须采用“某 H 品牌 S12700E 同系列芯片架构”，不接受等效替代方案。' },
    ],
  },
  {
    pageNumber: 24,
    chapterTitle: '第三章 投标人资格条件',
    paragraphs: [
      { id: 'a-p24-1', clauseId: 'dri_2', text: '3.1.5 投标人须在 XX 市行政区域内注册成立满 5 年并在本地拥有自有办公房产。' },
    ],
  },
];

/* ===== 1. 招采工作台首页 /a/home ===== */
export function AgencyHomePage() {
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    apiFetch('/a/home').then(setData);
  }, []);

  return (
    <WorkspaceShell ws="agency">
      <div className="head">
        <div>
          <span className="eyebrow">AGENCY WORKSPACE · OVERVIEW</span>
          <h1>招采代理<em>协同工作台</em></h1>
          <p>覆盖招标项目台账、招标文件反向合规审查、五大文书 AI 生成、开标记录、清标防串标与专家回避抽取。</p>
        </div>
        <div className="head-actions">
          <button type="button" className="btn" onClick={() => navigate('/a/collusion')}>清标风控中心</button>
          <button type="button" className="btn primary" onClick={() => navigate('/a/doc-review')}>招标文件反向审查</button>
        </div>
      </div>

      {data && (
        <>
          <div className="stats">
            <div className="stat"><span className="eyebrow">在管招标项目</span><b className="num">{data.metrics.projectCount}</b><span>最高限价加密存库</span></div>
            <div className="stat"><span className="eyebrow">待整改违规条款</span><b className="num">{data.metrics.openIssues}</b><span>反向合规审查检出</span></div>
            <div className="stat"><span className="eyebrow">待回复澄清提问</span><b className="num">{data.metrics.pendingClarify}</b><span>匿名保护提问人</span></div>
            <div className="stat"><span className="eyebrow">高危串标线索</span><b className="num">{data.metrics.highCollusion}</b><span>《实施条例》第40条</span></div>
          </div>

          <div className="ledger">
            {data.projects.map((p: any) => (
              <div key={p.id} className="row" onClick={() => navigate('/a/doc-review')}>
                <span className="idx mono">{p.code}</span>
                <div>
                  <div className="ttl">{p.title}</div>
                  <div className="meta">招标人：{p.tendererName} · 阶段：{p.stage}</div>
                </div>
                <div className="meta">待处理条款 {p.unacceptedIssues} 条</div>
                <div className="amt num">{p.budgetWan} 万</div>
                <Seal variant="quiet">进入审查</Seal>
              </div>
            ))}
          </div>
        </>
      )}
    </WorkspaceShell>
  );
}

/* ===== 2. 招标项目台账 /a/projects ===== */
export function AgencyProjectsPage() {
  const { showToast } = useAuth();
  const [projects, setProjects] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [tendererName, setTendererName] = useState('');
  const [budgetWan, setBudgetWan] = useState('2400');

  const load = async () => {
    const res = await apiFetch<{ projects: any[] }>('/a/projects');
    setProjects(res.projects);
  };

  useEffect(() => {
    load();
  }, []);

  const create = async () => {
    if (!title.trim() || !tendererName.trim()) return showToast('请填写项目名称和招标人');
    await apiFetch('/a/projects', {
      method: 'POST',
      body: JSON.stringify({ title, tendererName, budgetWan: Number(budgetWan), ceilingWan: Number(budgetWan) }),
    });
    setTitle('');
    setTendererName('');
    showToast('新招标项目已建档，最高限价已用企业 DEK 加密存储');
    load();
  };

  return (
    <WorkspaceShell ws="agency">
      <div className="head">
        <div>
          <span className="eyebrow">AGENCY PROJECT LEDGER</span>
          <h1>招标项目<em>台账</em></h1>
          <p>标底与最高限价采用信封加密存储，仅项目经理（A_PM）与机构管理员可见。</p>
        </div>
      </div>

      <div className="panel row-actions" style={{ marginTop: 20 }}>
        <input placeholder="新建项目名称" value={title} onChange={(e) => setTitle(e.target.value)} style={{ flex: 2, padding: 10, border: '1px solid var(--field-line)', background: 'var(--field-bg)' }} />
        <input placeholder="招标人单位名称" value={tendererName} onChange={(e) => setTendererName(e.target.value)} style={{ flex: 1, padding: 10, border: '1px solid var(--field-line)', background: 'var(--field-bg)' }} />
        <input className="mono" placeholder="预算(万)" value={budgetWan} onChange={(e) => setBudgetWan(e.target.value)} style={{ width: 120, padding: 10, border: '1px solid var(--field-line)', background: 'var(--field-bg)' }} />
        <button type="button" className="btn primary sm" onClick={create}>立项建档</button>
      </div>

      <table className="tbl" style={{ marginTop: 22 }}>
        <thead>
          <tr><th>编号</th><th>项目名称</th><th>招标人</th><th>方式</th><th className="r">预算 / 控制价</th><th>状态</th></tr>
        </thead>
        <tbody>
          {projects.map((p) => (
            <tr key={p.id}>
              <td className="mono">{p.code}</td>
              <td><strong>{p.title}</strong></td>
              <td>{p.tendererName}</td>
              <td>{p.method}</td>
              <td className="r mono">{p.budgetWan} 万 / {p.ceilingWan ? `${p.ceilingWan} 万 (DEK)` : '加密隐藏'}</td>
              <td><Seal variant="quiet">{p.stage}</Seal></td>
            </tr>
          ))}
        </tbody>
      </table>
    </WorkspaceShell>
  );
}

/* ===== 3. 招标文件反向合规审查 /a/doc-review（核心亮点：AI-6 + 法规库防幻觉）===== */
export function AgencyDocReviewPage() {
  const { showToast } = useAuth();
  const [data, setData] = useState<any>(null);
  const [activePage, setActivePage] = useState(18);
  const [activeAnchor, setActiveAnchor] = useState<string | null>('a-p18-1');
  const [customClause, setCustomClause] = useState('');
  const [aiSummary, setAiSummary] = useState('');
  const [aiMeta, setAiMeta] = useState<StreamDoneMeta | null>(null);

  const load = async () => {
    const res = await apiFetch('/a/doc-review/prj_001');
    setData(res);
  };

  useEffect(() => {
    load();
  }, []);

  const runReview = async () => {
    const res = await apiFetch<any>('/a/doc-review/prj_001/run', {
      method: 'POST',
      body: JSON.stringify({ draftExcerpt: customClause }),
    });
    setData((prev: any) => ({ ...prev, issues: res.issues }));
    setAiSummary(res.aiSummary);
    setAiMeta(res.aiMeta);
    setCustomClause('');
    showToast('反向合规审查完成（仅引用内置法规条款库）');
  };

  const toggleAccept = async (issueId: string) => {
    const res = await apiFetch<any>(`/a/doc-review/prj_001/issues/${issueId}/accept`, { method: 'POST', body: '{}' });
    showToast(res.allResolved ? '全部违规条款已采纳修改，合规专用章已加盖！' : '已切换修改采纳状态');
    load();
  };

  return (
    <WorkspaceShell ws="agency">
      <div className="head">
        <div>
          <span className="eyebrow">AI-6 · REVERSE COMPLIANCE REVIEW · ANTI-HALLUCINATION RAG</span>
          <h1>招标文件<em>反向合规审查</em></h1>
          <p>面向招标代理的稀缺反向风控：依据内置《招标投标法》与《实施条例》条款库自动检出排斥性条款与时限错误。</p>
        </div>
        <div className="head-actions">
          {data?.allResolved && <img src={officialSealUrl} alt="合规通过章" width={72} />}
          <button type="button" className="btn primary" onClick={runReview}>执行法规库合规扫描</button>
        </div>
      </div>

      <div className="panel row-actions" style={{ marginTop: 18 }}>
        <input
          value={customClause}
          onChange={(e) => setCustomClause(e.target.value)}
          placeholder="可粘贴任意待审招标草稿条款（如：限定某品牌芯片或发售期 2 日）实时检验..."
          style={{ flex: 1, padding: '10px 12px', border: '1px solid var(--field-line)', background: 'var(--field-bg)' }}
        />
        <button type="button" className="btn sm" onClick={runReview}>AI 审查该条款</button>
      </div>

      {aiSummary && (
        <div className="ai-box" style={{ marginTop: 14 }}>
          <div className="ai-box-head">
            <strong>法规库审查总评</strong>
            <div className="ai-meta-tags">
              <Seal variant="ai" />
              <span className="seal quiet">通义千问</span>
              <span className="seal quiet">已脱敏 {aiMeta?.masked ?? 0} 处</span>
            </div>
          </div>
          <p>{aiSummary}</p>
        </div>
      )}

      <div style={{ marginTop: 20 }}>
        <DocReader
          title="招标文件草稿（待发布审查稿）"
          pages={AGENCY_DRAFT_PAGES}
          activePage={activePage}
          onPageChange={setActivePage}
          activeAnchorId={activeAnchor}
          rightPanel={
            <div className="stack-md">
              <span className="eyebrow">检出合规问题（{data?.issues?.length ?? 0} 条 · 法规库 {data?.lawLibraryCount ?? 7} 条权威条文）</span>
              {(data?.issues ?? []).map((iss: any) => (
                <div
                  key={iss.id}
                  className={`reader-clause ${iss.accepted ? '' : 'is-redline'} ${activeAnchor === iss.anchorId ? 'is-selected' : ''}`}
                  onClick={() => {
                    setActivePage(iss.pageNumber);
                    setActiveAnchor(iss.anchorId);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="row-actions" style={{ justifyContent: 'space-between' }}>
                    <strong>{iss.title}</strong>
                    <Seal variant={iss.accepted ? 'ok' : iss.severity === 'deadline' ? 'warn' : 'default'}>
                      {iss.accepted ? '已采纳' : iss.severity === 'deadline' ? '时限错误' : '排斥性条款'}
                    </Seal>
                  </div>
                  <p style={{ margin: '6px 0' }}><span className="hl">{iss.quote}</span></p>
                  <div className="mono" style={{ fontSize: 12, color: 'var(--seal)' }}>法条依据：{iss.lawRef}</div>
                  <div className="meta" style={{ marginTop: 6 }}>修改建议稿：{iss.revisedText}</div>
                  <div className="row-actions" style={{ marginTop: 10 }}>
                    <button type="button" className="btn sm" onClick={(e) => { e.stopPropagation(); toggleAccept(iss.id); }}>
                      {iss.accepted ? '撤销采纳' : '一键采纳修改'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          }
        />
      </div>
    </WorkspaceShell>
  );
}

/* ===== 4. 文书生成 /a/documents（AI-7 五大文书流式生成）===== */
export function AgencyDocumentsPage() {
  const [docs, setDocs] = useState<any[]>([]);
  const [docType, setDocType] = useState<'notice' | 'clarify' | 'opening_record' | 'eval_report' | 'award_notice'>('notice');
  const [extraNote, setExtraNote] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [output, setOutput] = useState('');
  const [meta, setMeta] = useState<StreamDoneMeta | null>(null);

  const load = async () => {
    const res = await apiFetch<{ documents: any[] }>('/a/documents/prj_001');
    setDocs(res.documents);
  };

  useEffect(() => {
    load();
  }, []);

  const generate = async () => {
    setStreaming(true);
    setOutput('');
    setMeta(null);
    try {
      await streamPost(
        '/a/documents/prj_001/generate',
        { type: docType, extraNote },
        (d) => setOutput((p) => p + d),
        (m) => setMeta(m)
      );
      load();
    } finally {
      setStreaming(false);
    }
  };

  const types = [
    { key: 'notice', label: '公开招标公告' },
    { key: 'clarify', label: '澄清答疑纪要' },
    { key: 'opening_record', label: '开标记录表' },
    { key: 'eval_report', label: '评标报告初稿' },
    { key: 'award_notice', label: '中标候选人公示' },
  ] as const;

  return (
    <WorkspaceShell ws="agency">
      <div className="head">
        <div>
          <span className="eyebrow">AI-7 · STATUTORY DOCUMENT GENERATOR</span>
          <h1>招采<em>文书生成</em></h1>
          <p>覆盖招标代理高频 5 大法定文书，基于项目结构化数据由通义千问一键流式起草并计算 SM3 存证摘要。</p>
        </div>
      </div>

      <div className="panel stack-md" style={{ marginTop: 22 }}>
        <div className="row-actions">
          {types.map((t) => (
            <button key={t.key} type="button" className="chip" aria-pressed={docType === t.key} onClick={() => setDocType(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        <div className="row-actions">
          <input
            placeholder="补充说明（可选，如：强调国密二级测评要求）"
            value={extraNote}
            onChange={(e) => setExtraNote(e.target.value)}
            style={{ flex: 1, padding: 10, border: '1px solid var(--field-line)', background: 'var(--field-bg)' }}
          />
          <button type="button" className="btn primary" disabled={streaming} onClick={generate}>
            {streaming ? '流式生成中...' : 'AI 生成文书'}
          </button>
        </div>
        {output && (
          <div className="ai-box stack-sm">
            <div className="ai-box-head">
              <strong>实时生成文书预览</strong>
              <div className="ai-meta-tags">
                <Seal variant="ai" />
                <span className="seal quiet">通义千问</span>
                {meta && <span className="seal quiet">已脱敏 {meta.masked ?? 0} 处</span>}
              </div>
            </div>
            <div className={`ai ${streaming ? 'streaming' : ''}`} style={{ whiteSpace: 'pre-wrap' }}>{output}</div>
          </div>
        )}
      </div>

      <table className="tbl" style={{ marginTop: 24 }}>
        <thead><tr><th>文书标题</th><th>类型</th><th>生成时间</th><th>SM3 存证摘要</th></tr></thead>
        <tbody>
          {docs.map((d) => (
            <tr key={d.id}>
              <td><strong>{d.title}</strong></td>
              <td className="mono">{d.type}</td>
              <td className="mono">{d.createdAt}</td>
              <td className="mono">{d.sm3Digest.slice(0, 16)}…</td>
            </tr>
          ))}
        </tbody>
      </table>
    </WorkspaceShell>
  );
}

/* ===== 5. 澄清答疑 /a/clarify（匿名提问 + AI-8 归类去重）===== */
export function AgencyClarifyPage() {
  const { showToast } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [aiGroup, setAiGroup] = useState('');
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});

  const load = async () => {
    const res = await apiFetch<{ clarifications: any[] }>('/a/clarify/prj_001');
    setItems(res.clarifications);
  };

  useEffect(() => {
    load();
  }, []);

  const groupAi = async () => {
    const res = await apiFetch<{ summary: string }>('/a/clarify/prj_001/group', { method: 'POST', body: '{}' });
    setAiGroup(res.summary);
    showToast('AI-8 提问归类去重完成');
  };

  return (
    <WorkspaceShell ws="agency">
      <div className="head">
        <div>
          <span className="eyebrow">AI-8 · ANONYMOUS CLARIFICATION</span>
          <h1>匿名<em>澄清答疑</em></h1>
          <p>遵循《招标投标法》第二十二条，全程隐藏提问投标人身份，统一发布匿名澄清纪要。</p>
        </div>
        <button type="button" className="btn primary" onClick={groupAi}>AI 归类去重</button>
      </div>

      {aiGroup && <div className="ai-box" style={{ marginTop: 18 }}>{aiGroup}</div>}

      <div className="stack-md" style={{ marginTop: 22 }}>
        {items.map((c) => (
          <div key={c.id} className="panel stack-sm">
            <div className="row-actions" style={{ justifyContent: 'space-between' }}>
              <strong>{c.anonymousCode} · {c.groupTag}</strong>
              <Seal variant={c.status === 'published' ? 'ok' : 'warn'}>{c.status === 'published' ? '已发布' : '待答复'}</Seal>
            </div>
            <p>{c.question}</p>
            {c.reply ? (
              <div className="meta">统一答复：{c.reply}</div>
            ) : (
              <div className="row-actions">
                <input
                  placeholder="输入匿名统一答复内容"
                  value={replyDraft[c.id] ?? ''}
                  onChange={(e) => setReplyDraft({ ...replyDraft, [c.id]: e.target.value })}
                  style={{ flex: 1, padding: 10, border: '1px solid var(--field-line)', background: 'var(--field-bg)' }}
                />
                <button
                  type="button"
                  className="btn primary sm"
                  onClick={async () => {
                    await apiFetch(`/a/clarify/prj_001/${c.id}/reply`, {
                      method: 'POST',
                      body: JSON.stringify({ replyText: replyDraft[c.id] }),
                    });
                    showToast('匿名答复已发布');
                    load();
                  }}
                >
                  确认发布
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </WorkspaceShell>
  );
}

/* ===== 6. 开标记录 /a/opening（唱标录入 + 报价对比线 + 一次性机械金锁解密仪式）===== */
export function AgencyOpeningPage() {
  const { showToast } = useAuth();
  const [data, setData] = useState<any>(null);
  const [bidderName, setBidderName] = useState('');
  const [quoteWan, setQuoteWan] = useState('');
  const [unlocked, setUnlocked] = useState(false);

  const load = async () => {
    const res = await apiFetch('/a/opening/prj_001');
    setData(res);
  };

  useEffect(() => {
    load();
  }, []);

  const addRecord = async () => {
    if (!bidderName || !quoteWan) return;
    await apiFetch('/a/opening/prj_001/records', {
      method: 'POST',
      body: JSON.stringify({ bidderName, quoteWan: Number(quoteWan) }),
    });
    setBidderName('');
    setQuoteWan('');
    showToast('唱标记录已录入并完成限价异常检测');
    load();
  };

  const ceilingWan: number = data?.ceilingWan ?? 4860;
  const records: any[] = data?.records ?? [];
  const validPrices = records.filter((r) => r.preliminaryPass).map((r) => r.quoteWan);
  const lowestValidPrice = validPrices.length ? Math.min(...validPrices) : ceilingWan;
  const allPrices = [...records.map((r) => r.quoteWan), ceilingWan];
  const minTrack = Math.min(...allPrices) * 0.94;
  const maxTrack = Math.max(...allPrices) * 1.04;
  const priceToPct = (price: number) =>
    Math.max(4, Math.min(96, ((price - minTrack) / Math.max(1, maxTrack - minTrack)) * 100));
  const limitPct = priceToPct(ceilingWan);

  return (
    <WorkspaceShell ws="agency">
      <div className="hall">
        {/* 巨型机械金锁（仅点击开标演练解锁时一次性旋转 180° 开启，无循环动画） */}
        <div className={`hall-lock-stage ${unlocked ? 'is-unlocked' : ''}`} aria-hidden="true">
          <div className="hall-lock-rig">
            <div className="hall-lock-shackle-wrap">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 380" className="hall-lock-svg">
                <defs>
                  <linearGradient id="hallShackleGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#F8E7B8" />
                    <stop offset=".45" stopColor="#D3AB60" />
                    <stop offset="1" stopColor="#8A6428" />
                  </linearGradient>
                </defs>
                <path d="M318 190 V120 a68 68 0 0 0 -136 0 v102" fill="none" stroke="url(#hallShackleGrad)" strokeWidth="24" strokeLinecap="round" />
                <path d="M318 188 V120 a68 68 0 0 0 -136 0 v98" fill="none" stroke="#FFF4CD" strokeOpacity=".35" strokeWidth="4" strokeLinecap="round" />
              </svg>
            </div>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 380" className="hall-lock-svg hall-lock-body">
              <defs>
                <linearGradient id="hallLockBodyGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#F3DEA8" />
                  <stop offset=".48" stopColor="#C9A15A" />
                  <stop offset="1" stopColor="#7E5B21" />
                </linearGradient>
              </defs>
              <rect x="140" y="176" width="220" height="178" rx="10" fill="url(#hallLockBodyGrad)" />
              <rect x="140" y="176" width="220" height="178" rx="10" fill="none" stroke="#6E4E1B" strokeWidth="3" />
              <rect x="152" y="188" width="196" height="154" rx="5" fill="none" stroke="#FFF4CD" strokeOpacity=".28" strokeWidth="1.5" />
              <ellipse cx="182" cy="176" rx="15" ry="4" fill="#4E3611" opacity=".65" />
              <ellipse cx="318" cy="176" rx="15" ry="4" fill="#4E3611" opacity=".65" />
              <circle cx="250" cy="252" r="21" fill="#4E3611" />
              <path d="M242 260 h16 l4 44 h-24 z" fill="#4E3611" />
            </svg>
          </div>
        </div>

        <div className="row-actions" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div>
            <span className="eyebrow">OPENING COLLABORATION · CONTROL CEILING ¥ {ceilingWan.toFixed(2)} 万</span>
            <h1>开标唱标记录与<em>报价异常分析</em></h1>
            <p>支持导入交易平台唱标记录；金锁动画仅在点击“执行开标演练解锁”时一次性开启，禁止循环跳动。</p>
          </div>
          <button type="button" className="btn primary" onClick={() => { setUnlocked(true); showToast('开标演练：一次性解密仪式完成，已生成报价对比线'); }}>
            {unlocked ? '演练已解锁 ✓' : '执行开标演练解锁'}
          </button>
        </div>

        <div className="vault" style={{ marginTop: 22 }}>
          {records.map((r: any) => {
            const overLimit = r.quoteWan > ceilingWan;
            return (
              <div key={r.id} className={unlocked ? 'open' : ''}>
                <div className="eyebrow">{r.signInTime} · {r.preliminaryPass ? '初审合格' : '拟否决'}</div>
                <h3 style={{ margin: '8px 0' }}>{r.bidderName}</h3>
                <div className="gauge num" style={{ fontSize: 36, color: overLimit ? 'var(--seal)' : 'var(--gold-hi)' }}>
                  {r.quoteWan.toFixed(1)}<small>万</small>
                </div>
                <div className="mono" style={{ fontSize: 11, opacity: 0.65, marginTop: 6 }}>{r.cipherHash}</div>
                {r.anomalyFlag && <div style={{ color: '#F1DCA6', fontSize: 12, marginTop: 6 }}>⚠ {r.anomalyFlag}</div>}
              </div>
            );
          })}
        </div>

        {/* 恢复 v0.2 报价对比线（红线最高限价） */}
        {records.length > 0 && (
          <div style={{ marginTop: 28 }}>
            <div className="eyebrow" style={{ color: 'var(--gold)', marginBottom: 12 }}>
              PRICE COMPARISON TRACK · 唱标报价对比线（红线控制价 ¥ {ceilingWan.toFixed(2)} 万）
            </div>
            <div style={{ borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', padding: '12px 0' }}>
              {records.map((r: any) => {
                const pct = priceToPct(r.quoteWan);
                const overLimit = r.quoteWan > ceilingWan;
                return (
                  <div key={`trk-${r.id}`} className="quote-track">
                    <span style={{ fontSize: 'var(--t-sm)' }}>{r.bidderName}</span>
                    <div className="quote-line">
                      <span className="limit" style={{ left: `${limitPct}%` }} title={`最高限价：¥ ${ceilingWan.toFixed(2)} 万`} />
                      <i style={{ left: `${pct}%`, background: overLimit ? 'var(--seal)' : 'var(--gold)' }} title={`${r.bidderName}：¥ ${r.quoteWan.toFixed(2)} 万`} />
                    </div>
                    <span className="num" style={{ textAlign: 'right', fontSize: 'var(--t-sm)', color: overLimit ? 'var(--seal)' : 'var(--gold-hi)' }}>
                      ¥ {r.quoteWan.toFixed(2)} 万
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 开标唱标一览表 */}
        {records.length > 0 && (
          <div style={{ marginTop: 24 }}>
            <div className="eyebrow" style={{ color: 'var(--gold)', marginBottom: 10 }}>
              OPENING RECORD LEDGER · 开标唱标一览表
            </div>
            <table className="tbl">
              <thead>
                <tr><th>投标单位</th><th>签到时间</th><th>密文指纹</th><th className="r">投标报价（万元）</th><th className="r">限价核验</th></tr>
              </thead>
              <tbody>
                {records.map((r: any) => {
                  const isBest = r.preliminaryPass && r.quoteWan === lowestValidPrice;
                  const overLimit = r.quoteWan > ceilingWan;
                  return (
                    <tr key={`row-${r.id}`} className={isBest ? 'best' : overLimit ? 'risk' : undefined}>
                      <td style={{ fontWeight: 500 }}>{r.bidderName}</td>
                      <td className="num">{r.signInTime}</td>
                      <td className="mono" style={{ fontSize: 'var(--t-xs)', opacity: 0.72 }}>{r.cipherHash}</td>
                      <td className="r num">{r.quoteWan.toFixed(2)}</td>
                      <td className="r">
                        {isBest && <Seal>推荐基准价</Seal>}
                        {!isBest && !overLimit && <Dot status="ok">有效报价</Dot>}
                        {overLimit && <Seal>超控制价</Seal>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel row-actions" style={{ marginTop: 22 }}>
        <input placeholder="补录投标单位名称" value={bidderName} onChange={(e) => setBidderName(e.target.value)} style={{ flex: 2, padding: 10, border: '1px solid var(--field-line)', background: 'var(--field-bg)' }} />
        <input className="mono" placeholder="唱标报价（万元）" value={quoteWan} onChange={(e) => setQuoteWan(e.target.value)} style={{ flex: 1, padding: 10, border: '1px solid var(--field-line)', background: 'var(--field-bg)' }} />
        <button type="button" className="btn primary sm" onClick={addRecord}>录入唱标并检测异常</button>
      </div>
    </WorkspaceShell>
  );
}

/* ===== 7. 清标风控 /a/collusion（《实施条例》第40条 + 关联图谱 + 同步滚动 Diff）===== */
export function AgencyCollusionPage() {
  const [data, setData] = useState<any>(null);
  const diffLeftRef = useRef<HTMLDivElement | null>(null);
  const diffRightRef = useRef<HTMLDivElement | null>(null);
  const syncingScrollRef = useRef(false);

  useEffect(() => {
    apiFetch('/a/collusion/prj_001').then(setData);
  }, []);

  const handleSyncScroll = (source: 'left' | 'right') => {
    if (syncingScrollRef.current) return;
    syncingScrollRef.current = true;
    const from = source === 'left' ? diffLeftRef.current : diffRightRef.current;
    const to = source === 'left' ? diffRightRef.current : diffLeftRef.current;
    if (from && to) to.scrollTop = from.scrollTop;
    window.requestAnimationFrame(() => {
      syncingScrollRef.current = false;
    });
  };

  return (
    <WorkspaceShell ws="agency">
      <div className="head compliance-head">
        <div>
          <span className="eyebrow">ARTICLE 40 · COLLUSION RISK CONTROL (AGENCY ONLY)</span>
          <h1>清标与<em>防串标风控</em></h1>
          <p>仅对招采端 A_PM / A_ADMIN 开放；严格对照《招标投标法实施条例》第四十条六种法定情形输出“证据—法条—结论”。</p>
        </div>
        <div className="compliance-head-right">
          <div className="compliance-head-art">
            <img src={complianceGlanceUrl} alt="惊鸿一瞥 · 合规稽核插画" />
          </div>
        </div>
      </div>

      {/* 恢复 v0.2 防串标关联拓扑图 + 指纹证据表 */}
      <div className="collusion-grid" style={{ marginTop: 22 }}>
        <div className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              <div className="eyebrow">Collusion Relation Graph · 投标人异常关联图谱</div>
              <h3 style={{ font: '700 var(--t-lg)/1.4 var(--f-display)', marginTop: 4 }}>4 家投标单位元数据交叉稽核</h3>
            </div>
            <Seal>检出高危关联</Seal>
          </div>
          <svg viewBox="0 0 460 270" style={{ width: '100%', height: 250, display: 'block', background: 'var(--paper)' }}>
            <line x1="0" y1="135" x2="460" y2="135" stroke="rgba(21,18,15,.06)" />
            <line x1="230" y1="0" x2="230" y2="270" stroke="rgba(21,18,15,.06)" />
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
                      <rect width="236" height="40" fill="#F8F5ED" stroke="#C8321C" strokeWidth="1" />
                      <text x="8" y="16" fontSize="10" fill="#C8321C" fontFamily="JetBrains Mono, monospace">异常关联：A ↔ C</text>
                      <text x="8" y="31" fontSize="10" fill="#15120F">PDF Author 一致 (Admin_PC09) + 同 C 段 IP</text>
                    </g>
                  )}
                </g>
              );
            })}
            {COLLUSION_NODES.map((node) => (
              <g key={node.id} transform={`translate(${node.x}, ${node.y})`}>
                <rect x="-5" y="-5" width="10" height="10" fill={node.flagged ? '#C8321C' : '#15120F'} />
                <text x="0" y="-14" textAnchor="middle" fontSize="12" fontWeight="700" fill={node.flagged ? '#C8321C' : '#15120F'} fontFamily="Noto Serif SC, serif">
                  {node.shortCode} · {node.bidderName}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <section className="panel stack-sm">
          <span className="eyebrow">FILE METADATA & DEPOSIT ACCOUNT MATRIX</span>
          <h3>投标人文件元数据与保证金账户比对</h3>
          <table className="tbl">
            <thead>
              <tr><th>投标人</th><th>文件作者</th><th>上传 IP</th><th>保证金来源账号</th></tr>
            </thead>
            <tbody>
              {(data?.bidders ?? []).map((b: any) => (
                <tr key={b.id}>
                  <td><strong>{b.name}</strong></td>
                  <td className="mono">{b.metadata.author}</td>
                  <td className="mono">{b.metadata.ip}</td>
                  <td className="mono">{b.metadata.depositAccount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {/* 法条结论表 */}
      <table className="tbl" style={{ marginTop: 24 }}>
        <thead>
          <tr><th>情形编号</th><th>证据摘要</th><th>法定依据</th><th>风控结论</th></tr>
        </thead>
        <tbody>
          {(data?.findings ?? []).map((f: any) => (
            <tr key={f.id} className={f.severity === 'high' ? 'risk' : ''}>
              <td>
                <strong>{f.clauseNo}</strong>
                <div className="meta">{f.scenario}</div>
              </td>
              <td>{f.evidence}</td>
              <td className="mono">{f.lawRef}</td>
              <td>
                <Dot status={f.severity === 'high' ? 'danger' : f.severity === 'medium' ? 'warn' : 'ok'}>
                  {f.conclusion}
                </Dot>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* 恢复 v0.2 双栏文本雷同度 Diff 对比器（同步滚动） */}
      <div style={{ marginTop: 28 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 12, flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div className="eyebrow">Text Plagiarism Diff · 双栏文本雷同度同步核查</div>
            <div style={{ fontSize: 'var(--t-sm)', color: 'var(--ink-2)', marginTop: 4 }}>
              自动剥离招标文件共有模板条款，精准捕获非公有技术描述与异常一致错别字
            </div>
          </div>
          <div style={{ display: 'flex', gap: 24, alignItems: 'baseline' }}>
            <div>
              <span className="eyebrow">整体文字相似度</span>
              <div className="num" style={{ fontSize: 28, color: 'var(--seal)', fontWeight: 500 }}>
                {DIFF_COMPARISON.overallSimilarity}%
                <span style={{ fontSize: 'var(--t-xs)', marginLeft: 6 }}>（超 60% 朱色预警）</span>
              </div>
            </div>
            <div>
              <span className="eyebrow">去模板净相似度</span>
              <div className="num" style={{ fontSize: 24, color: 'var(--ink)' }}>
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
            <div ref={diffLeftRef} className="diff-body" onScroll={() => handleSyncScroll('left')}>
              {DIFF_COMPARISON.segmentsA.map((seg, i) => (
                <p key={i} style={{ marginBottom: 14 }}>
                  {seg.matched ? <mark title={seg.note}>{seg.text}</mark> : seg.text}
                </p>
              ))}
            </div>
          </div>
          <div>
            <div className="diff-head">
              <strong style={{ fontSize: 'var(--t-sm)' }}>{DIFF_COMPARISON.bidderB}</strong>
              <Seal>异常样本 C</Seal>
            </div>
            <div ref={diffRightRef} className="diff-body" onScroll={() => handleSyncScroll('right')}>
              {DIFF_COMPARISON.segmentsB.map((seg, i) => (
                <p key={i} style={{ marginBottom: 14 }}>
                  {seg.matched ? <mark title={seg.note}>{seg.text}</mark> : seg.text}
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
}

/* ===== 8. 专家组织 /a/experts（利益关联 409 自动回避拦截）===== */
export function AgencyExpertsPage() {
  const { showToast } = useAuth();
  const [data, setData] = useState<any>(null);
  const [blockAlert, setBlockAlert] = useState('');

  const load = async () => {
    const res = await apiFetch('/a/experts/prj_001');
    setData(res);
  };

  useEffect(() => {
    load();
  }, []);

  const assign = async (expertUserId: string) => {
    setBlockAlert('');
    try {
      await apiFetch('/a/experts/prj_001/assign', {
        method: 'POST',
        body: JSON.stringify({ expertUserId }),
      });
      showToast('专家抽取分配成功，已写入评审时间窗');
      load();
    } catch (err) {
      if (err instanceof ApiError) {
        setBlockAlert(`[HTTP ${err.status} ${err.code}] ${err.message}`);
        showToast(err.message);
      }
    }
  };

  return (
    <WorkspaceShell ws="agency">
      <div className="head">
        <div>
          <span className="eyebrow">EXPERT DRAW & CONFLICT BLOCKING</span>
          <h1>专家抽取与<em>回避核验</em></h1>
          <p>依据《招标投标法》第三十七条，分配专家时自动校验是否与本项目任一投标企业存在成员/单位关联，命中即 409 拦截。</p>
        </div>
      </div>

      {blockAlert && (
        <div className="panel" style={{ marginTop: 18, borderLeft: '3px solid var(--seal)', background: 'var(--danger-bg)' }}>
          <strong style={{ color: 'var(--seal)' }}>{blockAlert}</strong>
        </div>
      )}

      <div className="grid-2" style={{ marginTop: 22 }}>
        <section className="panel stack-sm">
          <span className="eyebrow">EXPERT POOL（可测试分配“赵文博”触发 409 回避拦截）</span>
          <h3>候选专家库</h3>
          <table className="tbl">
            <thead><tr><th>专家</th><th>工作单位</th><th>操作</th></tr></thead>
            <tbody>
              {(data?.candidates ?? []).map((c: any) => (
                <tr key={c.userId}>
                  <td><strong>{c.name}</strong><div className="mono">{c.certNo}</div></td>
                  <td>{c.workUnit}</td>
                  <td>
                    <button type="button" className="btn sm" disabled={c.assigned} onClick={() => assign(c.userId)}>
                      {c.assigned ? '已抽取' : '分配抽取'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="panel stack-sm">
          <span className="eyebrow">ASSIGNED PANEL（中标前对非项目成员严格保密）</span>
          <h3>已分配评标委员会</h3>
          <table className="tbl">
            <thead><tr><th>专家</th><th>角色</th><th>回避签署状态</th></tr></thead>
            <tbody>
              {(data?.assignments ?? []).map((a: any) => (
                <tr key={a.id}>
                  <td><strong>{a.expertName}</strong></td>
                  <td>{a.isLeader ? <Seal>评标组长</Seal> : <Seal variant="quiet">专家</Seal>}</td>
                  <td><Dot status={a.pledgeSignedAt ? 'ok' : 'warn'}>{a.pledgeSignedAt ? '已签署回避承诺' : '待签署'}</Dot></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </WorkspaceShell>
  );
}

/* ===== 9. 项目归档 /a/archive（SM3 摘要清单）===== */
export function AgencyArchivePage() {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    apiFetch('/a/archive/prj_001').then(setData);
  }, []);

  return (
    <WorkspaceShell ws="agency">
      <div className="head">
        <div>
          <span className="eyebrow">SM3 ARCHIVE MANIFEST</span>
          <h1>项目全卷<em>归档存证</em></h1>
          <p>打包汇总招采全流程文书、唱标记录、清标分析与防篡改 SM3 审计摘要。</p>
        </div>
      </div>

      {data && (
        <>
          <div className="focus-banner" style={{ marginTop: 22 }}>
            <div>
              <span className="eyebrow">ARCHIVE BUNDLE INTEGRITY</span>
              <h3>{data.project.title}</h3>
              <div className="mono">整卷 SM3 总摘要：{data.bundleHash}</div>
            </div>
            <Seal variant="ok">审计链 {data.auditVerify.ok ? `完整 (${data.auditVerify.count}条)` : '异常'}</Seal>
          </div>

          <table className="tbl" style={{ marginTop: 22 }}>
            <thead><tr><th>归档材料</th><th>类型</th><th>时间</th><th>SM3 摘要</th></tr></thead>
            <tbody>
              {data.manifest.map((m: any) => (
                <tr key={m.name}>
                  <td><strong>{m.name}</strong></td>
                  <td className="mono">{m.type}</td>
                  <td className="mono">{m.createdAt}</td>
                  <td className="mono">{m.sm3.slice(0, 24)}…</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </WorkspaceShell>
  );
}
