import type { IndustryPack } from '../../types';

/** 储能（deep：安全/BMS/并网/运维）。 */
export const ENERGYSTORAGE: IndustryPack = {
  industryId: 'energystorage',
  name: '储能',
  version: '2.0.0',
  depth: 'deep',
  knowledge: {
    notes: ['安全是第一位', 'BMS 与并网强耦合', '运维需远程监控'],
    painPoints: ['安全隐患大', '并网标准不一', '运维数据分散'],
    difficulties: ['热失控预警', '多电芯一致性'],
    policies: ['电力安全监管', '并网技术标准', '数据安全法'],
    processes: ['并网审批', '安全演练'],
    workHabits: ['安全优先'],
    unspokenRules: ['安全策略须双人确认', '远程运维加密'],
  },
  stageEnrichments: {
    1: { notes: ['确认并网与安全边界'], risks: [{ text: '并网边界不清', level: '中' }] },
    2: { notes: ['安全与运维现状调研'], risks: [{ text: '安全数据缺失', level: '中' }] },
    3: { notes: ['BMS 与安全架构设计'], risks: [{ text: '热失控预警不足', level: '高' }] },
    4: { notes: ['受控环境部署'], risks: [{ text: '部署影响电网', level: '高' }] },
    5: { notes: ['联调与压测'] },
    6: { notes: ['运维培训'] },
    7: { notes: ['安全复盘'], aiEntryPoints: ['AI 生成安全复盘报告'] },
  },
  complianceChecks: [{ id: 'ess-safety', stage: 3, text: '热失控预警设计是否达标', severity: 'block' }],
  painPoints: [{ id: 'ess-pn1', title: '安全隐患大', stageHint: [2] }],
  risks: [{ id: 'ess-rk1', title: '热失控预警不足', level: '高', stageHint: [3] }],
  aiEntryPoints: [{ id: 'ess-ai1', title: 'AI 生成热失控预警方案', stageHint: [3] }],
};
