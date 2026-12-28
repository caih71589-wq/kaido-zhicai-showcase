export interface LawArticle {
  id: string;
  lawName: string;
  article: string;
  keywords: string[];
  text: string;
}

export const LAW_LIBRARY: LawArticle[] = [
  {
    id: 'law_zbtb_22',
    lawName: '《中华人民共和国招标投标法》',
    article: '第二十二条',
    keywords: ['潜在投标人', '保密', '标底', '名单', '数量'],
    text: '招标人不得向他人透露已获取招标文件的潜在投标人的名称、数量以及可能影响公平竞争的有关招标投标的其他情况。招标人设有标底的，标底必须保密。',
  },
  {
    id: 'law_zbtb_37',
    lawName: '《中华人民共和国招标投标法》',
    article: '第三十七条',
    keywords: ['评标委员会', '专家名单', '保密', '中标结果'],
    text: '评标委员会成员的名单在中标结果确定前应当保密。与投标人有利害关系的人不得进入相关项目的评标委员会；已经进入的应当更换。',
  },
  {
    id: 'law_zbtb_38',
    lawName: '《中华人民共和国招标投标法》',
    article: '第三十八条',
    keywords: ['评标', '保密', '独立评审', '干预'],
    text: '招标人应当采取必要的措施，保证评标在严格保密的情况下进行。任何单位和个人不得非法干预、影响评标的过程和结果。',
  },
  {
    id: 'law_tl_16',
    lawName: '《招标投标法实施条例》',
    article: '第十六条',
    keywords: ['发售期', '5日', '时限', '获取招标文件'],
    text: '资格预审文件或者招标文件的发售期不得少于 5 日。招标人发售资格预审文件、招标文件收取的费用应当限于补偿印刷、邮寄的成本支出，不得以营利为目的。',
  },
  {
    id: 'law_tl_32',
    lawName: '《招标投标法实施条例》',
    article: '第三十二条',
    keywords: ['排斥', '限制', '品牌', '特定行政区域', '业绩', '倾向性', '不合理条件'],
    text: '招标人不得以不合理的条件限制、排斥潜在投标人或者投标人。包括：指定特定的专利、商标、品牌、原产地或者供应商；以特定行政区域或者特定行业的业绩、奖项作为加分条件或者中标条件；限定特定组织形式或所有制形式等。',
  },
  {
    id: 'law_tl_40',
    lawName: '《招标投标法实施条例》',
    article: '第四十条',
    keywords: ['串通投标', '同一单位', '同一人', '异常一致', '规律性差异', '混装', '保证金'],
    text: '有下列情形之一的，视为投标人相互串通投标：（一）不同投标人的投标文件由同一单位或者个人编制；（二）不同投标人委托同一单位或者个人办理投标事宜；（三）不同投标人的投标文件载明的项目管理成员为同一人；（四）不同投标人的投标文件异常一致或者投标报价呈规律性差异；（五）不同投标人的投标文件相互混装；（六）不同投标人的投标保证金从同一单位或者个人的账户转出。',
  },
  {
    id: 'law_zfcg_22',
    lawName: '《中华人民共和国政府采购法》',
    article: '第二十二条',
    keywords: ['资格条件', '社保', '纳税', '重大违法记录'],
    text: '供应商参加政府采购活动应当具备独立承担民事责任的能力、良好的商业信誉和健全的财务会计制度、依法缴纳税收和社会保障资金的良好记录，以及参加政府采购活动前三年内无重大违法记录。',
  },
];

export function searchLawLibrary(query: string, topK = 4): LawArticle[] {
  const q = query.toLowerCase();
  const scored = LAW_LIBRARY.map((item) => {
    let score = 0;
    for (const kw of item.keywords) {
      if (q.includes(kw.toLowerCase())) score += 3;
    }
    if (q.includes(item.article)) score += 4;
    return { item, score };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((s) => s.item);
}
