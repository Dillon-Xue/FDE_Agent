// ============================================================================
// 行业关联种子数据（v2.0.0，由 build-seeds.mjs 生成）
// 全部 13 个内置行业关联同一 SOP（sop-main）+ 同一模板集（tplset-common）；
// 非敏感行业默认绑定云端模型 aimodel-cloud-qwen；
// finance / medical 默认使用本地模型 aimodel-local-ollama。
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
      override: { modelId: 'aimodel-cloud-qwen', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'crossborder-ecommerce',
      override: { modelId: 'aimodel-cloud-qwen', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'entertainment',
      override: { modelId: 'aimodel-cloud-qwen', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'energystorage',
      override: { modelId: 'aimodel-cloud-qwen', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'lowaltitude',
      override: { modelId: 'aimodel-cloud-qwen', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'aerospace',
      override: { modelId: 'aimodel-cloud-qwen', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'insurance',
      override: { modelId: 'aimodel-cloud-qwen', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'retail',
      override: { modelId: 'aimodel-cloud-qwen', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'energy',
      override: { modelId: 'aimodel-cloud-qwen', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'manufacturing',
      override: { modelId: 'aimodel-cloud-qwen', sopId: 'sop-main', templateSetId: 'tplset-common' },
    },
    {
      industryId: 'government',
      override: { modelId: 'aimodel-cloud-qwen', sopId: 'sop-main', templateSetId: 'tplset-common' },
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
