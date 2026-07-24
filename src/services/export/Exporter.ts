// ============================================================================
// Exporter —— 单文档 / 按项目 zip / 知识库导出（PRD §11 / architecture-v2 §3.2）
// 命名规范：项目名_文档名_版本号_日期（architecture-v2 §7）。
// ============================================================================

import { saveAs } from 'file-saver';
import JSZip from 'jszip';
import type { ArchivedDoc, GeneratedDoc } from '../../types';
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
  const blob = await exportProjectZip(projectName, docs);
  saveAs(blob, `${projectName}_过程文档包_V1_${todayStr()}.zip`);
}

/** 按项目导出过程文档包为 Blob（不保存文件，便于测试断言 + 自定义分发）。 */
export async function exportProjectZip(projectName: string, docs: GeneratedDoc[]): Promise<Blob> {
  const zip = new JSZip();
  for (const doc of docs) {
    const blob = await DocRenderer.renderToDocx(doc);
    const name = `${projectName}_${doc.templateName}_${doc.version}_${todayStr()}.docx`;
    zip.file(name, blob);
  }
  return await zip.generateAsync({ type: 'blob' });
}

/** 导出文档 IR 模板 JSON（用于模板导入导出闭环）。 */
export function exportTemplateJson(doc: GeneratedDoc, projectName: string): void {
  const json = DocRenderer.exportTemplate(doc);
  const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
  saveAs(blob, `${projectName}_${doc.templateName}_模板.json`);
}

// ===========================================================================
// v1.2.0，模块 C：归档快照 ↔ 可导出文档
// ArchivedDoc 是 GeneratedDoc 的内容镜像（去 projectId）。导出时重建为
// GeneratedDoc（补 projectId）后交给 DocRenderer.renderToDocx，保证与在线编辑
// 完全一致。
// ===========================================================================

/** GeneratedDoc → ArchivedDoc（内容镜像，去 projectId）。 */
export function toArchivedDoc(doc: GeneratedDoc): ArchivedDoc {
  return {
    docId: doc.docId,
    templateId: doc.templateId,
    templateName: doc.templateName,
    format: doc.format,
    stage: doc.stage,
    version: doc.version,
    sections: doc.sections,
    fieldMap: doc.fieldMap,
    completion: doc.completion,
    redFieldCount: doc.redFieldCount,
  };
}

/** ArchivedDoc + projectId → GeneratedDoc（补回 projectId 以重建可渲染文档）。 */
export function fromArchivedDoc(ad: ArchivedDoc, projectId: string): GeneratedDoc {
  return {
    docId: ad.docId,
    projectId,
    stage: ad.stage,
    templateId: ad.templateId,
    templateName: ad.templateName,
    format: ad.format,
    version: ad.version,
    sections: ad.sections,
    fieldMap: ad.fieldMap,
    completion: ad.completion,
    redFieldCount: ad.redFieldCount,
  };
}

/** 导出单个归档文档为 docx（按模板名/版本/日期命名）。 */
export async function exportSingleArchivedDoc(
  ad: ArchivedDoc,
  projectId: string,
  projectName: string,
): Promise<void> {
  const doc = fromArchivedDoc(ad, projectId);
  await exportDoc(doc, projectName);
}

/**
 * 导出某版本的全部归档文档为 zip 过程文档包（版本号命名）。
 * 内部将 ArchivedDoc 重建为 GeneratedDoc 后批量渲染。
 */
export async function exportVersionDocs(
  projectName: string,
  version: string,
  projectId: string,
  docs: ArchivedDoc[],
): Promise<void> {
  const zip = new JSZip();
  for (const ad of docs) {
    const doc = fromArchivedDoc(ad, projectId);
    const blob = await DocRenderer.renderToDocx(doc);
    const name = `${projectName}_${doc.templateName}_${doc.version}_${todayStr()}.docx`;
    zip.file(name, blob);
  }
  const out = await zip.generateAsync({ type: 'blob' });
  saveAs(out, `${projectName}_版本${version}_过程文档包_${todayStr()}.zip`);
}
