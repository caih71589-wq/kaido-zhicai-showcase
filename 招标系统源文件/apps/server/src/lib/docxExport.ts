import { Document, Header, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import type { DbBidProject } from '../db/store.js';

/**
 * 真实 .docx 投标文件导出（含封面、目录提示、各章节正文及页眉水印）
 */
export async function generateBidDocxBuffer(
  bid: DbBidProject,
  orgName: string,
  exporterName: string
): Promise<Buffer> {
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const watermarkText = `仅用于 ${bid.title} 投标 · ${orgName} · ${exporterName} · ${nowStr}`;

  const children: Paragraph[] = [
    new Paragraph({
      text: bid.title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 240 },
    }),
    new Paragraph({
      children: [
        new TextRun({ text: `项目编号：${bid.code}`, bold: true }),
        new TextRun({ text: `    投标单位：${orgName}`, break: 1 }),
        new TextRun({ text: `投标报价：${bid.quoteWan.toFixed(2)} 万元（大写按开标一览表核对）`, break: 1 }),
        new TextRun({ text: `导出时间：${nowStr}    合规体检评分：${bid.complianceScore} 分`, break: 1 }),
      ],
      spacing: { after: 400 },
    }),
    new Paragraph({
      text: '一、章节目录与责任人汇总',
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 200, after: 160 },
    }),
    ...bid.sections.map(
      (s) =>
        new Paragraph({
          text: `${s.code} ${s.title}（对应分值 ${s.linkedScore} 分 · 责任人 ${s.assigneeName} · 版本 v${s.version}）`,
          spacing: { after: 80 },
        })
    ),
  ];

  for (const sec of bid.sections) {
    children.push(
      new Paragraph({
        text: `${sec.code} ${sec.title}`,
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 320, after: 160 },
      })
    );
    for (const p of sec.paragraphs) {
      if (p.heading) {
        children.push(
          new Paragraph({
            text: p.heading,
            heading: HeadingLevel.HEADING_2,
            spacing: { before: 160, after: 80 },
          })
        );
      }
      children.push(
        new Paragraph({
          text: p.text,
          spacing: { after: 140, line: 360 },
        })
      );
    }
  }

  children.push(
    new Paragraph({
      text: '附：21 项标前合规自查结论摘要',
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 320, after: 120 },
    }),
    ...bid.complianceRules.slice(0, 8).map(
      (r) =>
        new Paragraph({
          text: `[${r.status.toUpperCase()}] #${r.index} ${r.dimension} — ${r.title}`,
          spacing: { after: 60 },
        })
    )
  );

  const doc = new Document({
    sections: [
      {
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                children: [new TextRun({ text: watermarkText, color: '8E8678', size: 18 })],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
