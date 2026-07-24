// ============================================================================
// 行业关联种子数据（v2.0.0，由 build-seeds.mjs 生成）
// 全部 13 个内置行业关联同一 SOP（sop-main）；
// medical 额外关联医疗模板集（tplset-med）；
// finance / medical 默认使用本地模型。
// ============================================================================

import type { IndustryId, IndustryAssocOverride } from '../types';

export interface SeedIndustryAssoc {
  industryId: IndustryId;
  override: IndustryAssocOverride;
}

export function buildSeedIndustryAssocs(): SeedIndustryAssoc[] {
  return [
    {
      industryId: 'embodied-intelligence',
      override: { sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'crossborder-ecommerce',
      override: { sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'entertainment',
      override: { sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'energystorage',
      override: { sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'lowaltitude',
      override: { sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'aerospace',
      override: { sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'insurance',
      override: { sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'retail',
      override: { sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'energy',
      override: { sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'manufacturing',
      override: { sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'government',
      override: { sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'finance',
      override: { modelId: 'aimodel-local-ollama', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'medical',
      override: { modelId: 'aimodel-local-ollama', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
  ];
}
