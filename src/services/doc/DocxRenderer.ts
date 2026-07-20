// ============================================================================
// DocxRenderer —— 用 docx 库把 GeneratedDoc 渲染为可下载的 .docx
// 红字字段使用 #DC2626 字 + #FEE2E2 浅红底（interaction-spec §6.2）。
// ============================================================================

import {
  Document,
  Packer,
  Paragraph,
  HeadingLevel,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  ShadingType,
  BorderStyle,
  type ISectionOptions,
} from 'docx';
import type { GeneratedDoc, SectionNode } from '../../types';

const RED = 'DC2626';
const RED_BG = 'FEE2E2';

function headingLevel(level: number): (typeof HeadingLevel)[keyof typeof HeadingLevel] {
  if (level <= 1) return HeadingLevel.HEADING_1;
  if (level === 2) return HeadingLevel.HEADING_2;
  if (level === 3) return HeadingLevel.HEADING_3;
  return HeadingLevel.HEADING_4;
}

function buildParagraph(node: SectionNode): Paragraph {
  if (node.filled && node.value) {
    return new Paragraph({ children: [new TextRun({ text: node.value, break: 1 })] });
  }
  // 未填：红字占位（保留离线续填）
  const hint = node.redHint || node.placeholder || '需填写';
  return new Paragraph({
    children: [
      new TextRun({
        text: hint,
        color: RED,
        shading: { type: ShadingType.SOLID, fill: RED_BG },
        break: 1,
      }),
    ],
  });
}

function buildTable(node: SectionNode): Table {
  const rows = (node.rows ?? []).map(
    (row) =>
      new TableRow({
        children: row.map(
          (cell) =>
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
                bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
                left: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
                right: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
              },
              children: [
                new Paragraph({
                  children: [
                    cell.filled && cell.value
                      ? new TextRun({ text: cell.value })
                      : new TextRun({
                          text: cell.placeholder || cell.value || '需填写',
                          color: cell.filled ? undefined : RED,
                          shading: cell.filled
                            ? undefined
                            : { type: ShadingType.SOLID, fill: RED_BG },
                        }),
                  ],
                }),
              ],
            }),
        ),
      }),
  );
  return new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } });
}

function buildNode(node: SectionNode): (Paragraph | Table)[] {
  if (node.type === 'heading') {
    const head = new Paragraph({ text: node.title, heading: headingLevel(node.level) });
    const children = (node.children ?? []).flatMap((c) => buildNode(c));
    return [head, ...children];
  }
  if (node.type === 'table') {
    return [buildTable(node)];
  }
  return [buildParagraph(node)];
}

/** 渲染 GeneratedDoc → docx Blob。 */
export async function renderDocx(doc: GeneratedDoc): Promise<Blob> {
  const children = doc.sections.flatMap((s) => buildNode(s));

  const section: ISectionOptions = {
    children: [
      new Paragraph({ text: doc.templateName, heading: HeadingLevel.TITLE }),
      new Paragraph({
        children: [
          new TextRun({ text: `版本 ${doc.version} · 完成度 ${Math.round(doc.completion * 100)}%`, italics: true, color: '64748B' }),
        ],
      }),
      ...children,
    ],
  };

  const document = new Document({ sections: [section] });
  return Packer.toBlob(document);
}
