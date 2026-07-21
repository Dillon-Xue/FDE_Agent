// ============================================================================
// 模板集种子数据（v1.2.0，模块 B）
// 医疗行业模板集：包含全部 17 个内置模板（tpl-01 ~ tpl-17）。
// 首启 templateSets 为空时由 useTemplateSetStore.hydrate → DexieAdapter.ensureSeedTemplateSet 写入。
// ============================================================================

import type { TemplateSet } from '../types';

/** 医疗行业模板集包含的全部模板 id（与 src/data/templates.ts 的 TEMPLATES 一一对应）。 */
const MEDICAL_TEMPLATE_IDS: string[] = [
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

/** 构建种子模板集（1 个：医疗行业模板集）。 */
export function buildSeedTemplateSets(): TemplateSet[] {
  return [
    {
      id: 'tplset-med',
      name: '医疗行业模板集',
      templateIds: [...MEDICAL_TEMPLATE_IDS],
      industryIds: ['medical'],
    },
  ];
}
