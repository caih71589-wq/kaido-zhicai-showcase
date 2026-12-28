import React, { useMemo, useState } from 'react';
import officialSealUrl from '../../assets/objects/official-seal.svg';
import { Dot, Drawer, Seal } from '../../components/ui';
import { useDemo } from '../../context/DemoContext';
import { CAPABILITY_TAGS, PRESET_RAG_QUERIES, RAG_CHUNKS, RAG_DOCUMENTS } from '../../mock/knowledgeData';
import type { CertItem } from '../../mock/types';

type KnowledgeTab = 'certs' | 'rag';
type CertFilter = 'all' | 'valid' | 'expiring' | 'expired';

function highlightText(text: string, terms: string[]): React.ReactNode {
  const validTerms = terms.filter((t) => t.length >= 2);
  if (validTerms.length === 0) return text;
  const escaped = validTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    validTerms.some((t) => t.toLowerCase() === part.toLowerCase()) ? (
      <mark key={idx} className="hl active">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export default function KnowledgeModule() {
  const { certs, addCert, projects, activeProjectId, showToast } = useDemo();

  const [tab, setTab] = useState<KnowledgeTab>('certs');
  const [certFilter, setCertFilter] = useState<CertFilter>('all');
  const [previewCert, setPreviewCert] = useState<CertItem | null>(null);
  const [watermarkOn, setWatermarkOn] = useState(true);
  const [watermarkProjectId, setWatermarkProjectId] = useState(activeProjectId);

  // OCR upload drawer state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadName, setUploadName] = useState('电力工程施工总承包三级资质证书');
  const [uploadCategory, setUploadCategory] = useState('电力总包三级');
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrRunning, setOcrRunning] = useState(false);

  // RAG state
  const [selectedDocId, setSelectedDocId] = useState<string>('all');
  const [ragQuery, setRagQuery] = useState(PRESET_RAG_QUERIES[0]);
  const [recalling, setRecalling] = useState(false);
  const [hoveredChunkId, setHoveredChunkId] = useState<string | null>(null);

  const validArchiveCount = useMemo(
    () => 27 + certs.filter((c) => c.status === 'valid').length,
    [certs]
  );
  const expiringCount = useMemo(() => certs.filter((c) => c.status === 'expiring').length, [certs]);
  const expiredCount = useMemo(() => certs.filter((c) => c.status === 'expired').length, [certs]);

  const filteredCerts = useMemo(() => {
    if (certFilter === 'all') return certs;
    return certs.filter((c) => c.status === certFilter);
  }, [certs, certFilter]);

  const targetWatermarkProject =
    projects.find((p) => p.id === watermarkProjectId) ?? projects[0];

  const handleOcrUpload = () => {
    if (!uploadName.trim() || ocrRunning) return;
    setOcrRunning(true);
    setOcrProgress(25);
    window.setTimeout(() => setOcrProgress(68), 300);
    window.setTimeout(() => {
      setOcrProgress(100);
      const newCert: CertItem = {
        id: `CERT-${Date.now()}`,
        category: uploadCategory.trim() || 'OCR 核验资质',
        name: uploadName.trim(),
        certNo: `KD-OCR-${Math.floor(10000 + Math.random() * 89999)}`,
        issuer: 'KaiDo智采 OCR 自动核验归档',
        validUntil: '2028.11.26',
        daysRemaining: 730,
        status: 'valid',
        citationCount: 0,
        scope: '系统通过版面 OCR 自动提取发证机关、证书编号与有效截止期并入库',
      };
      addCert(newCert);
      setOcrRunning(false);
      setUploadOpen(false);
      setOcrProgress(0);
    }, 850);
  };

  const recalledResults = useMemo(() => {
    const q = ragQuery.trim();
    const pool = selectedDocId === 'all' ? RAG_CHUNKS : RAG_CHUNKS.filter((c) => c.docId === selectedDocId);

    const scored = pool.map((chunk) => {
      let score = chunk.baseScore * 0.72;
      const matchedTerms: string[] = [];

      if (q) {
        for (const kw of chunk.keywords) {
          if (q.toLowerCase().includes(kw.toLowerCase()) || kw.toLowerCase().includes(q.toLowerCase())) {
            score += 0.085;
            matchedTerms.push(kw);
          }
        }
        const tokens = q.split(/[\s，。、]+/).filter((t) => t.length >= 2);
        for (const tk of tokens) {
          if (chunk.content.toLowerCase().includes(tk.toLowerCase())) {
            score += 0.06;
            if (!matchedTerms.includes(tk)) matchedTerms.push(tk);
          }
        }
        for (let i = 0; i < q.length - 1; i++) {
          const bi = q.slice(i, i + 2);
          if (chunk.content.includes(bi)) {
            score += 0.015;
            if (!matchedTerms.includes(bi)) matchedTerms.push(bi);
          }
        }
      }

      const finalScore = Math.min(0.986, Number(score.toFixed(3)));
      return {
        chunk,
        score: finalScore,
        matchedTerms: matchedTerms.length > 0 ? matchedTerms : chunk.keywords.slice(0, 3),
      };
    });

    return scored.sort((a, b) => b.score - a.score).slice(0, 3);
  }, [ragQuery, selectedDocId]);

  const runRecallTest = (nextQuery?: string) => {
    if (typeof nextQuery === 'string') setRagQuery(nextQuery);
    setRecalling(true);
    window.setTimeout(() => {
      setRecalling(false);
    }, 300);
  };

  const topIds = new Set(recalledResults.map((r) => r.chunk.id));
  const queryPoint = useMemo(() => {
    if (recalledResults.length === 0) return { x: 50, y: 50 };
    const avgX = recalledResults.reduce((s, r) => s + r.chunk.vecX, 0) / recalledResults.length;
    const avgY = recalledResults.reduce((s, r) => s + r.chunk.vecY, 0) / recalledResults.length;
    return { x: avgX, y: avgY };
  }, [recalledResults]);

  return (
    <>
      <header className="head" style={{ '--i': 1 } as React.CSSProperties}>
        <div>
          <div className="eyebrow">06 — Credentials &amp; RAG Knowledge · KaiDo智采</div>
          <h1>
            企业资质与 <em>RAG</em> 知识库
          </h1>
          <p>以真实资质资产与 1024 维向量切片作为底层弹药库，杜绝大模型编标幻觉。</p>
        </div>
        <img
          src={officialSealUrl}
          alt="KaiDo智采合规专用章"
          className="obj flat"
          style={{ position: 'relative', right: 0, width: '148px', height: '148px' }}
        />
      </header>

      <div className="tabs" role="tablist" style={{ '--i': 1, marginTop: 'var(--s3)' } as React.CSSProperties}>
        <button role="tab" aria-selected={tab === 'certs'} onClick={() => setTab('certs')}>
          企业电子资质证件库（合规资产）
        </button>
        <button role="tab" aria-selected={tab === 'rag'} onClick={() => setTab('rag')}>
          RAG 标书语料与切片知识库（AI 弹药库）
        </button>
      </div>

      {tab === 'certs' ? (
        <section style={{ '--i': 2 } as React.CSSProperties}>
          <div className="stats" style={{ gridTemplateColumns: 'repeat(3, 1fr)', marginTop: 'var(--s4)' }}>
            <div className="stat">
              <span className="eyebrow">Valid Credentials</span>
              <b className="num">
                {validArchiveCount}
                <sup>/{28 + certs.length}归档</sup>
              </b>
              <span>有效期内合规资质</span>
            </div>
            <div className="stat">
              <span className="eyebrow">Expiring &lt; 30 Days</span>
              <b className="num">{String(expiringCount).padStart(2, '0')}</b>
              <Dot status="warn">需尽快安排年审换证</Dot>
            </div>
            <div className="stat">
              <span className="eyebrow">Expired Alert</span>
              <b className="num" style={{ color: expiredCount > 0 ? 'var(--seal)' : 'var(--ink)' }}>
                {String(expiredCount).padStart(2, '0')}
              </b>
              <Dot status={expiredCount > 0 ? 'danger' : 'ok'}>
                {expiredCount > 0 ? '已自动拦截标书引用' : '无过期资质'}
              </Dot>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              marginTop: 'var(--s4)',
            }}
          >
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {[
                { id: 'all' as CertFilter, label: `全部证件 (${certs.length})` },
                { id: 'valid' as CertFilter, label: '有效期内' },
                { id: 'expiring' as CertFilter, label: '临期预警 (<30天)' },
                { id: 'expired' as CertFilter, label: '已失效' },
              ].map((f) => (
                <button
                  key={f.id}
                  className="chip"
                  aria-pressed={certFilter === f.id}
                  onClick={() => setCertFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <button className="btn primary" onClick={() => setUploadOpen(true)}>
              + 模拟上传新证件（OCR 自动识别）
            </button>
          </div>

          <div className="cert-grid">
            {filteredCerts.map((cert) => (
              <article
                key={cert.id}
                className="cert"
                style={{ cursor: 'pointer', minHeight: '220px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
                onClick={() => {
                  setPreviewCert(cert);
                  setWatermarkProjectId(activeProjectId);
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span className="eyebrow">{cert.category}</span>
                    {cert.status === 'valid' && <Dot status="ok">有效</Dot>}
                    {cert.status === 'expiring' && <Dot status="warn">剩 {cert.daysRemaining} 天</Dot>}
                  </div>
                  <h3 style={{ font: '700 var(--t-lg)/1.4 var(--f-display)', margin: '10px 0 8px' }}>{cert.name}</h3>
                  <div className="num" style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-2)' }}>
                    编号：{cert.certNo}
                  </div>
                  <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)', marginTop: '4px' }}>
                    发证：{cert.issuer}
                  </div>
                </div>

                <div style={{ marginTop: '18px', paddingRight: '72px' }}>
                  <div className="num" style={{ fontSize: 'var(--t-sm)' }}>
                    有效期至 {cert.validUntil}
                  </div>
                  <div style={{ fontSize: 'var(--t-xs)', color: 'var(--ink-3)', marginTop: '4px' }}>
                    已被 <b className="num">{cert.citationCount}</b> 份标书引用
                  </div>
                </div>

                {cert.status === 'expired' && <Seal>已失效</Seal>}
                <img
                  src={officialSealUrl}
                  alt=""
                  width={64}
                  height={64}
                  style={{
                    position: 'absolute',
                    right: 'var(--s3)',
                    bottom: 'var(--s3)',
                    opacity: cert.status === 'expired' ? 0.35 : 0.85,
                    mixBlendMode: 'multiply',
                    pointerEvents: 'none',
                  }}
                />
              </article>
            ))}
          </div>
        </section>
      ) : (
        <section className="rag-split" style={{ '--i': 2 } as React.CSSProperties}>
          <div>
            <div className="eyebrow" style={{ marginBottom: '10px' }}>
              Vectorized Corpus · 已向量化文档源
            </div>
            <div className="ledger" style={{ marginTop: 0, borderTop: '1px solid var(--line-strong)' }}>
              <div
                className="row"
                style={{
                  gridTemplateColumns: '1fr auto',
                  background: selectedDocId === 'all' ? 'var(--paper-2)' : undefined,
                }}
                onClick={() => setSelectedDocId('all')}
              >
                <div>
                  <div className="ttl" style={{ fontSize: 'var(--t-base)' }}>
                    全部知识库文档源
                  </div>
                  <div className="meta">跨文档全库混合检索（470 chunks · 1024d）</div>
                </div>
                <Seal variant="quiet">全库</Seal>
              </div>

              {RAG_DOCUMENTS.map((doc, idx) => (
                <div
                  key={doc.id}
                  className="row"
                  style={{
                    gridTemplateColumns: '1fr auto',
                    background: selectedDocId === doc.id ? 'var(--paper-2)' : undefined,
                  }}
                  onClick={() => setSelectedDocId(doc.id)}
                >
                  <div>
                    <div className="eyebrow" style={{ marginBottom: '4px' }}>
                      0{idx + 1} · {doc.tag}
                    </div>
                    <div className="ttl" style={{ fontSize: 'var(--t-base)' }}>
                      {doc.fileName}
                    </div>
                    <div className="meta num" style={{ marginTop: '4px' }}>
                      {doc.chunkCount} chunks · {doc.dimension}d · 更新 {doc.updatedAt}
                    </div>
                  </div>
                  {selectedDocId === doc.id && <Seal>已筛选</Seal>}
                </div>
              ))}
            </div>

            <div className="panel" style={{ marginTop: 'var(--s4)' }}>
              <div className="eyebrow" style={{ marginBottom: '10px' }}>
                能力语义标签网络（点击触发召回）
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {CAPABILITY_TAGS.map((tag) => (
                  <button
                    key={tag}
                    className="chip"
                    aria-pressed={ragQuery === tag}
                    onClick={() => runRecallTest(tag)}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gap: 'var(--s4)' }}>
            <div className="panel">
              <div className="eyebrow" style={{ marginBottom: '8px' }}>
                RAG Semantic Recall Tester · 实时语义召回测试
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '14px', alignItems: 'end' }}>
                <label className="field">
                  <span className="eyebrow">输入测试问句或技术指标</span>
                  <input
                    value={ragQuery}
                    onChange={(e) => setRagQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') runRecallTest();
                    }}
                    placeholder="输入如：交通信号灯自适应控制并发指标…"
                  />
                </label>
                <button className="btn primary" onClick={() => runRecallTest()}>
                  {recalling ? '召回计算中…' : '执行语义召回测试'}
                </button>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
                {PRESET_RAG_QUERIES.map((q) => (
                  <button
                    key={q}
                    className="chip"
                    aria-pressed={ragQuery === q}
                    onClick={() => runRecallTest(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>

              <div className="bar seal" style={{ marginTop: '14px' }}>
                <i style={{ width: recalling ? '38%' : '100%' }} />
              </div>
            </div>

            <div style={{ display: 'grid', gap: 'var(--s3)' }}>
              {recalledResults.map(({ chunk, score, matchedTerms }, idx) => (
                <div
                  key={chunk.id}
                  className="sheet"
                  style={{
                    maxWidth: 'none',
                    margin: 0,
                    padding: 'var(--s4)',
                    borderLeft: idx === 0 ? '3px solid var(--seal)' : '1px solid var(--line-strong)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span className="num" style={{ color: idx === 0 ? 'var(--seal)' : 'var(--ink)', fontWeight: 700 }}>
                        TOP 0{idx + 1}
                      </span>
                      <span className="eyebrow">
                        来源：{chunk.docName} · P.{chunk.page}
                      </span>
                    </div>
                    <span className="num" style={{ color: idx === 0 ? 'var(--seal)' : 'var(--ink)' }}>
                      余弦相似度 {score.toFixed(3)}
                    </span>
                  </div>

                  <div className={`bar ${idx === 0 ? 'seal' : ''}`} style={{ margin: '10px 0 12px' }}>
                    <i style={{ width: `${Math.round(score * 100)}%` }} />
                  </div>

                  <p style={{ fontSize: 'var(--t-sm)', lineHeight: 1.9, color: 'var(--ink)' }}>
                    {highlightText(chunk.content, matchedTerms)}
                  </p>
                </div>
              ))}
            </div>

            <div className="panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span className="eyebrow">2D Embedding Space · 1024维向量空间降维投影</span>
                <span className="eyebrow">
                  {hoveredChunkId ? `切片 ${hoveredChunkId}` : '墨点=语料切片 · 朱点=Top-3召回 · 金菱形=查询向量'}
                </span>
              </div>
              <svg viewBox="0 0 420 170" style={{ width: '100%', height: 'auto', display: 'block', background: 'var(--paper)' }}>
                {[25, 50, 75].map((p) => (
                  <g key={p}>
                    <line x1="0" x2="420" y1={(p / 100) * 170} y2={(p / 100) * 170} stroke="rgba(21,18,15,.08)" />
                    <line y1="0" y2="170" x1={(p / 100) * 420} x2={(p / 100) * 420} stroke="rgba(21,18,15,.08)" />
                  </g>
                ))}
                {recalledResults.map(({ chunk }) => (
                  <line
                    key={`link-${chunk.id}`}
                    x1={(queryPoint.x / 100) * 420}
                    y1={(queryPoint.y / 100) * 170}
                    x2={(chunk.vecX / 100) * 420}
                    y2={(chunk.vecY / 100) * 170}
                    stroke="#C8321C"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                ))}
                {RAG_CHUNKS.map((chunk) => {
                  const hit = topIds.has(chunk.id);
                  const cx = (chunk.vecX / 100) * 420;
                  const cy = (chunk.vecY / 100) * 170;
                  return (
                    <g
                      key={chunk.id}
                      onMouseEnter={() => setHoveredChunkId(`${chunk.id} · ${chunk.docName} P.${chunk.page}`)}
                      onMouseLeave={() => setHoveredChunkId(null)}
                    >
                      <circle
                        cx={cx}
                        cy={cy}
                        r={hit ? 5.5 : 3.5}
                        fill={hit ? '#C8321C' : '#4B453C'}
                        stroke="#F2EEE4"
                        strokeWidth="1.2"
                      />
                      {hit && (
                        <text
                          x={cx + 8}
                          y={cy + 3}
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                          fill="#C8321C"
                        >
                          {chunk.id}
                        </text>
                      )}
                    </g>
                  );
                })}
                <polygon
                  points={`${(queryPoint.x / 100) * 420},${(queryPoint.y / 100) * 170 - 7} ${(queryPoint.x / 100) * 420 + 7},${(queryPoint.y / 100) * 170} ${(queryPoint.x / 100) * 420},${(queryPoint.y / 100) * 170 + 7} ${(queryPoint.x / 100) * 420 - 7},${(queryPoint.y / 100) * 170}`}
                  fill="#C9A15A"
                  stroke="#15120F"
                  strokeWidth="1.2"
                />
              </svg>
            </div>
          </div>
        </section>
      )}

      <Drawer
        open={Boolean(previewCert)}
        eyebrow={previewCert?.category}
        title={previewCert?.name || ''}
        onClose={() => setPreviewCert(null)}
      >
        {previewCert && (
          <>
            <div className="panel" style={{ marginBottom: 'var(--s4)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: 'var(--t-sm)' }}>
                <input
                  type="checkbox"
                  checked={watermarkOn}
                  onChange={(e) => setWatermarkOn(e.target.checked)}
                />
                <span>启用“仅用于指定项目投标”防盗用动态斜纹水印</span>
              </label>

              <label className="field" style={{ marginTop: '12px' }}>
                <span className="eyebrow">绑定目标投标项目</span>
                <select value={watermarkProjectId} onChange={(e) => setWatermarkProjectId(e.target.value)}>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} · {p.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="cert watermark-stage" style={{ minHeight: '280px' }}>
              <span className="eyebrow">{previewCert.category}</span>
              <h3 style={{ font: '900 var(--t-xl)/1.35 var(--f-display)', margin: '12px 0' }}>{previewCert.name}</h3>
              <p style={{ fontSize: 'var(--t-sm)', color: 'var(--ink-2)', lineHeight: 1.8 }}>{previewCert.scope}</p>
              <div style={{ marginTop: '24px', display: 'grid', gap: '6px', fontSize: 'var(--t-sm)' }}>
                <div className="num">证书编号：{previewCert.certNo}</div>
                <div>发证机构：{previewCert.issuer}</div>
                <div className="num">有效期限：至 {previewCert.validUntil}</div>
              </div>

              <img
                src={officialSealUrl}
                alt=""
                width={96}
                height={96}
                style={{
                  position: 'absolute',
                  right: '20px',
                  bottom: '18px',
                  opacity: 0.88,
                  mixBlendMode: 'multiply',
                }}
              />

              {watermarkOn && (
                <div className="watermark-overlay" aria-label="防盗用斜纹水印">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <span key={idx}>
                      仅用于「{targetWatermarkProject?.title.slice(0, 10)}…」投标 · KaiDo智采
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div style={{ marginTop: 'var(--s4)', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button
                className="btn primary"
                onClick={() =>
                  showToast(
                    watermarkOn
                      ? `已导出带「${targetWatermarkProject?.code}」防盗水印的合规扫描件`
                      : `已导出「${previewCert.name}」原件扫描件`
                  )
                }
              >
                导出高清扫描件
              </button>
              <button className="btn" onClick={() => setPreviewCert(null)}>
                完成核验
              </button>
            </div>
          </>
        )}
      </Drawer>

      <Drawer
        open={uploadOpen}
        eyebrow="OCR Credential Ingestion"
        title="模拟上传新资质证件（OCR 识别）"
        onClose={() => setUploadOpen(false)}
      >
        <div className="dropzone over" style={{ textAlign: 'center', padding: 'var(--s5)', marginBottom: 'var(--s4)' }}>
          <div className="eyebrow">PDF / JPG / PNG 扫描件识别</div>
          <p style={{ fontSize: 'var(--t-sm)', color: 'var(--ink-2)', marginTop: '8px' }}>
            自动提取证书编号、发证机构、许可范围与有效期至
          </p>
        </div>

        <div style={{ display: 'grid', gap: '16px' }}>
          <label className="field">
            <span className="eyebrow">资质分类标签</span>
            <input value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)} />
          </label>
          <label className="field">
            <span className="eyebrow">证书名称</span>
            <input value={uploadName} onChange={(e) => setUploadName(e.target.value)} />
          </label>
        </div>

        {ocrRunning && (
          <div style={{ marginTop: '20px' }}>
            <div className="eyebrow" style={{ marginBottom: '6px' }}>
              OCR 版面识别与有效性核验 · {ocrProgress}%
            </div>
            <div className="bar seal">
              <i style={{ width: `${ocrProgress}%` }} />
            </div>
          </div>
        )}

        <div style={{ marginTop: 'var(--s5)', display: 'flex', gap: '12px' }}>
          <button className="btn primary" disabled={ocrRunning} onClick={handleOcrUpload}>
            {ocrRunning ? 'OCR 解析入库中…' : '启动 OCR 识别并归档'}
          </button>
          <button className="btn" onClick={() => setUploadOpen(false)}>
            取消
          </button>
        </div>
      </Drawer>
    </>
  );
}
