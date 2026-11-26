import type { RadarProject, TenderAnalysisData } from './types';

export const PRIMARY_TENDER_ANALYSIS: TenderAnalysisData = {
  projectId: 'PRJ-2026-001',
  fileName: '《某市智慧交通综合管控平台二期招标文件.pdf》',
  totalPages: 118,
  fileSize: '4.6 MB',
  profile: {
    budget: '¥ 1,450.00 万',
    ceilingPrice: '¥ 1,450.00 万（超限价作无效标）',
    deposit: '¥ 28.00 万元',
    depositAccount: '某市公共资源交易中心专户 3301 0401 **** 8821',
    depositDeadline: '2026.11.27 17:00 前到账',
    duration: '180 日历天（含联调与试运行）',
    warranty: '终验合格之日起 36 个月免费运维',
    paymentStages: [
      { label: '签约预付', pct: 30 },
      { label: '初验上线', pct: 40 },
      { label: '终验交付', pct: 25 },
      { label: '质保尾款', pct: 5 },
    ],
    difficultyIndex: '中高（技术与现场演示决定胜负）',
    aiVerdict:
      '本项目技术分占比 55%（其中现场实时计算原型演示独揽 12 分），商务资质门槛与我司 CMMI5、电子与智能化壹级高度契合。核心胜负手在于：高并发路口毫秒级信号配时算法响应论证，以及规避投标有效期（90天）与项目经理近 3 个月社保等 8 项实质性废标红线。',
  },
  pages: [
    {
      pageNumber: 1,
      chapterTitle: '封面 · 招标公告摘要',
      paragraphs: [
        {
          id: 'p1-1',
          text: '项目编号：KD-ZJ-20260118 ｜ 采购方式：公开招标 ｜ 电子不见面开标',
        },
        {
          id: 'p1-2',
          text: '某市智慧交通综合管控平台二期建设项目 招标文件（2026 年 11 月版）。招标人：某市公安局交通警察支队；招标代理机构：KaiDo智采招标代理有限公司。',
        },
        {
          id: 'p1-3',
          text: '本项目涵盖主城区 420 处路口边缘感知网关接入、全域交通态势感知引擎、自适应信号配时中台及双活数据中心容灾扩容建设。',
        },
      ],
    },
    {
      pageNumber: 6,
      chapterTitle: '第一章 投标人须知前附表',
      paragraphs: [
        {
          id: 'p6-1',
          clauseId: 'cl-red-1',
          text: '★ 1.4.2 最高投标限价：人民币 1,450.00 万元。投标总报价超过最高投标限价或出现两个及以上不唯一报价的，评标委员会将直接否决其投标。',
        },
        {
          id: 'p6-2',
          clauseId: 'cl-red-2',
          text: '★ 1.6.1 投标有效期：自提交投标文件截止之日起 90 日历天。投标函中承诺的有效期短于 90 日历天的，作实质性不响应处理。',
        },
        {
          id: 'p6-3',
          clauseId: 'cl-red-3',
          text: '★ 1.7.3 联合体投标约定：本项目不接受联合体投标，不允许中标后对核心软件研发及系统集成部分进行违法分包或转包。',
        },
      ],
    },
    {
      pageNumber: 12,
      chapterTitle: '第二章 资格性审查硬性条件',
      paragraphs: [
        {
          id: 'p12-1',
          clauseId: 'cl-qual-1',
          text: '2.1.1 资质准入：投标人须具备有效的电子与智能化工程专业承包一级资质，以及 CMMI 5 级软件能力成熟度认证（须在有效期内并附官网核验截图）。',
        },
        {
          id: 'p12-2',
          clauseId: 'cl-qual-2',
          text: '2.2.3 同类业绩时间要求：须提供 2023 年 1 月 1 日至今（以合同签订日期为准）单个合同金额不低于 800 万元的地市级及以上智慧交通管控平台业绩至少 2 项，附合同关键页与验收报告。',
        },
        {
          id: 'p12-3',
          clauseId: 'cl-qual-3',
          text: '★ 2.3.2 拟派项目经理社保证明：拟任项目经理须具备一级注册建造师（机电或通信广电）或信息系统项目管理师（高级），并提供投标截止前连续近 3 个月（2026 年 8 月至 10 月）社保缴纳证明。',
        },
      ],
    },
    {
      pageNumber: 18,
      chapterTitle: '第三章 ★ 实质性响应与废标红线条款',
      paragraphs: [
        {
          id: 'p18-1',
          clauseId: 'cl-red-4',
          text: '★ 3.1.4 电子签章与加密：电子投标文件须在投标函、法定代表人授权委托书及开标一览表处加盖投标人电子公章及法定代表人电子签章，并使用交易平台 CA 锁完成 SM4 国密加密上传。',
        },
        {
          id: 'p18-2',
          clauseId: 'cl-red-5',
          text: '★ 3.2.1 投标保证金缴纳：投标人须在 2026 年 11 月 27 日 17:00 前从基本存款账户向指定专户足额汇入人民币 28.00 万元保证金，备注项目编号，逾期或由个人账户代缴均作废标处理。',
        },
        {
          id: 'p18-3',
          text: '3.2.5 标书雷同与串标核查：电子清标系统将自动校验文档作者元数据、MAC 硬件指纹与正文语义相似度。不同投标人异常一致或核心非公有方案雷同率超过 60% 的，移交监管部门查处。',
        },
      ],
    },
    {
      pageNumber: 34,
      chapterTitle: '第四章 评标办法与评分标准（综合评分法 100 分）',
      paragraphs: [
        {
          id: 'p34-1',
          clauseId: 'cl-sc-1',
          text: '4.1.1 价格分计算（30 分）：采用低价优先法。满足招标文件要求且投标价格最低的有效投标报价为评标基准价，得满分 30 分；其余报价得分 = (评标基准价 / 投标报价) × 30，保留两位小数。',
        },
        {
          id: 'p34-2',
          clauseId: 'cl-sc-2',
          text: '4.2.1 总体架构与双活容灾设计（15 分）：重点考察微服务解耦能力、国产化信创全栈适配（鲲鹏/昇腾/麒麟）及双活数据中心 RTO ≤ 30 秒、RPO = 0 的容灾演练闭环方案。',
        },
        {
          id: 'p34-3',
          clauseId: 'cl-sc-3',
          text: '4.2.2 高并发交通流实时计算与原型演示（12 分）：要求支持 420 处路口 ≥ 10 万条/秒轨迹流实时计算、信号配时延迟 < 200ms，并结合现场系统演示评估交互完整度。',
        },
        {
          id: 'p34-4',
          clauseId: 'cl-sc-4',
          text: '4.2.3 核心业务功能与 AI 违法研判方案（10 分）：覆盖态势推演、拥堵根因溯源与视频结构化识别（准确率 ≥ 98.5%），要求逐条响应技术偏离表且无负偏离。',
        },
      ],
    },
    {
      pageNumber: 52,
      chapterTitle: '第五章 信息安全、信创与售后评分细则',
      paragraphs: [
        {
          id: 'p52-1',
          clauseId: 'cl-sc-5',
          text: '5.1.2 信息安全与等保三级保障（10 分）：提供公安部等保 2.0 三级合规架构、国密 SM2/SM4 链路加密及零信任 API 鉴权方案。',
        },
        {
          id: 'p52-2',
          clauseId: 'cl-sc-6',
          text: '5.2.1 售后运维与本地化驻场承诺（8 分）：提供 36 个月免费质保、2 小时现场响应及不少于 3 名驻场工程师排班与知识转移培训计划。',
        },
        {
          id: 'p52-3',
          clauseId: 'cl-sc-7',
          text: '5.3.1 商务同类业绩与企业资质加分（10 分）：除资格门槛 2 项外，每增加 1 项 800 万以上智慧交通业绩得 2.5 分（最高 7.5 分）；具备 ISO 27001 与 ITSS 二级以上另得 2.5 分。',
        },
        {
          id: 'p52-4',
          clauseId: 'cl-sc-8',
          text: '5.3.2 实施团队配置与资历（5 分）：核心架构师及 AI 算法负责人具备高级职称及大型交管平台交付经验者得满分。',
        },
      ],
    },
  ],
  clauses: [
    {
      id: 'cl-red-1',
      category: 'redline',
      tag: '废标红线',
      title: '投标总报价不得超过 1,450 万元最高限价',
      summary: '超出限价或出现多个不唯一报价将直接否决投标。',
      suggestion: '建议报价区间锁定 1,365 万 – 1,395 万，预留 4%–5% 安全边际并校验大小写一致。',
      pageNumber: 6,
      anchorId: 'p6-1',
    },
    {
      id: 'cl-red-2',
      category: 'redline',
      tag: '废标红线',
      title: '投标有效期必须 ≥ 90 日历天',
      summary: '投标函中承诺有效期短于 90 日历天作实质性不响应处理。',
      suggestion: 'AI 检测到历史模板常默认为 60 天，务必在标前合规体检中强制核验为 90 日历天。',
      pageNumber: 6,
      anchorId: 'p6-2',
    },
    {
      id: 'cl-red-3',
      category: 'redline',
      tag: '废标红线',
      title: '本项目不接受联合体投标及违规分包',
      summary: '必须以单一独立法人主体投标，核心研发与集成不可转包。',
      suggestion: '我司主资质齐全，采用独立投标主体即可，投标函附《非联合体及无分包承诺函》。',
      pageNumber: 6,
      anchorId: 'p6-3',
    },
    {
      id: 'cl-red-4',
      category: 'redline',
      tag: '废标红线',
      title: '电子公章、法人签章及 SM4 加密缺一不可',
      summary: '投标函、授权书、开标一览表须双签章并通过 CA 锁国密加密上传。',
      suggestion: '导出终稿后走电子签章核验清单，提前 2 小时演练 CA 锁在线解密测试。',
      pageNumber: 18,
      anchorId: 'p18-1',
    },
    {
      id: 'cl-red-5',
      category: 'redline',
      tag: '废标红线',
      title: '28 万元保证金须由基本户于 11.27 17:00 前到账',
      summary: '非基本账户转入或逾期到账直接作无效标。',
      suggestion: '建议提前 1 个工作日从公司基本户公对公汇出，并下载带银行回单章的凭证附入标书。',
      pageNumber: 18,
      anchorId: 'p18-2',
    },
    {
      id: 'cl-qual-1',
      category: 'qualification',
      tag: '资格准入',
      title: '电子与智能化壹级 + CMMI 5 级认证',
      summary: '两项资质均须在有效期内并附官方查询核验页。',
      suggestion: '已在「06 资质库」确认两证均有效，可直接一键加盖项目专用防盗水印引用。',
      pageNumber: 12,
      anchorId: 'p12-1',
    },
    {
      id: 'cl-qual-2',
      category: 'qualification',
      tag: '资格准入',
      title: '2023 年以来 ≥ 2 项 800 万以上智慧交通业绩',
      summary: '以合同签订日期为准，须同时附合同关键页与终验报告。',
      suggestion: '优先选用杭州二期（1,120 万）与宁波交管云（940 万）两份完整归档业绩。',
      pageNumber: 12,
      anchorId: 'p12-2',
    },
    {
      id: 'cl-qual-3',
      category: 'qualification',
      tag: '高危核验',
      title: '项目经理近 3 个月（2026.08–10）连续社保证明',
      summary: '需同时具备高级信息系统项目管理师或一级建造师执业资格。',
      suggestion: '系统预警：资质库当前社保截屏仅更新至 2026.08，请尽快补传 9–10 月明细！',
      pageNumber: 12,
      anchorId: 'p12-3',
    },
    {
      id: 'cl-sc-1',
      category: 'scoring',
      scoreGroup: '价格部分',
      tag: '高权重',
      title: '投标报价得分（低价优先基准价法）',
      summary: '以有效最低价为基准价得 30 分，其余按 (基准价/报价)×30 折算。',
      suggestion: '结合历史对手报价区间，1,368.5 万元可兼顾利润与 29.5+ 价格高分。',
      pageNumber: 34,
      anchorId: 'p34-1',
      score: 30,
    },
    {
      id: 'cl-sc-2',
      category: 'scoring',
      scoreGroup: '技术部分',
      tag: '高权重',
      title: '总体架构与双活容灾设计',
      summary: '微服务解耦、信创全栈适配、双活 RTO ≤ 30s / RPO = 0 容灾演练。',
      suggestion: '在编标台直接拖拽《双活容灾拓扑图（SVG）》并量化压测数据。',
      pageNumber: 34,
      anchorId: 'p34-2',
      score: 15,
    },
    {
      id: 'cl-sc-3',
      category: 'scoring',
      scoreGroup: '技术部分',
      tag: '高权重',
      title: '高并发交通流实时计算与原型演示',
      summary: '10 万条/秒轨迹流计算、配时响应 < 200ms 及现场交互演示。',
      suggestion: '重点扩写 Flink+Kafka 毫秒级流式管线章节，并附基准压测报表。',
      pageNumber: 34,
      anchorId: 'p34-3',
      score: 12,
    },
    {
      id: 'cl-sc-4',
      category: 'scoring',
      scoreGroup: '技术部分',
      tag: '高权重',
      title: '核心业务功能与 AI 违法研判方案',
      summary: '态势推演、拥堵溯源、视频结构化准确率 ≥ 98.5%，零负偏离。',
      suggestion: '引用《视频结构化引擎 V4.0 参数表》实现逐条正偏离响应。',
      pageNumber: 34,
      anchorId: 'p34-4',
      score: 10,
    },
    {
      id: 'cl-sc-5',
      category: 'scoring',
      scoreGroup: '技术部分',
      tag: '高权重',
      title: '信息安全与等保 2.0 三级方案',
      summary: '国密 SM2/SM4 加密传输、零信任接口鉴权及安全审计闭环。',
      suggestion: '引用等保三级合规设计蓝图与渗透测试自查表。',
      pageNumber: 52,
      anchorId: 'p52-1',
      score: 10,
    },
    {
      id: 'cl-sc-6',
      category: 'scoring',
      scoreGroup: '技术部分',
      tag: '高权重',
      title: '售后运维与本地化驻场承诺',
      summary: '36 个月质保、2 小时应急到场及 3 名本地驻场工程师排班。',
      suggestion: '附本地运维网点地址、备品备件清单及 7×24 SLA 承诺函。',
      pageNumber: 52,
      anchorId: 'p52-2',
      score: 8,
    },
    {
      id: 'cl-sc-7',
      category: 'scoring',
      scoreGroup: '商务部分',
      tag: '高权重',
      title: '同类业绩加分与体系认证',
      summary: '超出门槛后每项 800 万业绩 +2.5 分，ISO27001 + ITSS 二级 +2.5 分。',
      suggestion: '提交 5 份完整合同+验收单拿满 7.5 分，同步附上双体系证书拿满 10 分。',
      pageNumber: 52,
      anchorId: 'p52-3',
      score: 10,
    },
    {
      id: 'cl-sc-8',
      category: 'scoring',
      scoreGroup: '商务部分',
      tag: '标准项',
      title: '实施团队配置与核心资历',
      summary: '架构师、AI 算法负责人高级职称及大型交管项目交付履历。',
      suggestion: '突出主架构师 11 年交通大数据经验及 3 项省级标杆交付证明。',
      pageNumber: 52,
      anchorId: 'p52-4',
      score: 5,
    },
  ],
  qaPresets: [
    {
      id: 'qa-1',
      question: '本项目是否接受联合体投标？',
      answer:
        '不接受。根据第一章第 1.7.3 条实质性约定，本项目明确不接受联合体投标，且中标后严禁对核心软件研发及系统集成主体进行分包或转包。投标人须以单一独立法人主体独立响应全部资质门槛。',
      citationPage: 6,
      anchorId: 'p6-3',
    },
    {
      id: 'qa-2',
      question: '业绩合同的时间范围要求是什么？',
      answer:
        '须为 2023 年 1 月 1 日至今（以合同签订日期为准）签署的业绩。资格门槛要求至少 2 项单合同 ≥ 800 万元的地市级及以上智慧交通管控平台项目，且必须同时提供合同关键页与用户验收报告；商务加分项每多提供 1 项加 2.5 分（上限 7.5 分）。',
      citationPage: 12,
      anchorId: 'p12-2',
    },
    {
      id: 'qa-3',
      question: '报价得分的计算公式怎么算？',
      answer:
        '本项目价格分满分 30 分，采用低价优先法：通过初步评审且投标总价最低的有效报价作为评标基准价，得满分 30 分；其余有效投标人价格得分 = (评标基准价 ÷ 本单位投标报价) × 30，计算结果四舍五入保留两位小数。注意：超过 1,450 万元最高限价将直接作废标处理。',
      citationPage: 34,
      anchorId: 'p34-1',
    },
  ],
};

export function getTenderAnalysisForProject(project: RadarProject): TenderAnalysisData {
  if (project.id === PRIMARY_TENDER_ANALYSIS.projectId) {
    return PRIMARY_TENDER_ANALYSIS;
  }
  const budgetText = `¥ ${project.budget.toLocaleString('zh-CN')}.00 万`;
  const depositWan = Math.max(5, Math.round(project.budget * 0.02));
  return {
    ...PRIMARY_TENDER_ANALYSIS,
    projectId: project.id,
    fileName: `《${project.title}招标文件.pdf》`,
    profile: {
      ...PRIMARY_TENDER_ANALYSIS.profile,
      budget: budgetText,
      ceilingPrice: `${budgetText}（超限价作无效标）`,
      deposit: `¥ ${depositWan}.00 万元`,
      aiVerdict: `针对「${project.title}」（预算 ${budgetText}，招标人：${project.tenderer}），AI 匹配度达 ${project.aiMatchScore}%。建议围绕 ${project.industry} 核心交付能力与国产化安全方案构建高分技术标，并重点核验 8 项废标红线条款。`,
    },
    pages: PRIMARY_TENDER_ANALYSIS.pages.map((page, idx) =>
      idx === 0
        ? {
            ...page,
            paragraphs: [
              { id: 'p1-1', text: `项目编号：${project.code} ｜ 采购方式：${project.tenderType} ｜ 电子不见面开标` },
              { id: 'p1-2', text: `${project.title} 招标文件。招标人：${project.tenderer}；所属地区：${project.region} · ${project.city}。` },
              { id: 'p1-3', text: project.summary },
            ],
          }
        : page
    ),
  };
}
