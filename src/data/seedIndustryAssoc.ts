// ============================================================================
// 行业关联种子数据（v1.2.0，模块 E）
// 内置包为只读聚合，其关联覆盖持久化于 industry_overrides 表。
// 本文件导出「纯数据」：每个行业应写入的覆盖（三外键）。
// 实际写入由 DexieAdapter.ensureSeedIndustryAssoc（幂等）消费并落库。
//
// 种子约定（见系统架构设计 §6.6）：
//   medical  → modelId=aimodel-local-ollama / sopId=sop-med / templateSetId=tplset-med
//   general  → sopId=sop-gen（通用 SOP；模型 / 模板集留空，可多行业共用）
// ============================================================================

import type { IndustryId, IndustryAssocOverride } from '../types';

/** 单条行业关联种子（行业 + 覆盖三外键）。 */
export interface SeedIndustryAssoc {
  industryId: IndustryId;
  override: IndustryAssocOverride;
}

/** 构建种子行业关联覆盖（medical 三关联 + general 关联通用 SOP）。 */
export function buildSeedIndustryAssocs(): SeedIndustryAssoc[] {
  return [
    {
      industryId: 'medical',
      override: {
        modelId: 'aimodel-local-ollama',
        sopId: 'sop-med',
        templateSetId: 'tplset-med',
      },
    },
    {
      industryId: 'general',
      override: {
        sopId: 'sop-gen',
      },
    },
  ];
}
