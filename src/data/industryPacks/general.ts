import type { IndustryPack } from '../../types';

/**
 * 通用 / 其他（deep 兜底包：仅 SOP 通用内容 + 通用痛点/风险/AI切入点）。
 * 当所选行业不在 12 个专项包内时回退使用。
 */
export const GENERAL: IndustryPack = {
  industryId: 'general',
  name: '通用 / 其他',
  version: '2.0.0',
  depth: 'deep',
  knowledge: {
    notes: ['通用兜底包，仅 SOP 通用内容', '（核心内容，待按项目实践加深）'],
    painPoints: ['需求范围蔓延', '跨部门协同难'],
    difficulties: ['价值量化难'],
    policies: ['数据安全法', '个人信息保护法'],
    processes: [],
    workHabits: ['先共识后执行'],
    unspokenRules: ['范围须书面确认'],
  },
  stageEnrichments: {
    1: { notes: ['确认范围与干系人'] },
    2: { notes: ['需求书面确认防范围蔓延'] },
    3: { notes: ['贴合现有架构，定制最小化'] },
    4: { notes: ['低峰期部署，回滚预案'] },
    5: { notes: ['测试数据隔离'] },
    6: { notes: ['分角色培训'] },
    7: { notes: ['复盘沉淀'] },
  },
  complianceChecks: [],
  painPoints: [{ id: 'gen-pn1', title: '需求范围蔓延', stageHint: [2] }],
  risks: [{ id: 'gen-rk1', title: '范围蔓延', level: '中', stageHint: [2] }],
  aiEntryPoints: [{ id: 'gen-ai1', title: 'AI 生成 PRD 初稿', stageHint: [2] }],
};
