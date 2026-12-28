import { useMemo } from 'react';
import scrollUrl from '../../assets/objects/scroll.svg';
import stampBiaoUrl from '../../assets/objects/stamp-biao.svg';
import { Dot, Drawer, Seal } from '../../components/ui';

const STATUS_LABELS: Record<string, string> = {
  done: '已完成',
  writing: 'AI 编写中',
  todo: '待完善',
};

export function ExportPreviewDrawer({
  open,
  onClose,
  projectTitle,
  projectCode,
  tenderer,
  outlineNodes,
  deviationRows,
  totalWordCount,
  onConfirmExport,
}: {
  open: boolean;
  onClose: () => void;
  projectTitle: string;
  projectCode: string;
  tenderer: string;
  outlineNodes: {
    id: string;
    code: string;
    title: string;
    status: string;
    linkedScore: number;
  }[];
  deviationRows: {
    id: string;
    type: '技术' | '商务';
    clauseNo: string;
    requirement: string;
    response: string;
    deviation: '无偏离' | '正偏离';
  }[];
  totalWordCount: number;
  onConfirmExport: () => void;
}) {
  const tocEntries = useMemo(() => {
    let currentPage = 3;
    return outlineNodes.map((node) => {
      const startPage = currentPage;
      const span = node.status === 'done' ? 12 : node.status === 'writing' ? 9 : 6;
      currentPage += span;
      return {
        ...node,
        startPage,
        statusLabel: STATUS_LABELS[node.status] ?? node.status,
      };
    });
  }, [outlineNodes]);

  const estimatedPages = useMemo(() => {
    const last = tocEntries[tocEntries.length - 1];
    return last ? last.startPage + 8 : 68;
  }, [tocEntries]);

  return (
    <Drawer
      open={open}
      eyebrow="Typeset & Export · 成品标书排版预览"
      title="宣纸成品标书排版与导出预览"
      onClose={onClose}
    >
      <div className="bw-export-preview bw-scroll-unroll">
        {/* 顶部卷轴序带 */}
        <div className="bw-export-banner">
          <img
            src={scrollUrl}
            alt="标书卷轴装饰"
            className="bw-export-scroll-thumb"
          />
          <div className="bw-export-banner-meta">
            <div className="eyebrow">AUTOMATIC TYPESETTING READY</div>
            <div className="bw-export-summary">
              自动编排 <b className="num">{estimatedPages}</b> 页 · 总字数{' '}
              <b className="num">{totalWordCount.toLocaleString()}</b> 字 · 偏离条款{' '}
              <b className="num">{deviationRows.length}</b> 项（零负偏离）
            </div>
          </div>
          <span className="seal quiet">正本 · A4</span>
        </div>

        {/* 1. .sheet 宣纸封面 */}
        <section className="sheet bw-export-sheet" aria-label="标书封面预览">
          <div className="bw-cover-top">
            <span className="eyebrow">PROJECT CODE · {projectCode}</span>
            <span className="mono bw-cover-copyno">正本 · 第 01 / 01 册</span>
          </div>

          <div className="bw-cover-body">
            <div className="bw-cover-doc-type">技 术 投 标 文 件</div>
            <h3 className="bw-cover-title">{projectTitle}</h3>

            <dl className="bw-cover-meta">
              <div>
                <dt>招标人</dt>
                <dd>{tenderer}</dd>
              </div>
              <div>
                <dt>项目编号</dt>
                <dd className="mono">{projectCode}</dd>
              </div>
              <div>
                <dt>投标人</dt>
                <dd>凯度智采数字科技有限公司（盖章）</dd>
              </div>
              <div>
                <dt>编制规模</dt>
                <dd className="mono">
                  {totalWordCount.toLocaleString()} 字 · {estimatedPages} 页（含偏离表与拓扑图）
                </dd>
              </div>
            </dl>
          </div>

          <div className="bw-cover-footer">
            <div>
              <div className="bw-cover-sign-label">法定代表人或授权委托人签章</div>
              <div className="bw-cover-sign-line">二〇二六年十二月 · 电子签章校验有效</div>
            </div>
            <img
              src={stampBiaoUrl}
              alt="标字朱印落款"
              className="bw-export-stamp"
            />
          </div>
        </section>

        {/* 2. 自动页码目录 */}
        <section className="bw-export-section">
          <div className="bw-export-section-head">
            <span className="eyebrow">TABLE OF CONTENTS · 自动页码目录</span>
            <span className="mono bw-export-hint">目录页码随正文实时重排</span>
          </div>
          <table className="tbl">
            <thead>
              <tr>
                <th>章节</th>
                <th>目录标题</th>
                <th>完稿状态</th>
                <th className="r">关联分值</th>
                <th className="r">起始页</th>
              </tr>
            </thead>
            <tbody>
              {tocEntries.map((item) => (
                <tr key={item.id}>
                  <td className="mono">{item.code}</td>
                  <td>{item.title}</td>
                  <td>
                    <Dot
                      status={
                        item.status === 'done'
                          ? 'ok'
                          : item.status === 'writing'
                            ? 'ai'
                            : 'warn'
                      }
                    >
                      {item.statusLabel}
                    </Dot>
                  </td>
                  <td className="r mono">{item.linkedScore} 分</td>
                  <td className="r mono">
                    P.{String(item.startPage).padStart(2, '0')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* 3. 技术/商务偏离汇总表 */}
        <section className="bw-export-section">
          <div className="bw-export-section-head">
            <span className="eyebrow">DEVIATION SUMMARY · 《技术/商务偏离汇总表》</span>
            <span className="mono bw-export-hint">
              共 {deviationRows.length} 条响应
            </span>
          </div>
          <table className="tbl bw-dev-table">
            <thead>
              <tr>
                <th>条款号</th>
                <th>招标要求</th>
                <th>投标响应</th>
                <th className="r">偏离结论</th>
              </tr>
            </thead>
            <tbody>
              {deviationRows.map((row) => (
                <tr key={row.id}>
                  <td className="mono bw-dev-clause">
                    <div>{row.clauseNo}</div>
                    <span className="bw-dev-type">{row.type}</span>
                  </td>
                  <td>{row.requirement}</td>
                  <td>{row.response}</td>
                  <td className="r bw-dev-status">
                    {row.deviation === '正偏离' ? (
                      <Seal>正偏离</Seal>
                    ) : (
                      <Dot status="ok">无偏离</Dot>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* 4. 底部操作栏 */}
        <div className="bw-drawer-footer">
          <button type="button" className="btn primary" onClick={onConfirmExport}>
            下载 .docx 成品标书
          </button>
          <button type="button" className="btn" onClick={onConfirmExport}>
            导出打印 .pdf
          </button>
          <button type="button" className="btn" onClick={onClose}>
            关闭
          </button>
        </div>
      </div>
    </Drawer>
  );
}
