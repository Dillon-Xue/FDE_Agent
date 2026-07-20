// ============================================================================
// DocxParser —— 用 mammoth 解析真实 docx 模板 → TemplateIR
// 提取：标题层级(h1-h4) / 段落 / 表格 / 💡填写指引 / 【】占位符。
// 真实模板缺失时，DocEngine 回退到 templates.ts 内置 IR（见 DocEngine.fillTemplate）。
// ============================================================================

import mammoth from 'mammoth';
import type { TemplateIR, SectionNode, Cell, DocFormat } from '../../types/template';

/** 从文本抽取 💡 指引。 */
function extractGuidance(text: string): string | undefined {
  const m = text.match(/💡\s*(.*)/);
  return m ? m[1].trim() : undefined;
}

/**
 * 从文本抽取占位符，返回**带【】的归一化形式**。
 * 同时支持两种语法，均归一为【】：
 *  - 【字段】  → 【字段】
 *  - {{字段}} → 【字段】
 * 保留【】标记：下游 collectPlaceholders（要求占位符字段含【】）、DocEngine 字段匹配、
 * 以及单元格未填提示文案都依赖它识别占位符，故不再剥掉括号。
 */
export function extractPlaceholder(text: string): string | undefined {
  const m = text.match(/【([^】]*)】/) ?? text.match(/\{\{\s*([^}]*?)\s*\}\}/);
  if (!m) return undefined;
  // 保留【】标记：下游 collectPlaceholders / DocEngine / 渲染依赖它识别占位符；{{}} 归一为【】。
  return `【${m[1].trim()}】`;
}

function stripMarkers(text: string): string {
  return text
    .replace(/💡\s*.*/g, '')
    .replace(/【[^】]*】/g, '')
    .replace(/\{\{\s*[^}]*?\s*\}\}/g, '')
    .trim();
}

/**
 * 用 mammoth 将 docx 字节转为 HTML。
 * mammoth 在不同运行环境的入参形态不同：
 *  - Node / vitest（CommonJS 构建）：仅接受 Buffer（{buffer}），传 ArrayBuffer 会报
 *    "Could not find file in options"；
 *  - 浏览器（Vite 打包的 browser 构建）：接受 {arrayBuffer}。
 * 这里做环境探测：存在全局 Buffer 时走 Buffer 路径，否则走 arrayBuffer 路径，
 * 使同一份代码在浏览器与 vitest(jsdom) 下都能解析真实 docx，便于端到端契约测试。
 */
function convertDocxToHtml(buffer: ArrayBuffer): Promise<string> {
  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    return mammoth.convertToHtml({ buffer: Buffer.from(buffer) }).then((r) => r.value);
  }
  return mammoth.convertToHtml({ arrayBuffer: buffer }).then((r) => r.value);
}

/**
 * 解析 docx（ArrayBuffer）→ TemplateIR。
 * mammoth 输出 HTML，再经 DOMParser 抽取结构。
 */
export async function parseDocx(buffer: ArrayBuffer, templateId: string): Promise<TemplateIR> {
  const html = await convertDocxToHtml(buffer);
  const doc = new DOMParser().parseFromString(html, 'text/html');

  let counter = 0;
  const nextId = (prefix: string): string => `${prefix}-${++counter}`;

  const sections: SectionNode[] = [];

  const walk = (el: Element, level: number): SectionNode[] => {
    const out: SectionNode[] = [];
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
        const lvl = Number(tag.substring(1));
        const title = child.textContent?.trim() ?? '';
        const node: SectionNode = {
          id: nextId('s'),
          title,
          level: lvl,
          type: 'heading',
          value: '',
          filled: true,
          children: [],
        };
        node.children = walk(child.parentElement ? child : child, 0) && [];
        // 收集后续兄弟直到下个同级或更高级标题作为 children
        node.children = collectSiblings(child);
        out.push(node);
      } else if (tag === 'p') {
        const raw = child.textContent ?? '';
        const guidance = extractGuidance(raw);
        const placeholder = extractPlaceholder(raw);
        const title = stripMarkers(raw) || placeholder || '段落';
        out.push({
          id: nextId('p'),
          title,
          level,
          type: placeholder ? 'placeholder' : 'paragraph',
          guidance,
          placeholder,
          value: '',
          filled: false,
          redHint: '需填写',
        });
      } else if (tag === 'table') {
        const rows: Cell[][] = Array.from(child.querySelectorAll('tr')).map((tr) =>
          Array.from(tr.querySelectorAll('td,th')).map((td) => {
            const raw = td.textContent ?? '';
            const ph = extractPlaceholder(raw);
            const g = extractGuidance(raw);
            const val = stripMarkers(raw);
            return {
              placeholder: ph ?? g,
              value: val,
              filled: !!val && !ph,
            };
          }),
        );
        out.push({
          id: nextId('t'),
          title: '表格',
          level,
          type: 'table',
          value: '',
          filled: true,
          rows,
        });
      } else {
        // 递归其它容器
        out.push(...walk(child, level));
      }
    }
    return out;
  };

  /** 收集标题节点之后的兄弟内容（直到遇到同级或更高级标题）。 */
  const collectSiblings = (heading: Element): SectionNode[] => {
    const result: SectionNode[] = [];
    let node: Element | null = heading.nextElementSibling;
    const baseLevel = Number(heading.tagName.substring(1));
    while (node) {
      const tag = node.tagName.toLowerCase();
      if (tag.startsWith('h')) {
        const lvl = Number(tag.substring(1));
        if (lvl <= baseLevel) break;
      }
      result.push(...walk(node, 0));
      node = node.nextElementSibling;
    }
    return result;
  };

  // 顶层从 body 开始
  sections.push(...walk(doc.body, 0));

  return {
    format: 'docx' as DocFormat,
    title: doc.title || '导入的 SOP 模板',
    templateId,
    sections,
  };
}
