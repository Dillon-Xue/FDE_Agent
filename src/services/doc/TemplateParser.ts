// ============================================================================
// TemplateParser —— 模板 → IR 门面（按格式分发，architecture-v2 §3.2）
// P0 实现 docx（mammoth）；xlsx/pptx 在 T04 补全。
// ============================================================================

import type { TemplateIR, DocFormat } from '../../types/template';
import { parseDocx } from './DocxParser';

export interface ParseInput {
  /** ArrayBuffer（来自用户选择 / 远程加载）。 */
  buffer?: ArrayBuffer;
  /** 模板文件路径（prod 由 fdeApi 读取）。 */
  path?: string;
}

export class TemplateParser {
  static async parse(input: ParseInput, format: DocFormat, templateId: string): Promise<TemplateIR> {
    if (format === 'docx') {
      if (!input.buffer) throw new Error('docx 模板缺少 buffer（E_TEMPLATE_MISS）');
      return parseDocx(input.buffer, templateId);
    }
    if (format === 'xlsx' || format === 'pptx') {
      throw new Error(`${format} 模板解析将在 T04 实现`);
    }
    throw new Error(`不支持的模板格式：${format}`);
  }
}
