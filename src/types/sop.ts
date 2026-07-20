// ============================================================================
// SOP 模块领域模型（v1.1.0 新增）
// SOP 文档正文统一为 Markdown；分类 / 行业关联 / 版本 作为可扩展维度。
// 与 src/types/template.ts 的 TemplateIR 解耦：模板是「结构骨架」，SOP 是「知识条目」。
// ============================================================================

import type { DocFormat } from './template';

/** SOP 文档状态。 */
export type SopStatus = 'draft' | 'review' | 'published' | 'archived';

/** SOP 分类（支持二级 parentId）。 */
export interface SopCategory {
  id: string;
  name: string;
  /** 父分类 id（可选，支持二级）。 */
  parentId?: string;
}

/** SOP 与行业的关联边（记录某 SOP 关联到了哪些行业包）。 */
export interface SopIndustryLink {
  id: string;
  /** 关联的 SOP 文档 id。 */
  sopId: string;
  /** 关联的行业包 id（IndustryPack.industryId）。 */
  industryId: string;
  /** 创建时间（ISO）。 */
  createdAt: string;
}

/** SOP 文档（正文为 Markdown）。 */
export interface SopDoc {
  id: string;
  /** 标题。 */
  title: string;
  /** 分类 id（可选）。 */
  categoryId?: string;
  /** Markdown 正文。 */
  content: string;
  /** 标签。 */
  tags: string[];
  /** 状态。 */
  status: SopStatus;
  /** 收藏（列表置顶）。 */
  favorite: boolean;
  /**
   * 关联的行业包 id 列表。
   * 本期仅作用于自定义行业包（IndustryPack.sopIds 可写）；内置 13 包只读。
   * 该字段由 sopLinks 边表派生并写入，便于查询与展示。
   */
  industryIds: string[];
  /** 来源：seed=初始种子 / user=用户新建 / import=导入。 */
  source: 'seed' | 'user' | 'import';
  /** 版本号（每次编辑自增，用于乐观并发与历史）。 */
  version: number;
  /** 创建时间（ISO）。 */
  createdAt: string;
  /** 更新时间（ISO）。 */
  updatedAt: string;
}

/** SOP 版本快照（编辑历史）。 */
export interface SopVersion {
  id: string;
  sopId: string;
  title: string;
  content: string;
  version: number;
  /** 快照时间（ISO）。 */
  updatedAt: string;
}

/** SOP 筛选条件。 */
export interface SopFilter {
  /** 关键词（匹配标题 / 正文 / 标签）。 */
  search?: string;
  /** 分类 id。 */
  categoryId?: string;
  /** 标签。 */
  tag?: string;
  /** 状态。 */
  status?: SopStatus;
  /** 关联行业包 id。 */
  industryId?: string;
  /** 是否仅看收藏。 */
  favorite?: boolean;
}

/** SOP 来源别名（用于展示文案）。 */
export type SopSource = SopDoc['source'];

// DocFormat 仅用于类型统一导出（保持与模板层一致），当前 SOP 正文为 Markdown 不依赖它。
export type { DocFormat };
