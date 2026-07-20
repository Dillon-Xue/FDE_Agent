// ============================================================================
// 模板替换契约校验 —— 真实端到端测试（v1.1.0，第三轮）
// 关键区别：本文件**不 mock parseDocx**，直接走真实 mammoth + jsdom 的 DOMParser，
// 跑完整“真实 docx 字节 → parseDocx → convertIr → 结构/锚点校验”链路。
// 目的：杜绝 mock 把“真实上传 docx 仍被 CONTRACT_STRUCTURE 拒绝”的真 Bug 掩盖。
//
// 复验背景：
//  - extractPlaceholder 若把括号剥掉（返回“字段”），真实表格单元格 placeholder 字段
//    就不含【】，而 collectPlaceholders 单元格分支要求占位符字段“含【】”才计数 → 真实 docx
//    被拒；mock parseDocx 直接把单元格 placeholder 设成带【】的 '【角色】'，完美绕过。
//  - 本文件用真实 parseDocx 解析“表格单元格文本 = 【字段】”的 docx，断言：
//      ① extractPlaceholder('【字段】') === '【字段】'（保留括号）
//      ② 真实解析出的表格单元格 placeholder 含【】（mock 无法伪造）
//      ③ validateContract(真实 docx, TARGET_ID).ok === true
// ============================================================================

import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { validateContract } from '../services/template/contractValidator';
import { parseDocx, extractPlaceholder } from '../services/doc/DocxParser';
import { REQUIRED_ANCHORS } from '../data/anchorRequirements';

// ---------------------------------------------------------------------------
// 最小真实 docx 构造器（与 contractValidator.test.ts 同款 XML 骨架，但**不 mock parseDocx**）
// ---------------------------------------------------------------------------

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/>
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="Heading 1"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="Heading 2"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="Heading 3"/></w:style>
</w:styles>`;

function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** 选一个带必需锚点的 templateId 与必需锚点标题（动态，避免硬编码失效）。 */
const REQUIRED_IDS = Object.keys(REQUIRED_ANCHORS).filter((id) => (REQUIRED_ANCHORS[id]?.length ?? 0) > 0);
const TARGET_ID = REQUIRED_IDS[0];
const REQUIRED_TITLES = REQUIRED_ANCHORS[TARGET_ID] ?? [];

/**
 * 构造真实 docx 字节：
 *  - 字体用白名单“宋体”（避免 WARN / EMBED）；
 *  - 含 REQUIRED_TITLES 的必需锚点标题（每个一行 Heading1）；
 *  - 含一个表格，某单元格文本为【字段】（SOP 模板典型表格占位符）；
 *  - 另加一个段落级【字段】占位符兜底。
 */
async function buildRealDocx(): Promise<Uint8Array> {
  const fontName = '宋体';
  const fontAttrs = `w:ascii="${fontName}" w:hAnsi="${fontName}" w:eastAsia="${fontName}"`;
  const parts: string[] = [];

  // 必需锚点标题（每个一行 Heading1）
  for (const t of REQUIRED_TITLES) {
    parts.push(
      `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>` +
        `<w:r><w:rPr><w:rFonts ${fontAttrs}/></w:rPr>` +
        `<w:t xml:space="preserve">${escapeXml(t)}</w:t></w:r></w:p>`,
    );
  }

  // 段落级占位符（兜底，确保即使表格解析异常也有占位符节点）
  parts.push(
    `<w:p><w:r><w:rPr><w:rFonts ${fontAttrs}/></w:rPr>` +
      `<w:t xml:space="preserve">【字段】</w:t></w:r></w:p>`,
  );

  // 表格：某单元格含【字段】（这是真实 SOP 模板最常见的表格占位符形态）
  parts.push(
    `<w:tbl>` +
      `<w:tr><w:tc><w:p><w:r><w:rPr><w:rFonts ${fontAttrs}/></w:rPr><w:t xml:space="preserve">表头</w:t></w:r></w:p></w:tc>` +
      `<w:tc><w:p><w:r><w:rPr><w:rFonts ${fontAttrs}/></w:rPr><w:t xml:space="preserve">【字段】</w:t></w:r></w:p></w:tc></w:tr>` +
      `<w:tr><w:tc><w:p><w:r><w:rPr><w:rFonts ${fontAttrs}/></w:rPr><w:t xml:space="preserve">张三</w:t></w:r></w:p></w:tc>` +
      `<w:tc><w:p><w:r><w:rPr><w:rFonts ${fontAttrs}/></w:rPr><w:t xml:space="preserve">负责人</w:t></w:r></w:p></w:tc></w:tr>` +
      `</w:tbl>`,
  );

  const docXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
    `<w:body>${parts.join('')}</w:body></w:document>`;

  const fontXml = `<w:fontTable xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:font w:name="${fontName}"><w:altName w:val="SimSun"/></w:font></w:fontTable>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', CONTENT_TYPES);
  zip.file('_rels/.rels', ROOT_RELS);
  zip.file('word/document.xml', docXml);
  zip.file('word/styles.xml', STYLES_XML);
  zip.file('word/_rels/document.xml.rels', DOC_RELS);
  zip.file('word/fontTable.xml', fontXml);

  return zip.generateAsync({ type: 'uint8array' });
}

// ---------------------------------------------------------------------------
// extractPlaceholder 归一化（保留【】）—— 纯函数单测
// ---------------------------------------------------------------------------

describe('extractPlaceholder 归一化（保留【】）', () => {
  it('【字段】 → 【字段】（保留括号，不再剥成“字段”）', () => {
    expect(extractPlaceholder('【字段】')).toBe('【字段】');
  });

  it('{{字段}} → 【字段】（{{}} 归一为【】）', () => {
    expect(extractPlaceholder('{{字段}}')).toBe('【字段】');
  });

  it('无占位符文本 → undefined', () => {
    expect(extractPlaceholder('普通文本无占位符')).toBeUndefined();
  });

  it('含前后缀的文本仍抽取内部并归一：您好 {{ 姓名 }}，欢迎 → 【姓名】', () => {
    expect(extractPlaceholder('您好 {{ 姓名 }}，欢迎')).toBe('【姓名】');
  });
});

// ---------------------------------------------------------------------------
// 真实端到端：不 mock parseDocx
// ---------------------------------------------------------------------------

describe('validateContract 真实 docx 端到端（不 mock parseDocx）', () => {
  it('真实解析：表格单元格【字段】被解析为带【】的 placeholder（mock 无法伪造）', async () => {
    const bytes = await buildRealDocx();
    const ir = await parseDocx(bytes.buffer as ArrayBuffer, TARGET_ID);
    const tableCellPlaceholder = ir.sections
      .filter((s) => s.type === 'table')
      .flatMap((s) => s.rows ?? [])
      .flat()
      .map((c) => c.placeholder)
      .find((p): p is string => !!p);
    // 关键断言：真实 mammoth 解析后，单元格 placeholder 字段**含【】**，
    // 这正是此前被 mock 掩盖、导致真实上传被拒的根因。
    expect(tableCellPlaceholder).toBe('【字段】');
  });

  it('含必需锚点标题 + 表格【】占位符 的真实 docx → validateContract ok=true', async () => {
    expect(TARGET_ID, '应有带必需锚点的 templateId').toBeTruthy();
    const bytes = await buildRealDocx();
    const res = await validateContract(bytes, TARGET_ID);
    // 若失败，打印问题便于定位（真实链路，不再被 mock 掩盖）
    if (!res.ok) {
      // eslint-disable-next-line no-console
      console.error('validateContract 失败 issues:', JSON.stringify(res.issues, null, 2));
    }
    expect(res.ok).toBe(true);
    expect(res.ir).toBeDefined();
    expect(res.issues.filter((i) => i.level === 'error').length).toBe(0);
  });

  it('真实 docx 用 {{字段}} 语法（表格单元格）也应被接受', async () => {
    // 复用构造器思路，但单元格用 {{字段}}
    const fontName = '宋体';
    const fontAttrs = `w:ascii="${fontName}" w:hAnsi="${fontName}" w:eastAsia="${fontName}"`;
    const headingParts = REQUIRED_TITLES.map(
      (t) =>
        `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>` +
        `<w:r><w:rPr><w:rFonts ${fontAttrs}/></w:rPr>` +
        `<w:t xml:space="preserve">${escapeXml(t)}</w:t></w:r></w:p>`,
    );
    const docXml =
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
      `<w:body>${headingParts.join('')}` +
      `<w:tbl><w:tr><w:tc><w:p><w:r><w:rPr><w:rFonts ${fontAttrs}/></w:rPr><w:t xml:space="preserve">表头</w:t></w:r></w:p></w:tc>` +
      `<w:tc><w:p><w:r><w:rPr><w:rFonts ${fontAttrs}/></w:rPr><w:t xml:space="preserve">{{字段}}</w:t></w:r></w:p></w:tc></w:tr></w:tbl>` +
      `</w:body></w:document>`;
    const fontXml = `<w:fontTable xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:font w:name="${fontName}"><w:altName w:val="SimSun"/></w:font></w:fontTable>`;
    const zip = new JSZip();
    zip.file('[Content_Types].xml', CONTENT_TYPES);
    zip.file('_rels/.rels', ROOT_RELS);
    zip.file('word/document.xml', docXml);
    zip.file('word/styles.xml', STYLES_XML);
    zip.file('word/_rels/document.xml.rels', DOC_RELS);
    zip.file('word/fontTable.xml', fontXml);
    const bytes = await zip.generateAsync({ type: 'uint8array' });

    const res = await validateContract(bytes, TARGET_ID);
    expect(res.ok).toBe(true);
    expect(res.ir).toBeDefined();
  });
});
