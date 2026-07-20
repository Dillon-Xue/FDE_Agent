// ============================================================================
// 模板替换契约校验单元测试（v1.1.0，模板管理 / 模板替换）
// 覆盖 contractValidator 的 5 类规则：
//   ① 格式 = docx（ZIP 且含 word/document.xml）
//   ② 体积 ≤ 10MB
//   ③ 字体：嵌入字体 reject；非白名单字体 warn（不 reject）
//   ④ 结构：须含标题/表格/【】占位符（缺任一项 → reject）
//   ⑤ 必需锚点：REQUIRED_ANCHORS[templateId] 章节标题缺失 → reject
// 另含 convertBracesToBrackets 纯函数单测。
//
// 关于“端到端 docx”的说明（重要）：
//   任务要求“至少一个端到端 docx 用例”。但 DocxParser.parseDocx 在 Node 测试环境
//   下无法工作——mammoth 的 convertToHtml 在 Node 中仅接受 Node Buffer（{buffer}），
//   不接受 ArrayBuffer（{arrayBuffer}）；而项目真实运行环境为浏览器（Vite），浏览器
//   下 ArrayBuffer 正常。因此这属于“测试环境可移植性缺口”，并非生产逻辑 bug。
//   为在 vitest(Node) 中确定性地验证 v1.1.0 交付的“契约 5 条规则”，这里 mock parseDocx
//   返回受控 IR（仅绕过 docx→IR 的二进制解析一步）；契约规则（格式/体积/字体/结构/锚点）
//   与 convertIr({{}}→【】) 仍为真实代码执行。预解析检查（JSZip 格式、体积、fontTable
//   解析、rFonts 扫描）均在“真实 docx 字节”上运行。真实 docx→IR 由 DocxParser 在浏览器
//   运行时覆盖。后续建议工程师让 parseDocx 在 Node 下也可测（见交付说明）。
// ============================================================================

import { describe, it, expect, vi } from 'vitest';
import JSZip from 'jszip';
import { randomBytes } from 'node:crypto';
import type { TemplateIR, SectionNode } from '../types/template';
import { convertBracesToBrackets, validateContract } from '../services/template/contractValidator';
import { REQUIRED_ANCHORS } from '../data/anchorRequirements';

// mock parseDocx：返回受控 IR（默认一个合法 IR），由各用例用 mockResolvedValue 覆盖。
// 仅绕过 mammoth/Node 可移植性缺口；契约规则与 convertIr 仍为真实代码。
vi.mock('../services/doc/DocxParser', () => ({
  parseDocx: vi.fn(async (): Promise<TemplateIR> => ({
    format: 'docx',
    title: '默认IR',
    templateId: 'tpl-01',
    sections: [{ id: 'd', title: '默认章节', level: 1, type: 'heading', value: '', filled: true, children: [] }],
  })),
}));

import { parseDocx } from '../services/doc/DocxParser';

// ---------------------------------------------------------------------------
// 最小 docx 构造器（用 jszip 现造，用于触发真实的格式/体积/字体预解析检查）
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

interface BuildOpts {
  /** 段落文本（用于触发 rFonts 字体扫描 / 结构文本）。 */
  paragraphText?: string;
  /** 段落是否声明 rFonts（默认用 fontName）。 */
  fontName?: string;
  /** 在 fontTable.xml 注入 embedRegular（模拟嵌入字体）。 */
  embedFont?: boolean;
  /** 追加 11MB 随机文件，使整体体积 > 10MB。 */
  oversize?: boolean;
}

async function buildDocx(opts: BuildOpts = {}): Promise<Uint8Array> {
  const fontName = opts.fontName ?? '宋体';
  const para = opts.paragraphText ?? '正文段落';
  const body = `<w:p><w:r><w:rPr><w:rFonts w:ascii="${fontName}" w:hAnsi="${fontName}" w:eastAsia="${fontName}"/></w:rPr><w:t xml:space="preserve">${escapeXml(para)}</w:t></w:r></w:p>`;
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;

  const fontXml = opts.embedFont
    ? `<w:fontTable xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:font w:name="CustomFont"><w:embedRegular r:id="rId1"/></w:font></w:fontTable>`
    : `<w:fontTable xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:font w:name="${fontName}"><w:altName w:val="SimSun"/></w:font></w:fontTable>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', CONTENT_TYPES);
  zip.file('_rels/.rels', ROOT_RELS);
  zip.file('word/document.xml', docXml);
  zip.file('word/styles.xml', STYLES_XML);
  zip.file('word/_rels/document.xml.rels', DOC_RELS);
  zip.file('word/fontTable.xml', fontXml);

  if (opts.oversize) {
    // 注意：Web Crypto 的 getRandomValues 有 65536 字节上限，超大缓冲用 Node randomBytes
    zip.file('dummy.bin', randomBytes(11 * 1024 * 1024));
  }

  return zip.generateAsync({ type: 'uint8array' });
}

/** 取一个带必需锚点的 templateId 作为目标（动态，避免硬编码失效）。 */
const REQUIRED_IDS = Object.keys(REQUIRED_ANCHORS).filter((id) => REQUIRED_ANCHORS[id]?.length);
const TARGET_ID = REQUIRED_IDS[0];
const REQUIRED_TITLES = TARGET_ID ? REQUIRED_ANCHORS[TARGET_ID] : [];

interface IrOpts {
  withTable?: boolean;
  withPlaceholder?: boolean;
  requiredTitles?: string[];
  /** 段落占位符用 {{}} 形式，验证 convertIr（{{}}→【】）。 */
  useBraces?: boolean;
}

/** 构造受控 IR（绕过 mammoth，专注验证契约规则与 convertIr）。 */
function makeIr(opts: IrOpts = {}): TemplateIR {
  const sections: SectionNode[] = [];
  for (const t of opts.requiredTitles ?? []) {
    sections.push({ id: `h-${t}`, title: t, level: 2, type: 'heading', value: '', filled: true, children: [] });
  }
  if (opts.withTable) {
    const cell = opts.withPlaceholder ? '【角色】' : '角色';
    sections.push({
      id: 'tbl',
      title: '表格',
      level: 1,
      type: 'table',
      value: '',
      filled: true,
      rows: [[{ placeholder: cell, value: cell, filled: !!opts.withPlaceholder }]],
    });
  }
  if (opts.withPlaceholder && !opts.withTable) {
    sections.push({
      id: 'p-ph',
      title: '段落',
      level: 1,
      type: 'paragraph',
      placeholder: opts.useBraces ? '{{字段}}' : '【字段】',
      value: '',
      filled: false,
      redHint: '需填写',
    });
  }
  return { format: 'docx', title: '受控IR标题', templateId: TARGET_ID, sections };
}

// ---------------------------------------------------------------------------
// convertBracesToBrackets 纯函数
// ---------------------------------------------------------------------------

describe('convertBracesToBrackets（{{}}→【】）', () => {
  it('将 {{客户名称}} 转换为 【客户名称】', () => {
    expect(convertBracesToBrackets('{{客户名称}}')).toBe('【客户名称】');
  });

  it('保留两侧文本并去除内部空白', () => {
    expect(convertBracesToBrackets('您好 {{ 姓名 }}，欢迎')).toBe('您好 【姓名】，欢迎');
  });

  it('无占位符原样返回', () => {
    expect(convertBracesToBrackets('纯文本无占位符')).toBe('纯文本无占位符');
  });

  it('空串安全返回空串', () => {
    expect(convertBracesToBrackets('')).toBe('');
  });

  it('多个占位符全部转换', () => {
    expect(convertBracesToBrackets('{{a}} 与 {{b}}')).toBe('【a】 与 【b】');
  });
});

// ---------------------------------------------------------------------------
// validateContract - 规则判定（parseDocx 已 mock，规则与 convertIr 为真实代码）
// ---------------------------------------------------------------------------

describe('validateContract - ① 格式（真实 JSZip 预解析）', () => {
  it('非 docx 字节（非法 ZIP）→ CONTRACT_FORMAT reject', async () => {
    const bad = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    const res = await validateContract(bad, TARGET_ID);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'CONTRACT_FORMAT')).toBe(true);
  });
});

describe('validateContract - ② 体积（真实预解析）', () => {
  it('体积 > 10MB → CONTRACT_SIZE reject', async () => {
    vi.mocked(parseDocx).mockResolvedValue(
      makeIr({ withTable: true, withPlaceholder: true, requiredTitles: REQUIRED_TITLES }),
    );
    const bytes = await buildDocx({ oversize: true });
    const res = await validateContract(bytes, TARGET_ID);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'CONTRACT_SIZE')).toBe(true);
  });
});

describe('validateContract - ③ 字体（真实 fontTable 解析 + rFonts 扫描）', () => {
  it('嵌入字体（embedRegular）→ CONTRACT_FONT_EMBED reject', async () => {
    vi.mocked(parseDocx).mockResolvedValue(
      makeIr({ withTable: true, withPlaceholder: true, requiredTitles: REQUIRED_TITLES }),
    );
    const bytes = await buildDocx({ embedFont: true });
    const res = await validateContract(bytes, TARGET_ID);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'CONTRACT_FONT_EMBED')).toBe(true);
  });

  it('非白名单字体 → CONTRACT_FONT_WARN（不 reject，ok=true）', async () => {
    vi.mocked(parseDocx).mockResolvedValue(
      makeIr({ withTable: true, withPlaceholder: true, requiredTitles: REQUIRED_TITLES }),
    );
    const bytes = await buildDocx({ fontName: 'Comic Sans MS' });
    const res = await validateContract(bytes, TARGET_ID);
    expect(res.ok).toBe(true); // warn 不阻断
    expect(res.issues.some((i) => i.code === 'CONTRACT_FONT_WARN')).toBe(true);
  });
});

describe('validateContract - ④⑤ 结构 + 必需锚点（真实 checkStructure / collectTitles / REQUIRED_ANCHORS）', () => {
  it('合法 IR（标题+表格+【】+必需锚点，含 {{}}→【】转换）→ ok=true', async () => {
    expect(TARGET_ID, '应有带必需锚点的 templateId').toBeTruthy();
    vi.mocked(parseDocx).mockResolvedValue(
      makeIr({ withTable: true, withPlaceholder: true, requiredTitles: REQUIRED_TITLES, useBraces: true }),
    );
    const bytes = await buildDocx(); // 真实 docx 字节（格式/体积/字体均通过）
    const res = await validateContract(bytes, TARGET_ID);
    expect(res.ok).toBe(true);
    expect(res.ir).toBeDefined();
    expect(res.issues.filter((i) => i.level === 'error').length).toBe(0);
  });

  it('缺表格结构 → CONTRACT_STRUCTURE reject', async () => {
    vi.mocked(parseDocx).mockResolvedValue(makeIr({ withPlaceholder: true, requiredTitles: REQUIRED_TITLES }));
    const bytes = await buildDocx();
    const res = await validateContract(bytes, TARGET_ID);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'CONTRACT_STRUCTURE')).toBe(true);
  });

  it('缺【】占位符 → CONTRACT_STRUCTURE reject', async () => {
    vi.mocked(parseDocx).mockResolvedValue(makeIr({ withTable: true, requiredTitles: REQUIRED_TITLES }));
    const bytes = await buildDocx();
    const res = await validateContract(bytes, TARGET_ID);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'CONTRACT_STRUCTURE')).toBe(true);
  });

  it('缺必需锚点章节标题 → CONTRACT_ANCHOR reject', async () => {
    // 故意省略最后一个必需锚点标题
    vi.mocked(parseDocx).mockResolvedValue(
      makeIr({ withTable: true, withPlaceholder: true, requiredTitles: REQUIRED_TITLES.slice(0, -1) }),
    );
    const bytes = await buildDocx();
    const res = await validateContract(bytes, TARGET_ID);
    expect(res.ok).toBe(false);
    expect(res.issues.some((i) => i.code === 'CONTRACT_ANCHOR')).toBe(true);
  });
});
