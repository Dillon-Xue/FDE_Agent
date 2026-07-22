import type { IndustryPack } from '../../types';

/** 跨境（deep：关务/外汇/合规/多语言）。 */
export const CROSSBORDER: IndustryPack = {
  industryId: 'crossborder',
  name: '跨境',
  version: '2.0.0',
  depth: 'deep',
  knowledge: {
    notes: ['多法域合规', '数据跨境受限', '多语言运营'],
    painPoints: ['关务复杂', '外汇合规', '多语言内容'],
    difficulties: ['数据跨境合规', '多时区协同'],
    policies: ['数据出境安全评估', '海关法', '外汇管理', '个人信息保护法'],
    processes: ['关务申报', '数据出境评估'],
    workHabits: ['合规先行'],
    unspokenRules: ['数据出境须评估', '本地化存储要求'],
  },
  stageEnrichments: {
    1: { notes: ['确认数据出境与关务范围'], risks: [{ text: '数据出境未评估', level: '高' }] },
    2: { notes: ['多法域合规确认'], risks: [{ text: '法域冲突', level: '中' }] },
    3: { notes: ['多语言与合规架构设计'], aiEntryPoints: ['AI 辅助生成多语言方案'] },
    4: { notes: ['本地化部署'], risks: [{ text: '部署违规', level: '中' }] },
    5: { notes: ['跨境联调'] },
    6: { notes: ['多语言培训'] },
    7: { notes: ['运行复盘'], aiEntryPoints: ['AI 生成复盘报告'] },
  },
  complianceChecks: [{ id: 'xb-border', stage: 1, text: '数据出境安全评估是否完成', severity: 'block' }],
  painPoints: [{ id: 'xb-pn1', title: '关务复杂', stageHint: [2] }],
  risks: [{ id: 'xb-rk1', title: '数据出境未评估', level: '高', stageHint: [1] }],
  aiEntryPoints: [{ id: 'xb-ai1', title: 'AI 生成多语言内容草案', stageHint: [3] }],
};
