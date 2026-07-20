// ============================================================================
// DocRenderer —— IR → 文件 门面（architecture-v2 §3.2）
// P0 实现 renderToDocx；xlsx/pptx 在 T04；exportTemplate 导出 IR JSON。
// ============================================================================

import type { GeneratedDoc, DocFormat } from '../../types';
import { renderDocx } from './DocxRenderer';

export class DocRenderer {
  static async renderToDocx(doc: GeneratedDoc): Promise<Blob> {
    return renderDocx(doc);
  }

  static async renderToXlsx(_doc: GeneratedDoc): Promise<Blob> {
    throw new Error('xlsx 渲染将在 T04 实现');
  }

  static async renderToPptx(_doc: GeneratedDoc): Promise<Blob> {
    throw new Error('pptx 渲染将在 T04 实现');
  }

  /** 导出可编辑的 IR 模板 JSON（用于模板导入导出闭环）。 */
  static exportTemplate(doc: GeneratedDoc): object {
    return {
      docId: doc.docId,
      templateId: doc.templateId,
      templateName: doc.templateName,
      format: doc.format as DocFormat,
      version: doc.version,
      sections: doc.sections,
      fieldMap: doc.fieldMap,
    };
  }
}
