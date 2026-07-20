// ============================================================================
// contractValidator —— 模板替换契约校验（v1.1.0，模板管理 / 模板替换）
// 上传 docx 替换内置模板前，做 5 类契约校验；通过后返回转换好的 IR。
// 占位符语法统一：【】——上传 docx 里 {{...}} 一律转成【...】（convertBracesToBrackets）。
// ============================================================================

import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import { parseDocx } from '../doc/DocxParser';
import { REQUIRED_ANCHORS } from '../../data/anchorRequirements';
import type { TemplateIR, SectionNode, Cell, ContractIssue, ContractResult } from '../../types/template';

/** 单文件大小上限：10MB。 */
const MAX_SIZE = 10 * 1024 * 1024;

/** 可安全使用的系统字体白名单（大小写不敏感；跨环境一致，无授权风险）。 */
const SAFE_FONTS = new Set<string>([
  '宋体', 'simsun', '新宋体', '宋体-简', '宋体-繁',
  '黑体', '微软雅黑', 'microsoft yahei', '等线', 'dengxian',
  '仿宋', 'fangsong', '楷体', 'kai',
  '方正', '华文', '思源', 'source han',
  'arial', 'times new roman', 'calibri', 'cambria', 'consolas',
  'segoe ui', 'tahoma', 'verdana', 'georgia', 'courier new',
  'tahoma', 'wingdings', 'symbol', 'webdings',
]);

/** 将 {{...}} 占位符统一转换为【...】。 */
export function convertBracesToBrackets(text: string): string {
  if (!text) return text;
  return text.replace(/\{\{\s*([^}]*?)\s*\}\}/g, (_m, inner: string) => `【${inner.trim()}】`);
}

/** 把 IR 文本字段（title/placeholder/value/guidance 与表格单元格）做 {{}}→【】 转换。 */
function convertIr(ir: TemplateIR): TemplateIR {
  const convCell = (c: Cell): Cell => ({
    ...c,
    placeholder: c.placeholder ? convertBracesToBrackets(c.placeholder) : c.placeholder,
    value: c.value ? convertBracesToBrackets(c.value) : c.value,
  });
  const convNode = (n: SectionNode): SectionNode => {
    const next: SectionNode = {
      ...n,
      title: convertBracesToBrackets(n.title),
      placeholder: n.placeholder ? convertBracesToBrackets(n.placeholder) : n.placeholder,
      value: n.value ? convertBracesToBrackets(n.value) : n.value,
      guidance: n.guidance ? convertBracesToBrackets(n.guidance) : n.guidance,
    };
    if (n.children) next.children = n.children.map(convNode);
    if (n.rows) next.rows = n.rows.map((r) => r.map(convCell));
    return next;
  };
  return { ...ir, sections: ir.sections.map(convNode) };
}

/** 收集全部节点标题（用于锚点校验）。 */
function collectTitles(sections: SectionNode[]): Set<string> {
  const set = new Set<string>();
  const dfs = (nodes: SectionNode[]): void => {
    for (const n of nodes) {
      if (n.title) set.add(n.title);
      if (n.children) dfs(n.children);
    }
  };
  dfs(sections);
  return set;
}

/**
 * 统计“占位符节点”数量。
 * 判定规则：占位符字段**含【】**才算占位符（convertIr 已将 {{}}→【】，故同时覆盖）。
 *  - 段落级占位符：节点本身 type==='placeholder'，或占位符字段含【】；
 *  - 表格单元格占位符：placeholder 字段含【】才计数（避免把无括号普通文本或已填内容误判为占位符）。
 */
function collectPlaceholders(sections: SectionNode[]): number {
  let count = 0;
  const dfs = (nodes: SectionNode[]): void => {
    for (const n of nodes) {
      // 段落级占位符：节点本身 type==='placeholder'，或占位符字段含【】（convertIr 已将 {{}} 转为【】）
      if (n.type === 'placeholder' || (n.placeholder && n.placeholder.includes('【'))) count += 1;
      if (n.type === 'table' && n.rows) {
        for (const row of n.rows) {
          for (const c of row) {
            // 单元格占位符：占位符字段含【】才计数（避免把无括号普通文本或已填内容误判为占位符）
            if (c.placeholder && c.placeholder.includes('【')) count += 1;
          }
        }
      }
      if (n.children) dfs(n.children);
    }
  };
  dfs(sections);
  return count;
}

/** 结构校验：文档须含标题 + 表格 + 【】占位符（纯图片/无结构→reject）。 */
function checkStructure(ir: TemplateIR): ContractIssue[] {
  const issues: ContractIssue[] = [];
  // 标题/章节结构：以真实章节节点为准；回填的默认标题（"导入的 SOP 模板"）不代表真实结构，
  // 故其不计入 hasHeading，避免缺标题的 docx 被默认标题掩盖而无法被拒绝。
  const hasHeading =
    ir.sections.some((n) => n.type === 'heading' || (n.children && n.children.length)) ||
    (!!ir.title?.trim() && ir.title !== '导入的 SOP 模板');
  const hasTable = ir.sections.some((n) => n.type === 'table' || (n.children && hasTableDeep(n.children)));
  const hasPlaceholder = collectPlaceholders(ir.sections) > 0;

  if (!hasHeading) {
    issues.push({
      level: 'error',
      code: 'CONTRACT_STRUCTURE',
      message: '文档缺少标题 / 章节结构（疑似纯图片或无结构）',
      suggestion: '请确保模板包含标题与正文层级（如「1 项目背景」等章节）',
    });
  }
  if (!hasTable) {
    issues.push({
      level: 'error',
      code: 'CONTRACT_STRUCTURE',
      message: '文档缺少表格结构',
      suggestion: 'SOP 模板须包含至少一个表格（如「干系人清单」表）',
    });
  }
  if (!hasPlaceholder) {
    issues.push({
      level: 'error',
      code: 'CONTRACT_STRUCTURE',
      message: '文档未包含任何【】占位符',
      suggestion: '请使用【】包裹需填写项（或 {{}} 会在导入时自动转换）',
    });
  }
  return issues;
}

function hasTableDeep(nodes: SectionNode[]): boolean {
  return nodes.some((n) => n.type === 'table' || (n.children ? hasTableDeep(n.children) : false));
}

/** ArrayBuffer | Uint8Array → ArrayBuffer（供 mammoth/DOMParser 使用）。 */
function toArrayBuffer(bytes: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (bytes instanceof Uint8Array) {
    // 拷贝到全新的 ArrayBuffer，规避 Uint8Array.buffer 可能为 SharedArrayBuffer 的类型问题。
    const out = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(out).set(bytes);
    return out;
  }
  return bytes;
}

/** 文件体积可读展示。 */
function fmtSize(b: number): string {
  if (b >= 1024 * 1024) return `${(b / 1024 / 1024).toFixed(1)} MB`;
  if (b >= 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${b} B`;
}

/**
 * 校验上传的 docx 是否满足模板替换契约。
 * @param docxBytes 用户上传的 docx 文件字节（ArrayBuffer 或 Uint8Array）
 * @param templateId 目标模板 id（用于校验 REQUIRED_ANCHORS 必需锚点）
 * @returns ContractResult{ok, issues[], ir?}
 */
export async function validateContract(
  docxBytes: ArrayBuffer | Uint8Array,
  templateId: string,
): Promise<ContractResult> {
  const issues: ContractIssue[] = [];

  // ① 格式 = docx（ZIP 且含 word/document.xml）
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(docxBytes);
  } catch {
    issues.push({
      level: 'error',
      code: 'CONTRACT_FORMAT',
      message: '文件不是有效的 docx（ZIP）格式',
      suggestion: '请上传 .docx 文件（Word 2007+）',
    });
    return { ok: false, issues };
  }
  const docXml = await zip.file('word/document.xml')?.async('string');
  if (!docXml) {
    issues.push({
      level: 'error',
      code: 'CONTRACT_FORMAT',
      message: 'docx 缺少 word/document.xml',
      suggestion: '请使用 Word 另存为 .docx（非 .doc）',
    });
    return { ok: false, issues };
  }

  // ② 体积 ≤ 10MB
  const size = docxBytes.byteLength;
  if (size > MAX_SIZE) {
    issues.push({
      level: 'error',
      code: 'CONTRACT_SIZE',
      message: `文件过大（${fmtSize(size)}），上限 10MB`,
      suggestion: '请压缩图片 / 移除嵌入对象后重新上传',
    });
  }

  // ③ 字体检查：嵌入字体 reject；非白名单字体 warn
  const fontXml = await zip.file('word/fontTable.xml')?.async('string');
  if (fontXml) {
    const parser = new XMLParser({ ignoreAttributes: false, removeNSPrefix: true, attributeNamePrefix: '' });
    const ft = parser.parse(fontXml);
    const fonts = ft.fontTable?.font;
    const fontList = Array.isArray(fonts) ? fonts : fonts ? [fonts] : [];
    for (const f of fontList) {
      if (f.embedRegular || f.embedSystem) {
        issues.push({
          level: 'error',
          code: 'CONTRACT_FONT_EMBED',
          message: '检测到嵌入字体（embedRegular / embedSystem），文件体积与授权风险',
          suggestion: '请移除嵌入字体后重新导出（文件 → 选项 → 不嵌入字体）',
        });
        break;
      }
    }
  }
  // 扫描 document.xml 中 w:rFonts 使用的字体（正则，鲁棒且不依赖层级）
  const fontRe = /w:(?:ascii|hAnsi|eastAsia|cs)="([^"]+)"/g;
  const usedFonts = new Set<string>();
  let fm: RegExpExecArray | null;
  while ((fm = fontRe.exec(docXml)) !== null) {
    usedFonts.add(fm[1]);
  }
  for (const name of usedFonts) {
    const lower = name.trim().toLowerCase();
    if (!SAFE_FONTS.has(lower)) {
      issues.push({
        level: 'warn',
        code: 'CONTRACT_FONT_WARN',
        message: `使用了非白名单字体：${name}`,
        suggestion: '建议使用系统字体（如宋体 / 微软雅黑）以保证跨环境一致',
      });
    }
  }

  // ④ + ⑤ + ⑥：解析 IR → {{}}→【】转换 → 结构校验 → 必需锚点校验
  let ir: TemplateIR;
  try {
    ir = await parseDocx(toArrayBuffer(docxBytes), templateId);
  } catch (e) {
    issues.push({
      level: 'error',
      code: 'CONTRACT_PARSE',
      message: `docx 解析失败：${(e as Error).message}`,
      suggestion: '请检查文档是否损坏或含不支持的对象',
    });
    return { ok: false, issues };
  }

  const irConverted = convertIr(ir);
  const structIssues = checkStructure(irConverted);
  issues.push(...structIssues);

  const required = REQUIRED_ANCHORS[templateId] ?? [];
  const present = collectTitles(irConverted.sections);
  for (const r of required) {
    if (!present.has(r)) {
      issues.push({
        level: 'error',
        code: 'CONTRACT_ANCHOR',
        message: `缺少必需锚点章节：${r}`,
        suggestion: '请补充该章节后再替换（缺失的必需锚点将导致生成文档结构不完整）',
      });
    }
  }

  const ok = issues.filter((i) => i.level === 'error').length === 0;
  return { ok, issues, ir: ok ? irConverted : undefined };
}
