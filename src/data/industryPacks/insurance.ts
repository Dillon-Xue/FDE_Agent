import type { IndustryPack } from '../../types';

/** 保险（deep：精算/合规/理赔/反欺诈）。 */
export const INSURANCE: IndustryPack = {
  industryId: 'insurance',
  name: '保险',
  version: '2.0.0',
  depth: 'deep',
  knowledge: {
    notes: ['保险敏感，偏本地', '精算合规严格', '反欺诈是重点'],
    painPoints: ['精算模型复杂', '理赔流程长', '欺诈识别难'],
    difficulties: ['精算合规', '实时反欺诈'],
    policies: ['保险法', '偿付能力监管', '反洗钱(AML)', '个人信息保护法'],
    processes: ['精算审批', '理赔复核'],
    workHabits: ['合规优先'],
    unspokenRules: ['理赔须复核', '反欺诈模型须可解释'],
  },
  stageEnrichments: {
    1: { notes: ['确认监管与精算范围'] },
    2: { notes: ['需求与合规确认'], risks: [{ text: '合规口径不清', level: '中' }] },
    3: { notes: ['精算与反欺诈架构设计'], aiEntryPoints: ['AI 辅助生成概要设计模板'] },
    4: { notes: ['受控环境部署'] },
    5: { notes: ['反欺诈联调'], risks: [{ text: '误杀率偏高', level: '中' }] },
    6: { notes: ['合规验收'], risks: [{ text: '验收材料缺漏', level: '低' }] },
    7: { notes: ['运行复盘'], aiEntryPoints: ['AI 生成运行月报'] },
  },
  complianceChecks: [{ id: 'ins-act', stage: 3, text: '精算模型是否满足监管', severity: 'block' }],
  painPoints: [{ id: 'ins-pn1', title: '欺诈识别难', stageHint: [2] }],
  risks: [{ id: 'ins-rk1', title: '合规口径不清', level: '中', stageHint: [2] }],
  aiEntryPoints: [{ id: 'ins-ai1', title: 'AI 生成反欺诈规则草案', stageHint: [3] }],
};
