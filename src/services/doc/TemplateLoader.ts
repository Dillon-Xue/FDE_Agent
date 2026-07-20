// ============================================================================
// TemplateLoader —— 真实 SOP 模板加载 + 上传回传解析（T02 需求 D）
// - loadRealTemplate：优先 Electron 主进程桥接读取真实 docx/xlsx/pptx；
//   浏览器原型无文件读取权限时返回 null → 调用方回退 fallbackIr。
// - downloadTemplate：基于模板 fallbackIr 渲染空白 docx 供下载。
// - parseUploadedFile：解析用户回传的 docx/xlsx/pdf → 新建 GeneratedDoc 归档。
// 设计原则：不引入任何 Electron 专用编译期依赖，window.electron 桥接通过 any 动态访问。
// ============================================================================

import { saveAs } from 'file-saver';
import type { GeneratedDoc, SectionNode, TemplateIR } from '../../types/template';
import { computeCompletion } from '../../types/template';
import { getTemplate, type SopTemplate } from '../../data/templates';
import { DocRenderer } from './DocRenderer';

/**
 * 真实 SOP 模板文件名映射（用于 Electron 主进程桥接读取，浏览器原型未启用）。
 * ⚠️ 严格 1:1 对应：tpl-0N ↔ 模板0N-*，与用户真实 SOP 编号保持一致。
 */
const SOP_REAL_FILE_NAMES: Record<string, string> = {
  'tpl-01': '模板01-项目启动计划书.docx',
  'tpl-02': '模板02-业务调研报告.docx',
  'tpl-03': '模板03-需求规格说明书(PRD).docx',
  'tpl-04': '模板04-项目范围确认书.docx',
  'tpl-05': '模板05-概要设计文档.docx',
  'tpl-06': '模板06-接口文档.docx',
  'tpl-07': '模板07-部署方案说明书.docx',
  'tpl-08': '模板08-部署与运维手册.docx',
  'tpl-09': '模板09-部署验收报告.docx',
  'tpl-10': '模板10-版本规格说明书.xlsx',
  'tpl-11': '模板11-测试报告.docx',
  'tpl-12': '模板12-交付验收测试用例.xlsx',
  'tpl-13': '模板13-项目宣讲与培训材料.pptx',
  'tpl-14': '模板14-项目验收报告.docx',
  'tpl-15': '模板15-系统运行效果评估报告.docx',
  'tpl-16': '模板16-项目复盘报告.pptx',
  'tpl-17': '模板17-项目风险与问题跟踪表.docx',
};

/** Electron 主进程文件桥接接口（T05 接入时实现 window.electron.readFile）。 */
interface ElectronBridge {
  readFile?: (path: string) => Promise<ArrayBuffer>;
}

function getElectron(): ElectronBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { electron?: ElectronBridge }).electron;
}

/** 真实模板目录设置键（Electron/用户选择目录后写入 Dexie settings）。 */
export const SOP_TEMPLATE_DIR_SETTING = 'sopTemplateDir';

/**
 * 加载真实模板 IR。
 * 当前浏览器原型（无 Electron 文件读取）一律返回 null → 调用方使用 fallbackIr。
 * 预留策略：1) Electron 主进程桥接读取真实文件并解析 2) 用户选择目录缓存 3) fallbackIr 降级。
 */
export async function loadRealTemplate(templateId: string): Promise<TemplateIR | null> {
  const tpl = getTemplate(templateId);
  if (!tpl) return null;

  const electron = getElectron();
  if (electron?.readFile) {
    try {
      const dir = await loadTemplateDir();
      if (dir) {
        const fileName = SOP_REAL_FILE_NAMES[tpl.templateId];
        if (fileName) {
          const buf = await electron.readFile(`${dir}/${fileName}`);
          const ir = await parseRealBuffer(buf, tpl);
          if (ir) return ir;
        }
      }
    } catch {
      // 读取/解析失败 → 回退 fallbackIr
    }
  }
  return null;
}

async function loadTemplateDir(): Promise<string | undefined> {
  // 浏览器原型无 Dexie 读取场景，预留接口（T05 接入 storage.getSetting）。
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { __sopTemplateDir?: string };
  return w.__sopTemplateDir;
}

/** 解析真实文件缓冲为 IR（当前仅 docx 通过 mammoth 抽取正文，其余返回 null）。 */
async function parseRealBuffer(buf: ArrayBuffer, tpl: SopTemplate): Promise<TemplateIR | null> {
  if (tpl.format !== 'docx') return null;
  try {
    const mammothMod = await import('mammoth');
    const res = await (mammothMod as unknown as {
      extractRawText: (opts: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }>;
    }).extractRawText({ arrayBuffer: buf });
    const text = res.value || '';
    if (!text.trim()) return null;
    return docxTextToIr(tpl, text);
  } catch {
    return null;
  }
}

/** 把真实 docx 正文转为 IR（单段落占位，保留标题与原文，供后续在线编辑）。 */
function docxTextToIr(tpl: SopTemplate, text: string): TemplateIR {
  const paragraph: SectionNode = {
    id: 'real-content',
    title: tpl.name,
    level: 1,
    type: 'paragraph',
    guidance: '从真实 SOP 模板导入',
    placeholder: '',
    value: text,
    filled: true,
  };
  return {
    format: tpl.format,
    title: tpl.name,
    templateId: tpl.templateId,
    sections: [paragraph],
  };
}

/** 由模板 fallbackIr 构造空白可下载 GeneratedDoc。 */
function blankDocFromTemplate(tpl: SopTemplate, projectId: string): GeneratedDoc {
  const { completion, redFieldCount } = computeCompletion(tpl.fallbackIr.sections);
  return {
    docId: `doc-${projectId}-${tpl.templateId}`,
    projectId,
    stage: tpl.stages[0],
    templateId: tpl.templateId,
    templateName: tpl.name,
    format: tpl.format,
    version: 'V1.0.0',
    sections: tpl.fallbackIr.sections,
    fieldMap: {},
    completion,
    redFieldCount,
  };
}

/**
 * 下载空白模板 docx（基于 fallbackIr 渲染）。
 * 在 StageIOEditor 的「下载模板」按钮触发。
 */
export async function downloadTemplate(templateId: string): Promise<void> {
  const tpl = getTemplate(templateId);
  if (!tpl) return;
  const doc = blankDocFromTemplate(tpl, '模板');
  const blob = await DocRenderer.renderToDocx(doc);
  saveAs(blob, `${tpl.name}_模板.docx`);
}

/** 上传回传文件元信息。 */
export interface UploadMeta {
  projectId: string;
  stage: number;
  templateId: string;
  templateName: string;
  ioName: string;
}

/**
 * 解析用户回传的文件为 GeneratedDoc（新建版本，写入 IndexedDB 归档）。
 * - docx：优先 mammoth 抽取正文；失败回退纯文本。
 * - xlsx / pdf / 其他：以纯文本存储。
 * 文档结构统一为单段落（保留原始内容），可在 DocEditorPage 继续编辑。
 */
export async function parseUploadedFile(file: File, meta: UploadMeta): Promise<GeneratedDoc> {
  const lower = file.name.toLowerCase();
  let text = '';
  if (lower.endsWith('.docx')) {
    try {
      const mammothMod = await import('mammoth');
      const buf = await file.arrayBuffer();
      const res = await (mammothMod as unknown as {
        extractRawText: (opts: { arrayBuffer: ArrayBuffer }) => Promise<{ value: string }>;
      }).extractRawText({ arrayBuffer: buf });
      text = res.value || '';
    } catch {
      text = '';
    }
  }
  if (!text.trim()) {
    try {
      text = await file.text();
    } catch {
      text = '';
    }
  }

  const trimmed = text.trim();
  const paragraph: SectionNode = {
    id: 'uploaded-content',
    title: meta.ioName,
    level: 1,
    type: 'paragraph',
    guidance: '用户上传回传内容',
    placeholder: '',
    value: trimmed,
    filled: trimmed.length > 0,
    redHint: trimmed.length > 0 ? undefined : '需填写',
  };
  const { completion, redFieldCount } = computeCompletion([paragraph]);

  return {
    docId: `doc-${meta.projectId}-${meta.templateId}-up-${Date.now().toString(36)}`,
    projectId: meta.projectId,
    stage: meta.stage,
    templateId: meta.templateId,
    templateName: meta.templateName,
    format: 'docx',
    version: 'V1.0.0',
    sections: [paragraph],
    fieldMap: {},
    completion,
    redFieldCount,
  };
}
