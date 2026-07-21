// ============================================================================
// 一次性脚本：把 FDE工程师工作SOP.docx 转成整篇 Markdown，供 seedSop.ts 作 sop-med 正文。
// 用法（Windows / Git Bash，受管 node）：
//   export PATH="/c/Users/dillon/.workbuddy/binaries/node/versions/22.22.2/bin:$PATH"
//   node scripts/convertSop.mjs
// 产物写入 scripts/sop-med.md；转换后该脚本可保留或删除，不影响运行。
// ============================================================================

import mammoth from 'mammoth';
import { JSDOM } from 'jsdom';
import { readFileSync, writeFileSync } from 'fs';

const DOCX_PATH = 'D:/obsidian/Dillon/工作流程SOP/FDE工程师工作SOP.docx';
const OUT_PATH = 'scripts/sop-med.md';

/** 行内转换：处理 strong/em/a/br，其余取文本。 */
function inline(node) {
  let out = '';
  for (const child of node.childNodes) {
    if (child.nodeType === 3) {
      out += child.textContent;
    } else if (child.nodeType === 1) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'br') out += '\n';
      else if (tag === 'strong' || tag === 'b') out += `**${inline(child)}**`;
      else if (tag === 'em' || tag === 'i') out += `*${inline(child)}*`;
      else if (tag === 'a') {
        const href = child.getAttribute('href') || '';
        const txt = inline(child);
        out += href ? `[${txt}](${href})` : txt;
      } else out += inline(child);
    }
  }
  return out.replace(/\n{2,}/g, '\n').trim();
}

/** 转换表格为 Markdown 表格。 */
function tableToMd(table) {
  const rows = [...table.querySelectorAll('tr')];
  if (rows.length === 0) return '';
  const cellText = (tr) =>
    [...tr.querySelectorAll('th,td')].map((c) => inline(c).replace(/\n/g, ' ').replace(/\|/g, '\\|').trim());
  const header = cellText(rows[0]);
  const lines = [];
  lines.push('| ' + header.join(' | ') + ' |');
  lines.push('| ' + header.map(() => '---').join(' | ') + ' |');
  for (let i = 1; i < rows.length; i += 1) {
    const cells = cellText(rows[i]);
    if (cells.length) lines.push('| ' + cells.join(' | ') + ' |');
  }
  return lines.join('\n') + '\n\n';
}

/** 递归转换块级节点。 */
function convert(node) {
  if (node.nodeType === 3) return '';
  if (node.nodeType !== 1) return '';
  const tag = node.tagName.toLowerCase();
  switch (tag) {
    case 'h1':
      return `# ${inline(node)}\n\n`;
    case 'h2':
      return `## ${inline(node)}\n\n`;
    case 'h3':
      return `### ${inline(node)}\n\n`;
    case 'h4':
      return `#### ${inline(node)}\n\n`;
    case 'h5':
      return `##### ${inline(node)}\n\n`;
    case 'h6':
      return `###### ${inline(node)}\n\n`;
    case 'p':
      return `${inline(node)}\n\n`;
    case 'table':
      return tableToMd(node);
    case 'ul': {
      const items = [...node.querySelectorAll(':scope > li')].map((li) => `- ${inline(li)}\n`);
      return items.join('') + '\n';
    }
    case 'ol': {
      const items = [...node.querySelectorAll(':scope > li')].map((li, i) => `${i + 1}. ${inline(li)}\n`);
      return items.join('') + '\n';
    }
    case 'blockquote':
      return `> ${inline(node)}\n\n`;
    case 'pre':
      return '```\n' + node.textContent.trim() + '\n```\n\n';
    case 'hr':
      return '---\n\n';
    default:
      // div / span 等容器：递归子节点
      return [...node.childNodes].map(convert).join('');
  }
}

const res = await mammoth.convertToHtml({ path: DOCX_PATH });
const html = res.value;
const dom = new JSDOM(html);
const body = dom.window.document.body;
let md = '';
for (const child of body.childNodes) {
  md += convert(child);
}

// 规整：折叠超长空行、去掉行尾空格
md = md.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';

writeFileSync(OUT_PATH, md, 'utf8');
console.log(`wrote ${OUT_PATH} (${md.length} chars, ${md.split('\n').length} lines)`);
