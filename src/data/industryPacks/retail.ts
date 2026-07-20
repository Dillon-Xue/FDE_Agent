import type { IndustryPack } from '../../types';

/** 零售（deep：会员/供应链/客流/促销）。 */
export const RETAIL: IndustryPack = {
  industryId: 'retail',
  name: '零售',
  version: '2.0.0',
  depth: 'deep',
  knowledge: {
    notes: ['零售一般非敏感，可云端', '促销节奏快', '会员数据敏感需脱敏'],
    painPoints: ['会员数据孤岛', '供应链可见性差', '客流统计不准'],
    difficulties: ['促销期弹性扩容', '多门店数据汇聚'],
    policies: ['个人信息保护法', '数据安全法'],
    processes: ['促销上线评审'],
    workHabits: ['数据驱动选品'],
    unspokenRules: ['会员画像须脱敏', '大促前压测'],
  },
  stageEnrichments: {
    1: { notes: ['确认门店与会员系统范围'] },
    2: { notes: ['会员数据脱敏确认'], risks: [{ text: '会员数据未脱敏', level: '中' }] },
    3: { notes: ['弹性架构设计'], aiEntryPoints: ['AI 辅助生成概要设计模板'] },
    4: { notes: ['大促前压测环境'], risks: [{ text: '扩容失败', level: '中' }] },
    5: { notes: ['多门店数据联调'] },
    6: { notes: ['门店店员培训'] },
    7: { notes: ['经营分析月报'], aiEntryPoints: ['AI 生成经营分析月报'] },
  },
  complianceChecks: [{ id: 'ret-member', stage: 2, text: '会员数据是否脱敏处理', severity: 'warn' }],
  painPoints: [{ id: 'ret-pn1', title: '会员数据孤岛', stageHint: [2] }],
  risks: [{ id: 'ret-rk1', title: '大促扩容失败', level: '中', stageHint: [4] }],
  aiEntryPoints: [{ id: 'ret-ai1', title: 'AI 生成经营分析月报', stageHint: [7] }],
};
