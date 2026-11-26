import type { CollusionEdge, CollusionNode, ComplianceRule, DiffComparison, MetadataEvidence } from './types';

export const INITIAL_COMPLIANCE_RULES: ComplianceRule[] = [
  { id: 'r-01', index: 1, dimension: '废标红线', title: '最高投标限价校验（≤ 1,450 万元）', status: 'ok', scoreImpact: 0 },
  { id: 'r-02', index: 2, dimension: '废标红线', title: '非联合体独立投标声明核验', status: 'ok', scoreImpact: 0 },
  {
    id: 'r-03',
    index: 3,
    dimension: '废标红线',
    title: '投标有效期响应不一致（标书 60 天 vs 招标要求 90 天）',
    status: 'risk',
    diagnosis: '招标文件第 1.6.1 条要求投标有效期为 90 日历天，但当前标书第 3 页《投标函》中写为 60 日历天，触及一票否决废标红线。',
    fixActionLabel: 'AI 一键修正为 90 日历天',
    scoreImpact: 9,
  },
  { id: 'r-04', index: 4, dimension: '废标红线', title: '投标保证金（28 万元）基本户回单凭证', status: 'ok', scoreImpact: 0 },
  { id: 'r-05', index: 5, dimension: '废标红线', title: '技术规格偏离表无 ★ 项负偏离', status: 'ok', scoreImpact: 0 },
  { id: 'r-06', index: 6, dimension: '资质签章', title: '营业执照有效期限与统一社会信用代码', status: 'ok', scoreImpact: 0 },
  { id: 'r-07', index: 7, dimension: '资质签章', title: '电子与智能化工程专业承包一级资质核验', status: 'ok', scoreImpact: 0 },
  {
    id: 'r-08',
    index: 8,
    dimension: '资质签章',
    title: '项目经理社保证明缺失近 1 个月记录',
    status: 'warn',
    diagnosis: '当前附件为 2026 年 1–8 月社保缴纳清单，招标文件第 2.3.2 条要求提供截标前连续近 3 个月（含 2026 年 9–10 月）记录。',
    fixActionLabel: '标记已知晓并补传',
    secondaryAction: 'knowledge',
    scoreImpact: 5,
  },
  { id: 'r-09', index: 9, dimension: '资质签章', title: 'CMMI 5 级认证官网核验截图一致性', status: 'ok', scoreImpact: 0 },
  { id: 'r-10', index: 10, dimension: '资质签章', title: '法定代表人电子签章与授权委托书签字', status: 'ok', scoreImpact: 0 },
  { id: 'r-11', index: 11, dimension: '资质签章', title: '电子公章骑缝章与 CA 锁 SM4 加密校验', status: 'ok', scoreImpact: 0 },
  { id: 'r-12', index: 12, dimension: '报价校验', title: '开标一览表与分项报价表总价一致', status: 'ok', scoreImpact: 0 },
  { id: 'r-13', index: 13, dimension: '报价校验', title: '人民币大小写金额完全吻合（壹仟叁佰陆拾捌万伍仟元整）', status: 'ok', scoreImpact: 0 },
  { id: 'r-14', index: 14, dimension: '报价校验', title: '单价 × 数量算术逻辑无溢出或错行', status: 'ok', scoreImpact: 0 },
  { id: 'r-15', index: 15, dimension: '报价校验', title: '未出现低于成本价的异常恶意低价预警', status: 'ok', scoreImpact: 0 },
  { id: 'r-16', index: 16, dimension: '报价校验', title: '税率与增值税专用发票开具承诺清晰', status: 'ok', scoreImpact: 0 },
  { id: 'r-17', index: 17, dimension: '工期质保', title: '项目总工期响应（180 日历天）', status: 'ok', scoreImpact: 0 },
  { id: 'r-18', index: 18, dimension: '工期质保', title: '免费质保期承诺（36 个月）与付款节奏一致', status: 'ok', scoreImpact: 0 },
  { id: 'r-19', index: 19, dimension: '工期质保', title: '2 小时应急响应及 3 名本地驻场工程师承诺', status: 'ok', scoreImpact: 0 },
  { id: 'r-20', index: 20, dimension: '工期质保', title: '业绩合同关键页与验收报告签章清晰度', status: 'ok', scoreImpact: 0 },
  { id: 'r-21', index: 21, dimension: '工期质保', title: '文档元数据脱敏与跨标段文本雷同预查', status: 'ok', scoreImpact: 0 },
];

export const COLLUSION_NODES: CollusionNode[] = [
  { id: 'A', shortCode: 'A', bidderName: '智联科技有限公司', x: 96, y: 74, flagged: true },
  { id: 'B', shortCode: 'B', bidderName: '数科未来集团', x: 356, y: 66, flagged: false },
  { id: 'C', shortCode: 'C', bidderName: '云端数科有限公司', x: 320, y: 204, flagged: true },
  { id: 'D', shortCode: 'D', bidderName: '城市大脑科技', x: 108, y: 212, flagged: false },
];

export const COLLUSION_EDGES: CollusionEdge[] = [
  { from: 'A', to: 'C', suspicious: true, evidence: 'PDF 导出作者一致（Author: Admin_PC09）+ 上传 IP 归属同一 C 段网段' },
  { from: 'A', to: 'B', suspicious: false },
  { from: 'B', to: 'D', suspicious: false },
  { from: 'C', to: 'D', suspicious: false },
];

export const METADATA_EVIDENCE: MetadataEvidence[] = [
  { field: 'PDF 导出作者 (Author)', bidderA: 'Admin_PC09', bidderC: 'Admin_PC09', risk: true },
  { field: '标书上传出口 IP', bidderA: '112.17.240.38', bidderC: '112.17.240.41（同 C 段）', risk: true },
  { field: '网卡硬件指纹 (脱敏)', bidderA: 'E4:5F:01:**:9A:12', bidderC: 'E4:5F:01:**:9A:18（同批次）', risk: true },
  { field: '文档最终导出时间', bidderA: '2026-11-25 22:14:09', bidderC: '2026-11-25 22:18:42（差 4 分）', risk: true },
  { field: '编标工具版本', bidderA: 'WPS Office 12.1.0', bidderC: 'WPS Office 12.1.0', risk: false },
];

export const DIFF_COMPARISON: DiffComparison = {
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
