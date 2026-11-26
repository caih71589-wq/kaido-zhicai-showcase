import { useMemo, useRef, useState } from 'react';
import { ROLE_META, useDemo } from '../../context/DemoContext';
import { INDUSTRY_DISTRIBUTION } from '../../mock/projects';
import type { RadarProject, RegionType } from '../../mock/types';
import { Drawer, Dot, Seal } from '../../components/ui';
import { HeroMoneyRain } from './HeroMoneyRain';
import { TrendChart } from './TrendChart';

type TabFilter = 'all' | 'strong' | 'urgent' | 'favorited';
type BudgetFilter = 'all' | 'lt100' | '100to500' | 'gt500';

export default function RadarModule() {
  const {
    role,
    projects,
    toggleFavorite,
    addScannedProject,
    radarKeywords,
    addRadarKeyword,
    removeRadarKeyword,
    setActiveProject,
    navigate,
    showToast,
  } = useDemo();

  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<TabFilter>('all');
  const [region, setRegion] = useState<'全国全部' | RegionType>('全国全部');
  const [budgetRange, setBudgetRange] = useState<BudgetFilter>('all');
  const [keywordInput, setKeywordInput] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanSweepKey, setScanSweepKey] = useState(0);
  const [drawerProject, setDrawerProject] = useState<RadarProject | null>(null);
  const ledgerRef = useRef<HTMLElement | null>(null);

  const highMatchCount = useMemo(() => projects.filter((p) => p.aiMatchScore >= 85).length, [projects]);
  const ongoingCount = useMemo(
    () => projects.filter((p) => p.status === '编标中' || p.status === '待开标').length,
    [projects]
  );
  const totalBudgetYi = useMemo(
    () => (projects.reduce((sum, p) => sum + p.budget, 0) / 10000).toFixed(2),
    [projects]
  );

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (tab === 'strong' && p.aiMatchScore < 90) return false;
      if (tab === 'urgent' && p.hoursRemaining >= 72) return false;
      if (tab === 'favorited' && !p.isFavorited) return false;
      if (region !== '全国全部' && p.region !== region) return false;
      if (budgetRange === 'lt100' && p.budget >= 100) return false;
      if (budgetRange === '100to500' && (p.budget < 100 || p.budget > 500)) return false;
      if (budgetRange === 'gt500' && p.budget <= 500) return false;
      if (q) {
        const hay = `${p.code} ${p.title} ${p.tenderer} ${p.city} ${p.industry}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projects, tab, region, budgetRange, search]);

  const handleInstantScan = () => {
    const kw = keywordInput.trim() || '数字孪生';
    setScanning(true);
    setScanSweepKey((k) => k + 1);
    addRadarKeyword(kw);
    window.setTimeout(() => {
      const inserted = addScannedProject(kw);
      setScanning(false);
      setKeywordInput('');
      setTab('all');
      setSearch('');
      setRegion('全国全部');
      setBudgetRange('all');
      showToast(`雷达扫描命中新商机：${inserted.title}（${inserted.aiMatchScore}% 契合）`);
    }, 800);
  };

  const resetFilters = () => {
    setSearch('');
    setTab('all');
    setRegion('全国全部');
    setBudgetRange('all');
  };

  const openAiReader = (project: RadarProject) => {
    setActiveProject(project.id);
    navigate(`/ai-reader?projectId=${project.id}`);
  };

  return (
    <>
      <section className="hero" style={{ '--i': 1 } as React.CSSProperties}>
        <HeroMoneyRain />
        <div className="copy">
          <div className="eyebrow">01 — Opportunity Radar · KaiDo智采</div>
          <h1>
            今日商机，
            <br />
            总价值 <em>四亿</em> 有余。
          </h1>
          <div className="big num">
            4.2<small>亿元</small>
          </div>
          <p>从 1,284 份全网公告中，为你筛出 {highMatchCount} 个高契合重点项目。</p>
          <button className="btn primary" onClick={() => openAiReader(projects[0])}>
            开始读标 →
          </button>
          <button
            className="btn"
            style={{ marginLeft: '12px' }}
            onClick={() => ledgerRef.current?.scrollIntoView({ behavior: 'smooth' })}
          >
            查看全部公告
          </button>
        </div>

        <div className="coin mini" aria-hidden="true">
          <div className="coin-edge e3" />
          <div className="coin-edge e2" />
          <div className="coin-edge e1" />
          <div className="coin-face front">
            <b>标</b>
          </div>
          <div className="coin-face back">
            <b>标</b>
          </div>
        </div>

        <div className="coin" aria-hidden="true">
          <div className="coin-edge e3" />
          <div className="coin-edge e2" />
          <div className="coin-edge e1" />
          <div className="coin-face front">
            <svg viewBox="0 0 520 520">
              <defs>
                <path id="kd-coin-f" d="M260 260 m-205 0 a205 205 0 1 1 410 0 a205 205 0 1 1 -410 0" />
              </defs>
              <text>
                <textPath href="#kd-coin-f" startOffset="1%">
                  KAIDO 智采 · 诚信投标 · 阳光采购 · KAIDO 智采 · 诚信投标 · 阳光采购 ·
                </textPath>
              </text>
            </svg>
            <b>标</b>
          </div>
          <div className="coin-face back">
            <svg viewBox="0 0 520 520">
              <defs>
                <path id="kd-coin-b" d="M260 260 m-205 0 a205 205 0 1 1 410 0 a205 205 0 1 1 -410 0" />
              </defs>
              <text>
                <textPath href="#kd-coin-b" startOffset="1%">
                  KAIDO 智采 · 诚信投标 · 阳光采购 · KAIDO 智采 · 诚信投标 · 阳光采购 ·
                </textPath>
              </text>
            </svg>
            <b>标</b>
          </div>
        </div>
      </section>

      <section className="stats" style={{ '--i': 2, marginTop: 'var(--s3)' } as React.CSSProperties}>
        <div className="stat">
          <span className="eyebrow">今日全网新增</span>
          <b className="num">
            1,284<sup>+14.2%</sup>
          </b>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <span>较昨日环比上升</span>
            <svg width="86" height="22" viewBox="0 0 86 22" aria-hidden="true">
              <polyline
                fill="none"
                stroke="#15120F"
                strokeWidth="1.4"
                points="2,18 16,14 30,16 44,9 58,11 72,5 84,2"
              />
              <circle cx="84" cy="2" r="2.5" fill="#C8321C" />
            </svg>
          </div>
        </div>

        <div
          className="stat"
          role="button"
          tabIndex={0}
          style={{ cursor: 'pointer' }}
          onClick={() => {
            setTab('strong');
            ledgerRef.current?.scrollIntoView({ behavior: 'smooth' });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              setTab('strong');
              ledgerRef.current?.scrollIntoView({ behavior: 'smooth' });
            }
          }}
        >
          <span className="eyebrow">AI 高匹配推荐</span>
          <b className="num">
            {String(highMatchCount).padStart(2, '0')}
            <sup>≥85%</sup>
          </b>
          <span>点击过滤高契合重点项目 →</span>
        </div>

        <div className="stat">
          <span className="eyebrow">进行中投标项目</span>
          <b className="num">{String(ongoingCount).padStart(2, '0')}</b>
          <span className="num">距最近开标剩 01天 11小时</span>
        </div>

        <div className="stat">
          <span className="eyebrow">预估中标潜力额</span>
          <b className="num">
            {totalBudgetYi}
            <sup>亿</sup>
          </b>
          <div style={{ display: 'grid', gap: '4px', marginTop: '4px' }}>
            {INDUSTRY_DISTRIBUTION.map((d) => (
              <div key={d.name} style={{ display: 'grid', gridTemplateColumns: '68px 1fr 32px', alignItems: 'center', gap: '6px', fontSize: '11px' }}>
                <span style={{ color: 'var(--ink-3)' }}>{d.name}</span>
                <div className="bar">
                  <i style={{ width: `${d.share}%` }} />
                </div>
                <span className="num" style={{ textAlign: 'right', color: 'var(--ink-2)' }}>
                  {d.share}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="radar-twin" style={{ '--i': 2 } as React.CSSProperties}>
        <TrendChart />

        <div className="panel radar-scan-panel">
          {scanSweepKey > 0 && <div key={scanSweepKey} className="scan-sweep" />}
          <div>
            <div className="eyebrow">AI Radar Subscription · 商机雷达订阅</div>
            <h2 style={{ font: '700 var(--t-lg)/1.4 var(--f-display)', marginTop: '8px' }}>
              全网招标关键词实时捕获
            </h2>
            <p style={{ fontSize: 'var(--t-sm)', color: 'var(--ink-2)', marginTop: '4px' }}>
              点击关键词快速检索，或输入新关键词即时执行语义扫描。
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: 'var(--s3)' }}>
              {radarKeywords.map((kw) => (
                <span key={kw} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <button
                    className="chip"
                    aria-pressed={search === kw}
                    onClick={() => setSearch((prev) => (prev === kw ? '' : kw))}
                  >
                    {kw}
                  </button>
                  {radarKeywords.length > 1 && (
                    <button
                      aria-label={`移除关键词 ${kw}`}
                      onClick={() => removeRadarKeyword(kw)}
                      style={{
                        border: 0,
                        background: 'none',
                        color: 'var(--ink-3)',
                        cursor: 'pointer',
                        fontSize: '12px',
                        padding: '2px 4px',
                      }}
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 'var(--s4)', paddingTop: 'var(--s3)', borderTop: '1px solid var(--line)' }}>
            <label className="field">
              <span className="eyebrow">+ 添加雷达关键词</span>
              <input
                value={keywordInput}
                onChange={(e) => setKeywordInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleInstantScan();
                }}
                placeholder="输入如：数字孪生、政务大模型…"
              />
            </label>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'var(--s3)', gap: '12px' }}>
              <span className="eyebrow">{scanning ? '正在执行 800ms 语义扫描…' : '毫秒级本地索引同步中'}</span>
              <button className="btn primary" disabled={scanning} onClick={handleInstantScan}>
                {scanning ? '扫描中…' : '即时扫描'}
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="head" style={{ '--i': 2, marginTop: 'var(--s5)' } as React.CSSProperties}>
        <div>
          <div className="eyebrow">Matched Tenders · 智能招标公告大厅</div>
          <h1 style={{ fontSize: 'var(--t-xl)', marginTop: '8px' }}>
            高匹配商机<em>账本</em>
          </h1>
        </div>
        <div className="stamp" aria-hidden="true">
          {ROLE_META[role].stamp}
        </div>
      </div>

      <section ref={ledgerRef} id="radar-ledger" style={{ '--i': 3 } as React.CSSProperties}>
        <div className="tabs" role="tablist" aria-label="公告快捷筛选">
          {[
            { id: 'all' as TabFilter, label: `全部公告 (${projects.length})` },
            { id: 'strong' as TabFilter, label: `AI 强推 ≥90% (${projects.filter((p) => p.aiMatchScore >= 90).length})` },
            { id: 'urgent' as TabFilter, label: `即将截止 <72h (${projects.filter((p) => p.hoursRemaining < 72).length})` },
            { id: 'favorited' as TabFilter, label: `已收藏 (${projects.filter((p) => p.isFavorited).length})` },
          ].map((item) => (
            <button
              key={item.id}
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="radar-toolbar">
          <label className="field">
            <span className="eyebrow">模糊检索</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="按项目编号、名称、招标单位或城市检索…"
            />
          </label>

          <label className="field" style={{ minWidth: '140px' }}>
            <span className="eyebrow">地区</span>
            <select value={region} onChange={(e) => setRegion(e.target.value as '全国全部' | RegionType)}>
              <option value="全国全部">全国全部</option>
              <option value="华东">华东</option>
              <option value="华南">华南</option>
              <option value="华北">华北</option>
              <option value="全国">全国统筹</option>
            </select>
          </label>

          <label className="field" style={{ minWidth: '150px' }}>
            <span className="eyebrow">预算区间</span>
            <select value={budgetRange} onChange={(e) => setBudgetRange(e.target.value as BudgetFilter)}>
              <option value="all">全部预算</option>
              <option value="lt100">&lt; 100 万</option>
              <option value="100to500">100 - 500 万</option>
              <option value="gt500">&gt; 500 万</option>
            </select>
          </label>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="panel" style={{ marginTop: 'var(--s4)', textAlign: 'center', padding: 'var(--s6)' }}>
            <div className="eyebrow">No Matching Tenders</div>
            <p style={{ font: '700 var(--t-lg)/1.5 var(--f-display)', margin: '12px 0' }}>
              未检索到符合当前条件的招标公告
            </p>
            <p style={{ color: 'var(--ink-2)', fontSize: 'var(--t-sm)', marginBottom: '20px' }}>
              请尝试放宽预算或地区限制，或清除关键词过滤条件。
            </p>
            <button className="btn primary" onClick={resetFilters}>
              一键重置筛选
            </button>
          </div>
        ) : (
          <div className="ledger" style={{ marginTop: 0 }}>
            {filteredProjects.map((project) => (
              <div
                key={project.id}
                className="row radar-row"
                onClick={() => setDrawerProject(project)}
              >
                <span className="idx num">{project.code}</span>

                <div>
                  <div className="ttl">{project.title}</div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginTop: '6px' }}>
                    <span style={{ fontSize: 'var(--t-sm)', color: 'var(--ink-2)' }}>{project.tenderer}</span>
                    <Seal variant="quiet">官方</Seal>
                    {project.riskCount > 0 && <Seal>废标风险 {project.riskCount}</Seal>}
                    {project.isFavorited && <Seal variant="quiet">已关注</Seal>}
                  </div>
                </div>

                <div className="meta">
                  <div>
                    {project.city} · {project.tenderType}
                  </div>
                  <div style={{ marginTop: '4px' }}>
                    {project.hoursRemaining < 72 ? (
                      <Dot status="danger">
                        <span className="num">剩 {project.hoursRemaining}h</span>
                      </Dot>
                    ) : (
                      <span className="num">截标 {project.deadline}</span>
                    )}
                  </div>
                </div>

                <div className="meta" onClick={(e) => e.stopPropagation()}>
                  <div className="match-wrap">
                    <span
                      tabIndex={0}
                      className="num"
                      style={{
                        color: project.aiMatchScore >= 90 ? 'var(--seal)' : 'var(--ink)',
                        fontWeight: 600,
                        borderBottom: '1px dashed var(--line-strong)',
                        cursor: 'help',
                      }}
                    >
                      {project.aiMatchScore}% 匹配
                    </span>
                    <div className="popover match-popover">
                      <div className="eyebrow" style={{ marginBottom: '6px' }}>
                        AI 匹配依据
                      </div>
                      <ul style={{ paddingLeft: '16px', margin: 0, display: 'grid', gap: '4px' }}>
                        {project.matchReasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                <span className="amt num">
                  {project.budget.toLocaleString()}
                  <small>万</small>
                </span>

                <div
                  style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    className="btn"
                    style={{ padding: '10px 14px', fontSize: '12px' }}
                    onClick={() => toggleFavorite(project.id)}
                  >
                    {project.isFavorited ? '已加看板' : '加入投标看板'}
                  </button>
                  <button
                    className="btn primary"
                    style={{ padding: '10px 14px', fontSize: '12px' }}
                    onClick={() => openAiReader(project)}
                  >
                    AI 深度解读 →
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="ink" style={{ '--i': 3 } as React.CSSProperties}>
        <div>
          <div className="eyebrow">Next · 远程开标倒计时</div>
          <p style={{ marginTop: '12px', font: '700 24px var(--f-display)' }}>
            {projects[0]?.title} · 开标大厅
          </p>
        </div>
        <div className="clock num">02:14:36</div>
      </section>

      <Drawer
        open={Boolean(drawerProject)}
        eyebrow={drawerProject?.code}
        title={drawerProject?.title || ''}
        onClose={() => setDrawerProject(null)}
      >
        {drawerProject && (
          <>
            <p className="meta" style={{ color: 'var(--ink-2)', marginBottom: 'var(--s4)' }}>
              {drawerProject.tenderer} · {drawerProject.city}（{drawerProject.region}） · {drawerProject.tenderType} ·{' '}
              <b className="num" style={{ color: 'var(--ink)' }}>
                ¥ {drawerProject.budget.toLocaleString()} 万
              </b>
            </p>

            <div className="panel" style={{ marginBottom: 'var(--s4)' }}>
              <div className="eyebrow" style={{ marginBottom: '8px' }}>
                招标公告摘要
              </div>
              <p style={{ fontSize: 'var(--t-sm)', lineHeight: 1.9, color: 'var(--ink-2)' }}>{drawerProject.summary}</p>
            </div>

            <div className="panel" style={{ marginBottom: 'var(--s4)' }}>
              <div className="eyebrow" style={{ marginBottom: '8px' }}>
                获取招标文件与联络方式
              </div>
              <div style={{ display: 'grid', gap: '8px', fontSize: 'var(--t-sm)' }}>
                <div>
                  <span style={{ color: 'var(--ink-3)' }}>领标时间：</span>
                  <span className="num">{drawerProject.acquireWindow}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--ink-3)' }}>截标时间：</span>
                  <span className="num">{drawerProject.deadline}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--ink-3)' }}>采购联系：</span>
                  <span>{drawerProject.contact}</span>
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="eyebrow" style={{ marginBottom: '8px' }}>
                AI 契合度拆解（{drawerProject.aiMatchScore}%）
              </div>
              <ul style={{ paddingLeft: '18px', fontSize: 'var(--t-sm)', color: 'var(--ink-2)', display: 'grid', gap: '6px' }}>
                {drawerProject.matchReasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>

            <div style={{ marginTop: 'var(--s5)', display: 'flex', gap: 'var(--s3)', flexWrap: 'wrap' }}>
              <button className="btn" onClick={() => toggleFavorite(drawerProject.id)}>
                {drawerProject.isFavorited ? '移出投标看板' : '加入投标看板'}
              </button>
              <button className="btn primary" onClick={() => openAiReader(drawerProject)}>
                立即用 AI 解析招标文件 →
              </button>
            </div>
          </>
        )}
      </Drawer>
    </>
  );
}
