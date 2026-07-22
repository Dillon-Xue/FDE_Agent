import type { IndustryPack } from '../../types';

/** 低空经济（deep：空域/适航/监管/遥感）。 */
export const LOWALTITUDE: IndustryPack = {
  industryId: 'lowaltitude',
  name: '低空经济',
  version: '2.0.0',
  depth: 'deep',
  knowledge: {
    notes: ['新兴行业，监管快速演进', '空域审批是核心', '适航标准待完善'],
    painPoints: ['空域审批复杂', '适航标准不统一', '遥感数据合规'],
    difficulties: ['实时航线规划', '多机协同'],
    policies: ['无人驾驶航空器飞行管理暂行条例', '空域管理法规', '数据安全法'],
    processes: ['空域申请', '飞行报备'],
    workHabits: ['合规先行'],
    unspokenRules: ['飞行须报备', '敏感区域禁飞'],
  },
  stageEnrichments: {
    1: { notes: ['确认空域与适航范围'], risks: [{ text: '空域审批未过', level: '高' }] },
    2: { notes: ['遥感数据合规确认'], risks: [{ text: '遥感数据违规', level: '中' }] },
    3: { notes: ['航线规划架构设计'], aiEntryPoints: ['AI 辅助生成航线规划方案'] },
    4: { notes: ['地面站部署'] },
    5: { notes: ['多机协同联调'], risks: [{ text: '协同失效', level: '中' }] },
    6: { notes: ['运营培训'] },
    7: { notes: ['运行复盘'], aiEntryPoints: ['AI 生成运行复盘报告'] },
  },
  complianceChecks: [{ id: 'low-air', stage: 1, text: '空域审批是否完成', severity: 'block' }],
  painPoints: [{ id: 'low-pn1', title: '空域审批复杂', stageHint: [1] }],
  risks: [{ id: 'low-rk1', title: '空域审批未过', level: '高', stageHint: [1] }],
  aiEntryPoints: [{ id: 'low-ai1', title: 'AI 辅助生成航线规划方案', stageHint: [3] }],
};
