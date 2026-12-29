import { useMemo, useState } from 'react';
import { Dot, Drawer, Seal } from '@/components/ui';

export interface DeviationRow {
  id: string;
  type: '技术' | '商务';
  clauseNo: string;
  requirement: string;
  response: string;
  deviation: '无偏离' | '正偏离';
}

export const DEFAULT_DEVIATION_ROWS: DeviationRow[] = [
  {
    id: 'dev-1',
    type: '技术',
    clauseNo: '★ 5.2.1',
    requirement: '系统核心引擎支持高并发接入，吞吐量 ≥ 80,000 TPS，端到端时延 ≤ 200ms。',
    response: '实测吞吐量 ≥ 120,000 TPS，端到端响应时延 < 150ms，附权威第三方压测报告。',
    deviation: '正偏离',
  },
  {
    id: 'dev-2',
    type: '技术',
    clauseNo: '★ 5.3.4',
    requirement: '提供同城双活灾备架构，RTO ≤ 60s，RPO = 0。',
    response: '采用国产信创双活架构，断纤容灾切换实测 RTO ≤ 28s，RPO = 0。',
    deviation: '正偏离',
  },
  {
    id: 'dev-3',
    type: '技术',
    clauseNo: '5.4.2',
    requirement: '满足信息系统等保三级及国密 SM3/SM4 安全规范。',
    response: '全链路采用 SM4-GCM 信封加密与 SM3 哈希防篡改审计链，完全响应。',
    deviation: '无偏离',
  },
  {
    id: 'dev-4',
    type: '商务',
    clauseNo: '★ 2.1.3',
    requirement: '项目总工期 180 日历天，质保期 36 个月。',
    response: '承诺 180 日历天内竣工终验，提供 36 个月免费驻场质保与 2 小时应急到场。',
    deviation: '无偏离',
  },
  {
    id: 'dev-5',
    type: '商务',
    clauseNo: '2.4.1',
    requirement: '投标有效期不少于 90 日历天，投标保证金从基本户转出。',
    response: '投标有效期响应 90 日历天，附基本户保证金回单及加盖公章声明。',
    deviation: '无偏离',
  },
];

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
  rows: DeviationRow[];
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
        <button type="button" className="chip" aria-pressed={filter === '全部'} onClick={() => setFilter('全部')}>
          全部 ({rows.length})
        </button>
        <button type="button" className="chip" aria-pressed={filter === '技术'} onClick={() => setFilter('技术')}>
          技术条款 ({rows.filter((r) => r.type === '技术').length})
        </button>
        <button type="button" className="chip" aria-pressed={filter === '商务'} onClick={() => setFilter('商务')}>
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
                  {row.deviation === '正偏离' ? <Seal>正偏离</Seal> : <Dot status="ok">无偏离</Dot>}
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
