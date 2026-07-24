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
  /** 行业专项增强（运行时由 enhanceTemplate 注入，供 AI 叙述使用；不污染 guidance，避免影响离线 composeNarrative 关键词匹配）。 */
  industryHint?: string;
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

// ============================================================================
// 用户自定义模板覆盖 + 模板替换契约（v1.1.0 新增，模板管理模块）
// 非破坏硬约束：内置 17 模板（src/data/templates.ts）永不修改；
// 自定义覆盖仅写 userTemplates 表，与内置 TEMPLATES 解耦。
// ============================================================================

/** 用户自定义模板覆盖（仅写 userTemplates 表，绝不动内置 TEMPLATES）。 */
export interface UserTemplate {
  /** 与内置模板一一对应（tpl-01 ~ tpl-17）。 */
  templateId: string;
  /** 模板名称（同内置，便于展示）。 */
  name: string;
  /** 格式。 */
  format: DocFormat;
  /** 关联阶段。 */
  stages: number[];
  /** 用户版 IR（替换内置 fallbackIr 用于生成文档）。 */
  ir: TemplateIR;
  /** 覆盖来源：replace=docx 替换 / edit=可视化编辑。 */
  origin: 'replace' | 'edit';
  /** 创建时间（ISO）。 */
  createdAt: string;
  /** 更新时间（ISO）。 */
  updatedAt: string;
}

/** 契约校验问题项。 */
export interface ContractIssue {
  /** error=阻断（reject）/ warn=告警（仍可导入）。 */
  level: 'error' | 'warn';
  /** 校验项代号（CONTRACT_FORMAT / SIZE / FONT_EMBED / FONT_WARN / STRUCTURE / ANCHOR）。 */
  code: string;
  /** 问题描述。 */
  message: string;
  /** 修复建议。 */
  suggestion?: string;
}

/** 模板替换契约校验结果。 */
export interface ContractResult {
  /** 是否通过（无 error 级问题）。 */
  ok: boolean;
  /** 全部不满足项（含 warn）。 */
  issues: ContractIssue[];
  /** 校验通过且解析成功时的 IR（已做 {{}}→【】 转换）；否则为空。 */
  ir?: TemplateIR;
}
