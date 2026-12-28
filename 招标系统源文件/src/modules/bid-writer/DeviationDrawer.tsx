import { useMemo, useState } from 'react';
import { Dot, Drawer, Seal } from '../../components/ui';

type DeviationFilter = '全部' | '技术' | '商务';

export function DeviationDrawer({
  open,
  onClose,
  rows,
  activeNodeTitle,
  onInsertToChapter,
}: {
  open: boolean;
  onClose: () => void;
  rows: {
    id: string;
    type: '技术' | '商务';
    clauseNo: string;
    requirement: string;
    response: string;
    deviation: '无偏离' | '正偏离';
  }[];
  activeNodeTitle: string;
  onInsertToChapter: () => void;
}) {
  const [filter, setFilter] = useState<DeviationFilter>('全部');

  const filteredRows = useMemo(() => {
    if (filter === '全部') return rows;
    return rows.filter((row) => row.type === filter);
  }, [rows, filter]);

  const positiveCount = useMemo(
    () => rows.filter((row) => row.deviation === '正偏离').length,
    [rows]
  );

  return (
    <Drawer
      open={open}
      eyebrow="Deviation Matrix · 技术与商务偏离表生成"
      title="《技术 / 商务条款偏离响应表》"
      onClose={onClose}
    >
      <div className="bw-drawer-meta">
        <div>
          <span className="eyebrow">TARGET CHAPTER · 拟插入章节</span>
          <div className="bw-drawer-target">{activeNodeTitle}</div>
        </div>
        <div className="bw-drawer-stats mono">
          <span>共 {rows.length} 项</span>
          <span>·</span>
          <span className="bw-seal-text">正偏离 {positiveCount} 项</span>
          <span>·</span>
          <span>负偏离 0 项</span>
        </div>
      </div>

      <div className="bw-dev-filters" role="group" aria-label="偏离表条款筛选">
        <button
          type="button"
          className="chip"
          aria-pressed={filter === '全部'}
          onClick={() => setFilter('全部')}
        >
          全部 ({rows.length})
        </button>
        <button
          type="button"
          className="chip"
          aria-pressed={filter === '技术'}
          onClick={() => setFilter('技术')}
        >
          技术条款 ({rows.filter((r) => r.type === '技术').length})
        </button>
        <button
          type="button"
          className="chip"
          aria-pressed={filter === '商务'}
          onClick={() => setFilter('商务')}
        >
          商务条款 ({rows.filter((r) => r.type === '商务').length})
        </button>
      </div>

      <div className="bw-dev-table-wrap">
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
            {filteredRows.map((row) => (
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
      </div>

      <div className="bw-drawer-footer">
        <button type="button" className="btn primary" onClick={onInsertToChapter}>
          一键插入当前章节正文
        </button>
        <button type="button" className="btn" onClick={onClose}>
          关闭
        </button>
      </div>
    </Drawer>
  );
}
