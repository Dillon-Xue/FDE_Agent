// ============================================================================
// 锚点必填要求（v1.1.0，模板替换契约用）
// 由 STAGE_OUTPUT_TEMPLATES 的 anchorId 经对应模板 fallbackIr 反查 SectionNode.title 得到。
// 模块加载时计算，零手工维护；未来新增 anchorId 也能自动反查（通用机制）。
// ============================================================================

import { STAGE_OUTPUT_TEMPLATES, getTemplate } from './templates';
import type { SectionNode } from '../types/template';

/** 在 IR 章节树中按 anchorId 反查节点标题（深度优先；通用，未知 anchorId 返回 undefined）。 */
function findTitleByAnchorId(sections: SectionNode[], anchorId: string): string | undefined {
  let found: string | undefined;
  const dfs = (nodes: SectionNode[]): boolean => {
    for (const n of nodes) {
      if (n.id === anchorId) {
        found = n.title;
        return true;
      }
      if (n.children && dfs(n.children)) return true;
    }
    return false;
  };
  dfs(sections);
  return found;
}

/**
 * templateId → 必需锚点章节标题列表（用于契约校验：上传模板须包含这些章节）。
 * 例：tpl-01 → ['3.5 项目干系人清单', '3.6 进场准备Checklist']。
 * 计算逻辑：
 *   遍历 STAGE_OUTPUT_TEMPLATES 每个阶段每项 → 取 (templateId, anchorId) →
 *   用 getTemplate(templateId).fallbackIr 反查该 anchorId 节点的 title → 归入 map[templateId]。
 */
export const REQUIRED_ANCHORS: Record<string, string[]> = (() => {
  const map: Record<string, string[]> = {};
  for (const stageKey of Object.keys(STAGE_OUTPUT_TEMPLATES)) {
    const stage = Number(stageKey);
    const entries = STAGE_OUTPUT_TEMPLATES[stage] ?? [];
    for (const entry of entries) {
      const { templateId, anchorId } = entry;
      if (!templateId || !anchorId) continue;
      const tpl = getTemplate(templateId);
      if (!tpl) continue;
      const title = findTitleByAnchorId(tpl.fallbackIr.sections, anchorId);
      if (!title) continue;
      (map[templateId] ??= []).push(title);
    }
  }
  // 去重，保持顺序稳定
  for (const key of Object.keys(map)) {
    map[key] = Array.from(new Set(map[key]));
  }
  return map;
})();
