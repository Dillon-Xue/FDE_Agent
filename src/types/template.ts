// ============================================================================
// 文档模板中间表示（IR）—— TemplateIR / SectionNode / FieldMap
// 该 IR 同时驱动「编辑器渲染」与「docx/xlsx/pptx 渲染」，保证一致性与多格式。
// 约定见 architecture-v2 §7「文档内部中间表示（IR）约定」。
// ============================================================================

import type { DocFormat } from './domain';

// 供直接 `import { DocFormat } from '../types/template'` 的使用方（templates/DocxParser/TemplateParser）。
export type { DocFormat };

/** 节点类型。 */
export type NodeType = 'heading' | 'paragraph' | 'table' | 'placeholder';

/** 表格单元格（含占位符/值/已填标记）。 */
export interface Cell {
  placeholder?: string;
  value: string;
  filled: boolean;
}

/**
 * 章节节点（IR 的基本单元）。
 * - 段落/占位符类节点：value 为填写内容，filled 标记是否填好；
 *   未填时 redHint='需填写'，渲染为红字。
 * - 表格类节点：rows 为单元格二维数组。
 * - 子章节：children 递归。
 */
export interface SectionNode {
  id: string;
  title: string;
  level: number; // 1-4
  type: NodeType;
  guidance?: string; // 💡 填写指引
  placeholder?: string; // 【】 占位符文本
  value: string;
  filled: boolean;
  redHint?: string;
  fieldRef?: string; // 命中的项目字段路径，如 overview.client
  children?: SectionNode[];
  rows?: Cell[][];
}

/** 字段映射：sectionId → 项目字段路径。 */
export type FieldMap = Record<string, string>;

/** 模板中间表示（解析后的统一 JSON 章节树）。 */
export interface TemplateIR {
  format: DocFormat;
  title: string;
  templateId: string;
  sections: SectionNode[];
}

/**
 * 已生成的可编辑文档（DocEngine.fillTemplate 的输出）。
 * 同时被文档编辑器、docx/xlsx/pptx 渲染器、存储层（Dexie/SQLite）共享。
 */
export interface GeneratedDoc {
  docId: string;
  projectId: string;
  /** 所属阶段（1-7）。 */
  stage: number;
  templateId: string;
  templateName: string;
  format: DocFormat;
  version: string;
  sections: SectionNode[];
  /** sectionId → 命中的项目字段路径（含 'ai.narrative'）。 */
  fieldMap: FieldMap;
  /** 完成度 0-1（computeCompletion 计算）。 */
  completion: number;
  /** 红字（未填）字段数量。 */
  redFieldCount: number;
}

/** 统计 IR 完成度。 */
export function computeCompletion(sections: SectionNode[]): { completion: number; redFieldCount: number } {
  let total = 0;
  let filled = 0;
  const walk = (nodes: SectionNode[]): void => {
    for (const n of nodes) {
      if (n.type === 'heading') {
        if (n.children) walk(n.children);
        continue;
      }
      if (n.type === 'table') {
        if (n.rows) {
          for (const row of n.rows) {
            for (const c of row) {
              total += 1;
              if (c.filled) filled += 1;
            }
          }
        }
        continue;
      }
      // paragraph / placeholder
      total += 1;
      if (n.filled) filled += 1;
    }
  };
  walk(sections);
  const redFieldCount = total - filled;
  const completion = total === 0 ? 1 : filled / total;
  return { completion, redFieldCount };
}
