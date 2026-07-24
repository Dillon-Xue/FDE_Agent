// ============================================================================
// 模板集种子数据（v2.0.0，模块 B）
// 通用模板集：包含全部 17 个内置模板（tpl-01 ~ tpl-17），关联全部 13 个行业。
// 13 行业共用同一套过程文档模板（tplset-common）+ 同一工作 SOP（sop-main）；
// 每个行业有独立的知识库（notes / painPoints / difficulties / policies /
// processes / workHabits / unspokenRules），由 build-seeds.mjs 从用户本地
// 行业知识库生成。
// 首启 templateSets 为空时由 useTemplateSetStore.hydrate → DexieAdapter.ensureSeedTemplateSet 写入。
// ============================================================================

import type { TemplateSet } from '../types';

/** 通用模板集包含的全部模板 id（与 src/data/templates.ts 的 TEMPLATES 一一对应）。 */
const COMMON_TEMPLATE_IDS: string[] = [
  'tpl-01', // 项目启动计划书
  'tpl-02', // 业务调研报告
  'tpl-03', // 需求规格说明书(PRD)
  'tpl-04', // 项目范围确认书
  'tpl-05', // 概要设计文档
  'tpl-06', // 接口文档
  'tpl-07', // 部署方案说明书
  'tpl-08', // 部署与运维手册
  'tpl-09', // 部署验收报告
  'tpl-10', // 版本规格说明书
  'tpl-11', // 测试报告
  'tpl-12', // 交付验收测试用例
  'tpl-13', // 项目宣讲与培训材料
  'tpl-14', // 项目验收报告
  'tpl-15', // 系统运行效果评估报告
  'tpl-16', // 项目复盘报告
  'tpl-17', // 项目风险与问题跟踪表
];

/** 13 个内置行业 id（与 src/data/industryPacks/index.ts 的 INDUSTRY_PACKS 一一对应）。 */
const ALL_INDUSTRY_IDS: string[] = [
  'embodied-intelligence',
  'crossborder-ecommerce',
  'entertainment',
  'energystorage',
  'lowaltitude',
  'aerospace',
  'insurance',
  'retail',
  'energy',
  'manufacturing',
  'government',
  'finance',
  'medical',
];

/** 构建种子模板集（1 个：通用模板集）。 */
export function buildSeedTemplateSets(): TemplateSet[] {
  return [
    {
      id: 'tplset-common',
      name: '通用模板集',
      templateIds: [...COMMON_TEMPLATE_IDS],
      industryIds: [...ALL_INDUSTRY_IDS],
    },
  ];
}
