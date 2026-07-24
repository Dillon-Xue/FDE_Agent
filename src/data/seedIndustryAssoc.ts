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
      override: { sopId: 'sop-main' },
    },
    {
      industryId: 'crossborder-ecommerce',
      override: { sopId: 'sop-main' },
    },
    {
      industryId: 'entertainment',
      override: { sopId: 'sop-main' },
    },
    {
      industryId: 'energystorage',
      override: { sopId: 'sop-main' },
    },
    {
      industryId: 'lowaltitude',
      override: { sopId: 'sop-main' },
    },
    {
      industryId: 'aerospace',
      override: { sopId: 'sop-main' },
    },
    {
      industryId: 'insurance',
      override: { sopId: 'sop-main' },
    },
    {
      industryId: 'retail',
      override: { sopId: 'sop-main' },
    },
    {
      industryId: 'energy',
      override: { sopId: 'sop-main' },
    },
    {
      industryId: 'manufacturing',
      override: { sopId: 'sop-main' },
    },
    {
      industryId: 'government',
      override: { sopId: 'sop-main' },
    },
    {
      industryId: 'finance',
      override: { modelId: 'aimodel-local-ollama', sopId: 'sop-main' },
    },
    {
      industryId: 'medical',
      override: { modelId: 'aimodel-local-ollama', sopId: 'sop-main', templateSetId: 'tplset-med' },
    },
  ];
}
