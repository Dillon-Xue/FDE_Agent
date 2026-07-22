// ============================================================================
// FieldMatcher —— 规则字段映射（PRD §8.2 / architecture-v2 §7「字段映射规则」）
// 依据章节标题 / 💡填写指引 / 【】占位符 的关键词，命中项目结构化字段则直填；
// 不命中但属叙述性段落则交 AI（见 DocEngine）；均无可写则红字。
// ============================================================================

import type {
  ProjectOverview,
  CommonContent,
  CommonItem,
  Period,
} from '../../types';

/** 匹配结果。 */
export interface FieldMatch {
  fieldRef: string;
  value: string;
}

/** 匹配上下文（仅取字段，不依赖 AI）。 */
export interface MatchContext {
  overview: ProjectOverview;
  common: CommonContent;
}

function fmtPeriod(p: Period): string {
  return p.start && p.end ? `${p.start} ~ ${p.end}` : p.start || p.end || '';
}

function joinItems(items: CommonItem[]): string {
  return items.map((i) => i.title).join('；');
}

function f(fieldRef: string, value: string): FieldMatch | null {
  return value && value.trim() ? { fieldRef, value: value.trim() } : null;
}

function includesAny(text: string, keys: string[]): boolean {
  return keys.some((k) => text.includes(k));
}

/**
 * 规则匹配单个节点。
 * @returns 命中则 {fieldRef,value}，否则 null（交由 AI 叙述或标红）。
 */
export function matchField(text: string, ctx: MatchContext): FieldMatch | null {
  const o = ctx.overview;
  const c = ctx.common;
  const t = text;

  // 更具体的关键词组必须排在泛匹配组之前，否则标题含「客户」二字的
  // 具体章节（如「客户需求」「客户业务现状」）会被 client 组的「客户」抢先命中，
  // 误填为 overview.client；同理 industryPainPoints（行业痛点）须排在
  // customerPainPoints（痛点）之前，避免「痛点」截获「行业痛点」。
  if (includesAny(t, ['客户需求', '需求', '建设内容'])) return f('overview.customerNeeds', o.customerNeeds);
  if (includesAny(t, ['行业痛点', '行业难点', '行业风险'])) return f('common.industryPainPoints', joinItems(c.industryPainPoints));
  if (includesAny(t, ['痛点', '现状', '业务现状', '问题'])) return f('overview.customerPainPoints', o.customerPainPoints);
  if (includesAny(t, ['客户名称', '客户', '甲方', '乙方', '建设单位'])) return f('overview.client', o.client);
  if (includesAny(t, ['预算', '合同金额', '项目金额', '金额'])) return f('overview.budget', o.budget);
  if (includesAny(t, ['成本', '投入'])) return f('overview.cost', o.cost);
  if (includesAny(t, ['对接系统', '对接', '集成系统', '集成'])) return f('overview.integrationSystems', o.integrationSystems);
  if (includesAny(t, ['工具', 'tool', '平台选型'])) return f('overview.customerTools', o.customerTools);
  if (includesAny(t, ['周期', '起止', '计划完成', '启动日期', '完工', '时间'])) return f('overview.period', fmtPeriod(o.period));
  if (includesAny(t, ['项目目标', '改造目标', '建设目标', '目标'])) return f('overview.transformGoals', o.transformGoals);
  if (includesAny(t, ['项目背景', '背景', '来源', '概述', '简介', '立项'])) return f('overview.overview', o.overview);
  if (includesAny(t, ['风险点', '风险'])) return f('common.riskPoints', joinItems(c.riskPoints));
  if (includesAny(t, ['ai切入', 'ai 切入', '智能切入', 'ai应用', 'ai 应用'])) return f('common.aiEntryPoints', joinItems(c.aiEntryPoints));

  return null;
}

/** 判断某段文本是否为「叙述性」内容（需要 AI 撰写，而非简单字段）。 */
export function isNarrative(text: string): boolean {
  return includesAny(text, [
    '描述',
    '说明',
    '阐述',
    '概述',
    '介绍',
    '分析',
    '总结',
    '请',
    '编写',
    '撰写',
    '补充',
  ]);
}
