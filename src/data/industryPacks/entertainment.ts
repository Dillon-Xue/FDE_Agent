import type { IndustryPack } from '../../types';

/** 文娱（deep：版权/内容审核/推荐）。 */
export const ENTERTAINMENT: IndustryPack = {
  industryId: 'entertainment',
  name: '文娱',
  version: '2.0.0',
  depth: 'deep',
  knowledge: {
    notes: ['版权是生命线', '内容审核合规', '推荐需可解释'],
    painPoints: ['版权归属复杂', '内容审核量大', '推荐冷启动'],
    difficulties: ['多模态审核', '实时推荐'],
    policies: ['著作权法', '网络内容审核规范', '个人信息保护法'],
    processes: ['版权登记', '内容审核流程'],
    workHabits: ['审核留痕'],
    unspokenRules: ['未授权内容不上架', '审核记录可追溯'],
  },
  stageEnrichments: {
    1: { notes: ['确认版权与内容范围'] },
    2: { notes: ['版权与审核合规确认'], risks: [{ text: '版权不清', level: '中' }] },
    3: { notes: ['推荐与审核架构设计'], aiEntryPoints: ['AI 辅助生成概要设计模板'] },
    4: { notes: ['审核中台部署'] },
    5: { notes: ['推荐联调'], risks: [{ text: '推荐偏差', level: '中' }] },
    6: { notes: ['运营培训'] },
    7: { notes: ['内容效果复盘'], aiEntryPoints: ['AI 生成效果复盘报告'] },
  },
  complianceChecks: [{ id: 'ent-copy', stage: 2, text: '版权是否清晰授权', severity: 'block' }],
  painPoints: [{ id: 'ent-pn1', title: '版权归属复杂', stageHint: [2] }],
  risks: [{ id: 'ent-rk1', title: '版权不清', level: '中', stageHint: [2] }],
  aiEntryPoints: [{ id: 'ent-ai1', title: 'AI 生成内容审核规则', stageHint: [3] }],
};
