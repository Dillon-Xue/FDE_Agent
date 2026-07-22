// ============================================================================
// aiPlanService —— 大模型综合分析生成项目计划与文档（v1.2.0）
// 输入：行业知识库、SOP、模板、项目信息；输出：阶段增强内容与文档叙述段。
// 与原有规则引擎互补：规则负责结构/时间窗/IO 骨架，AI 负责基于材料的深度内容。
// ============================================================================

import type { IndustryId, ProjectOverview, CommonContent, PlanCard, SectionNode } from '../../types';
import type { SopDoc } from '../../types/sop';
import { getIndustryPack } from '../../data/industryPacks';
import { chatWithIndustry } from './aiResolver';

export interface AiPlanContext {
  industryId: IndustryId;
  overview: ProjectOverview;
  sensitive: boolean;
  totalWeeks: number;
  sop?: SopDoc | null;
  templateNames?: string[];
}

export interface AiEnrichment {
  /** 每阶段增强（key 为阶段号 1-7）。 */
  stageEnhancements: Partial<Record<number, {
    notes: string[];
    aiEntryPoints: string[];
    aiLimitations: string[];
    risks: { text: string; level: '高' | '中' | '低' }[];
    tasks: string[];
  }>>;
  /** 项目级通用内容增强。 */
  common: Partial<CommonContent>;
}

/** 将行业知识库与项目信息压缩为提示词上下文。 */
function buildContextPrompt(ctx: AiPlanContext): string {
  const pack = getIndustryPack(ctx.industryId);
  const k = pack.knowledge;
  return [
    '## 项目信息',
    `- 客户：${ctx.overview.client}`,
    `- 行业：${pack.name}`,
    `- 周期：${ctx.totalWeeks} 周`,
    `- 预算：${ctx.overview.budget || '未填'}`,
    `- 改造目标：${ctx.overview.transformGoals}`,
    `- 客户需求：${ctx.overview.customerNeeds}`,
    `- 客户痛点：${ctx.overview.customerPainPoints}`,
    `- 对接系统：${ctx.overview.integrationSystems || '未填'}`,
    `- 客户现有工具：${ctx.overview.customerTools || '未填'}`,
    `- 项目背景：${ctx.overview.overview}`,
    '',
    '## 行业知识库',
    `政策合规：${k.policies.slice(0, 5).join('；') || '无'}`,
    `行业痛点：${k.painPoints.slice(0, 5).join('；') || '无'}`,
    `难点：${k.difficulties.slice(0, 5).join('；') || '无'}`,
    `业务流程：${k.processes.slice(0, 5).join('；') || '无'}`,
    `工作习惯：${k.workHabits.slice(0, 5).join('；') || '无'}`,
    `潜规则：${k.unspokenRules.slice(0, 5).join('；') || '无'}`,
    '',
    ctx.sop ? `## SOP：${ctx.sop.title}\n${ctx.sop.content.slice(0, 3000)}` : '## SOP：未关联',
    '',
    ctx.templateNames?.length ? `## 模板集：${ctx.templateNames.join('、')}` : '## 模板集：未关联',
  ].join('\n');
}

/**
 * 调用大模型生成阶段增强内容。
 * 返回 JSON 结构：{ stageEnhancements: { "1": { notes, aiEntryPoints, aiLimitations, risks, tasks }, ... }, common: { aiEntryPoints, riskPoints, industryPainPoints } }
 */
export async function generateAiEnrichment(ctx: AiPlanContext): Promise<AiEnrichment | undefined> {
  try {
    const prompt = buildContextPrompt(ctx);
    const res = await chatWithIndustry(
      ctx.industryId,
      [
        {
          role: 'system',
          content:
            '你是 FDE 交付专家。请根据行业知识库、SOP、模板集和项目信息，生成 7 阶段交付计划的增强内容。输出严格为 JSON，不要解释。',
        },
        {
          role: 'user',
          content: `${prompt}\n\n请按以下 JSON 格式输出（stageEnhancements 的 key 为阶段号 1-7，risks 的 level 只能是 高/中/低）：\n{\n  "stageEnhancements": {\n    "1": {\n      "notes": ["string"],\n      "aiEntryPoints": ["string"],\n      "aiLimitations": ["string"],\n      "risks": [{"text":"string","level":"中"}],\n      "tasks": ["string"]\n    }\n  },\n  "common": {\n    "aiEntryPoints": [{"id":"ai-1","title":"string"}],\n    "riskPoints": [{"id":"risk-1","title":"string","level":"中"}],\n    "industryPainPoints": [{"id":"pain-1","title":"string"}]\n  }\n}`,
        },
      ],
      { temperature: 0.5, maxTokens: 4000, json: true, sensitive: ctx.sensitive },
    );
    const parsed = JSON.parse(res.text) as AiEnrichment;
    return normalizeEnrichment(parsed);
  } catch (e) {
    // AI 不可用或解析失败：静默降级，由规则引擎兜底
    console.warn('AI 计划增强失败：', e instanceof Error ? e.message : e);
    return undefined;
  }
}

function normalizeEnrichment(data: AiEnrichment): AiEnrichment {
  const out: AiEnrichment = { stageEnhancements: {}, common: {} };
  if (data.stageEnhancements) {
    for (let i = 1; i <= 7; i += 1) {
      const s = data.stageEnhancements[i];
      if (!s) continue;
      out.stageEnhancements[i] = {
        notes: Array.isArray(s.notes) ? s.notes.filter(Boolean) : [],
        aiEntryPoints: Array.isArray(s.aiEntryPoints) ? s.aiEntryPoints.filter(Boolean) : [],
        aiLimitations: Array.isArray(s.aiLimitations) ? s.aiLimitations.filter(Boolean) : [],
        risks: Array.isArray(s.risks) ? s.risks.filter((r) => r.text) : [],
        tasks: Array.isArray(s.tasks) ? s.tasks.filter(Boolean) : [],
      };
    }
  }
  if (data.common) {
    out.common = {
      aiEntryPoints: data.common.aiEntryPoints,
      riskPoints: data.common.riskPoints,
      industryPainPoints: data.common.industryPainPoints,
    };
  }
  return out;
}

/** 将 AI 增强合并到现有计划卡（不覆盖规则生成的结构，仅追加内容）。 */
export function mergeAiEnrichmentIntoPlan(stages: PlanCard[], enrichment?: AiEnrichment): PlanCard[] {
  if (!enrichment) return stages;
  return stages.map((s) => {
    const e = enrichment.stageEnhancements?.[s.stage];
    if (!e) return s;
    const seen = new Set<string>();
    const uniq = (arr: string[]) => arr.filter((x) => !seen.has(x) && seen.add(x));
    return {
      ...s,
      notes: uniq([...s.notes, ...e.notes]),
      aiEntryPoints: uniq([...s.aiEntryPoints, ...e.aiEntryPoints]),
      aiLimitations: uniq([...s.aiLimitations, ...e.aiLimitations]),
      risks: [
        ...s.risks,
        ...e.risks.filter((r) => !s.risks.some((ex) => ex.text === r.text)),
      ],
      tasks: [
        ...s.tasks,
        ...e.tasks
          .filter((t) => !s.tasks.some((ex) => ex.text === t))
          .map((t, i) => ({ id: `ai-${s.stage}-${i}`, text: t, done: false })),
      ],
    };
  });
}

/** 将 AI 增强合并到项目级通用内容。 */
export function mergeAiEnrichmentIntoCommon(common: CommonContent, enrichment?: AiEnrichment): CommonContent {
  if (!enrichment?.common) return common;
  const c = enrichment.common;
  return {
    ...common,
    aiEntryPoints: c.aiEntryPoints?.length ? [...common.aiEntryPoints, ...c.aiEntryPoints] : common.aiEntryPoints,
    riskPoints: c.riskPoints?.length ? [...common.riskPoints, ...c.riskPoints] : common.riskPoints,
    industryPainPoints: c.industryPainPoints?.length
      ? [...common.industryPainPoints, ...c.industryPainPoints]
      : common.industryPainPoints,
  };
}

/** 用 AI 撰写单个文档章节的叙述段（比 DocEngine 更丰富的上下文）。 */
export async function generateSectionNarrative(
  industryId: IndustryId,
  node: SectionNode,
  overview: ProjectOverview,
  sensitive: boolean,
): Promise<string | undefined> {
  try {
    const pack = getIndustryPack(industryId);
    const knowledge = [
      ...pack.knowledge.policies.slice(0, 3),
      ...pack.knowledge.painPoints.slice(0, 3),
      ...pack.knowledge.unspokenRules.slice(0, 3),
    ].join('；');
    const res = await chatWithIndustry(
      industryId,
      [
        {
          role: 'system',
          content: '你是 FDE 交付写作助手，基于项目信息撰写专业、简洁的中文文档段落。',
        },
        {
          role: 'user',
          content: [
            `文档章节：${node.title}`,
            node.guidance ? `填写指引：${node.guidance}` : '',
            `客户：${overview.client}，行业：${pack.name}`,
            `改造目标：${overview.transformGoals}`,
            `客户需求：${overview.customerNeeds}`,
            `客户痛点：${overview.customerPainPoints}`,
            knowledge ? `行业要点：${knowledge}` : '',
            '请直接输出该段正文（中文，2-4 句，专业简洁，不要解释、不要标题）。',
          ]
            .filter(Boolean)
            .join('\n'),
        },
      ],
      { temperature: 0.6, maxTokens: 600, sensitive },
    );
    return res.text.trim() || undefined;
  } catch {
    return undefined;
  }
}
