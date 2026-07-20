import type { IndustryPack } from '../../types';

/** 航空航天（deep：适航/质量体系/高可靠）。 */
export const AEROSPACE: IndustryPack = {
  industryId: 'aerospace',
  name: '航空航天',
  version: '2.0.0',
  depth: 'deep',
  knowledge: {
    notes: ['高可靠、强质量体系', '适航认证周期长', '文档追溯要求高'],
    painPoints: ['质量追溯链路长', '适航文档繁琐', '跨学科协同难'],
    difficulties: ['高可靠设计', '实时性保障'],
    policies: ['适航规章(CCAR)', '质量体系(AS9100)', '数据安全法'],
    processes: ['适航评审', '质量审计'],
    workHabits: ['文档即证据'],
    unspokenRules: ['每个变更须可追溯', '测试须留痕'],
  },
  stageEnrichments: {
    1: { notes: ['确认适航与质量体系边界'] },
    2: { notes: ['需求可追溯性确认'], risks: [{ text: '需求追溯断裂', level: '中' }] },
    3: { notes: ['高可靠架构设计'], risks: [{ text: '可靠性不达标', level: '高' }] },
    4: { notes: ['受控环境部署'] },
    5: { notes: ['严格测试与回归'], risks: [{ text: '测试覆盖不足', level: '中' }] },
    6: { notes: ['适航验收材料'], risks: [{ text: '验收材料缺漏', level: '高' }] },
    7: { notes: ['运行复盘'], aiEntryPoints: ['AI 生成复盘报告'] },
  },
  complianceChecks: [{ id: 'aero-air', stage: 6, text: '适航验收材料是否齐备', severity: 'block' }],
  painPoints: [{ id: 'aero-pn1', title: '质量追溯链路长', stageHint: [2] }],
  risks: [{ id: 'aero-rk1', title: '可靠性不达标', level: '高', stageHint: [3] }],
  aiEntryPoints: [{ id: 'aero-ai1', title: 'AI 辅助生成概要设计模板', stageHint: [3] }],
};
