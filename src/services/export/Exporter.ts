// ============================================================================
// Exporter —— 单文档 / 按项目 zip / 知识库导出（PRD §11 / architecture-v2 §3.2）
// 命名规范：项目名_文档名_版本号_日期（architecture-v2 §7）。
// ============================================================================

import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import type { GeneratedDoc } from '../../types';
import { DocRenderer } from '../doc/DocRenderer';

function todayStr(): string {
  return new Date().toISOString().slice(0, 10).replace(/-/g, '');
}

/** 单文档导出（原格式，P0 为 docx）。 */
export async function exportDoc(doc: GeneratedDoc, projectName: string): Promise<void> {
  const blob = await DocRenderer.renderToDocx(doc);
  const name = `${projectName}_${doc.templateName}_${doc.version}_${todayStr()}.docx`;
  saveAs(blob, name);
}

/** 按项目导出过程文档包（zip，含全部阶段交付物 docx）。 */
export async function exportProjectDocs(projectName: string, docs: GeneratedDoc[]): Promise<void> {
  const zip = new JSZip();
  for (const doc of docs) {
    const blob = await DocRenderer.renderToDocx(doc);
    const name = `${projectName}_${doc.templateName}_${doc.version}_${todayStr()}.docx`;
    zip.file(name, blob);
  }
  const out = await zip.generateAsync({ type: 'blob' });
  saveAs(out, `${projectName}_过程文档包_V1_${todayStr()}.zip`);
}

/** 导出文档 IR 模板 JSON（用于模板导入导出闭环）。 */
export function exportTemplateJson(doc: GeneratedDoc, projectName: string): void {
  const json = DocRenderer.exportTemplate(doc);
  const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
  saveAs(blob, `${projectName}_${doc.templateName}_模板.json`);
}
