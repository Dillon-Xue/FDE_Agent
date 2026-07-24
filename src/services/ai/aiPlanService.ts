// ============================================================================
// aiPlanService —— 大模型综合分析生成项目计划与文档（v1.2.0）
// 输入：行业知识库、SOP、模板、项目信息；输出：阶段增强内容与文档叙述段。
// 与原有规则引擎互补：规则负责结构/时间窗/IO 骨架，AI 负责基于材料的深度内容。
// ============================================================================

import type { IndustryId, ProjectOverview, CommonContent, CommonItem, PlanCard, SectionNode } from '../../types';
import type { SopDoc } from '../../types/sop';
import { getIndustryPack } from '../../data/industryPacks';
import { chatWithIndustry } from './aiResolver';

// ---------------------------------------------------------------------------
// 并发与缓存控制：避免文档填充时一次性触发大量 LLM 请求导致 429
// ---------------------------------------------------------------------------

/** 文档叙述段结果缓存（key = industryId + sectionTitle + clientName）。 */
const narrativeCache = new Map<string, string>();

/** 简易并发控制器，同时只允许 2 个 LLM 请求。 */
class ConcurrencyLimiter {
  private running = 0;
  private queue: Array<() => void> = [];
  constructor(private limit: number) {}
  async acquire(): Promise<() => void> {
    if (this.running < this.limit) {
      this.running += 1;
      return () => {
        this.running -= 1;
        const next = this.queue.shift();
        if (next) next();
      };
    }
    await new Promise<void>((resolve) => this.queue.push(resolve));
    return this.acquire();
  }
}
const llmLimiter = new ConcurrencyLimiter(2);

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
    `工作习惯：${k.workHabits.slice(0, 3).join('；') || '无'}`,
    `潜规则：${k.unspokenRules.slice(0, 3).join('；') || '无'}`,
    `行业知识笔记摘要：\n${k.notes.join('\n').slice(0, 1200)}`,
    '',
    ctx.sop ? `## SOP：${ctx.sop.title}\n${ctx.sop.content.slice(0, 1200)}` : '## SOP：未关联',
    '',
    ctx.templateNames?.length ? `## 模板集：${ctx.templateNames.join('、')}` : '## 模板集：未关联',
  ].join('\n');
}

/**
 * 调用大模型生成阶段增强内容。
 * 返回 JSON 结构：{ stageEnhancements: { "1": { notes, aiEntryPoints, aiLimitations, risks, tasks }, ... }, common: { aiEntryPoints, riskPoints, industryPainPoints } }
 */
export async function generateAiEnrichment(ctx: AiPlanContext): Promise<AiEnrichment | undefined> {
  const release = await llmLimiter.acquire();
  try {
    const prompt = buildContextPrompt(ctx);
    console.log('[AI] 开始生成项目计划增强', {
      industryId: ctx.industryId,
      client: ctx.overview.client,
      sensitive: ctx.sensitive,
      totalWeeks: ctx.totalWeeks,
      sopTitle: ctx.sop?.title ?? '未关联',
      templateNames: ctx.templateNames ?? '未关联',
      promptLength: prompt.length,
    });
    console.log('[AI] 提示词全文:\n', prompt);
    const res = await chatWithIndustry(
      ctx.industryId,
      [
        {
          role: 'system',
          content:
            '你是 FDE 交付专家。请基于项目信息、行业知识库和 SOP，为项目生成增强内容。\n特别注意：必须生成项目级通用内容（common），每条 title 必须具体、有信息量，禁止空字符串或占位符。\n即使行业知识库为空，也要基于「客户 / 改造目标 / 客户需求 / 客户痛点 / 项目背景」推理生成。\n输出严格为 JSON，不要解释。',
        },
        {
          role: 'user',
          content: `${prompt}\n\n请按以下 JSON 格式输出。stageEnhancements 的 key 为阶段号 1-7，risks 的 level 只能是 高/中/低。\ncommon 必须包含 3-5 条具体条目，示例：\n- industryPainPoints: [{"id":"pain-1","title":"杭州高速无人机巡检数据格式不统一，多源数据难以融合分析"}]\n- aiEntryPoints: [{"id":"ai-1","title":"基于 CV 的无人机巡检图像自动缺陷识别"}]\n- riskPoints: [{"id":"risk-1","title":"低空空域审批流程长，影响试点进度","level":"高"}]\n\n{\n  "stageEnhancements": {\n    "1": {\n      "notes": ["string"],\n      "aiEntryPoints": ["string"],\n      "aiLimitations": ["string"],\n      "risks": [{"text":"string","level":"中"}],\n      "tasks": ["string"]\n    }\n  },\n  "common": {\n    "aiEntryPoints": [{"id":"ai-1","title":"string"}],\n    "riskPoints": [{"id":"risk-1","title":"string","level":"中"}],\n    "industryPainPoints": [{"id":"pain-1","title":"string"}]\n  }\n}`,
        },
      ],
      { temperature: 0.5, maxTokens: 4000, json: true, sensitive: ctx.sensitive },
    );
    console.log('[AI] LLM 原始响应长度:', res.text?.length ?? 0);
    console.log('[AI] LLM 原始响应:\n', res.text);
    const parsed = JSON.parse(res.text) as AiEnrichment;
    const normalized = normalizeEnrichment(parsed);
    console.log('[AI] 解析并归一化后:', {
      stageCount: Object.keys(normalized.stageEnhancements ?? {}).length,
      commonAiEntryPoints: normalized.common?.aiEntryPoints?.length ?? 0,
      commonRiskPoints: normalized.common?.riskPoints?.length ?? 0,
      commonPainPoints: normalized.common?.industryPainPoints?.length ?? 0,
    });
    const hasAnyCommon =
      (normalized.common?.aiEntryPoints?.length ?? 0) > 0 ||
      (normalized.common?.riskPoints?.length ?? 0) > 0 ||
      (normalized.common?.industryPainPoints?.length ?? 0) > 0;
    if (!hasAnyCommon) {
      console.log('[AI] LLM 返回 common 为空，启用规则兜底');
      normalized.common = buildFallbackCommon(ctx);
    }
    return normalized;
  } catch (e) {
    // AI 不可用或解析失败：静默降级，由规则引擎兜底
    console.warn('[AI] 计划增强失败：', e instanceof Error ? e.message : e);
    return undefined;
  } finally {
    release();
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
    const validItem = (it: any) => it && typeof it.title === 'string' && it.title.trim().length > 0;
    out.common = {
      aiEntryPoints: (data.common.aiEntryPoints ?? []).filter(validItem),
      riskPoints: (data.common.riskPoints ?? []).filter(validItem),
      industryPainPoints: (data.common.industryPainPoints ?? []).filter(validItem),
    };
  }
  return out;
}

let fallbackSeq = 0;
function fallbackUid(prefix: string): string {
  fallbackSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${fallbackSeq}`;
}

/** 当 LLM 未返回有效项目级通用内容时，基于项目信息做规则兜底。 */
export function buildFallbackCommon(ctx: AiPlanContext): CommonContent {
  const { overview, industryId } = ctx;
  const pack = getIndustryPack(industryId);
  const k = pack.knowledge;

  // 1) 行业痛点：从用户输入的客户痛点拆分，或从知识库笔记中提取含痛点关键词的短句
  const painInput = overview.customerPainPoints || '';
  const painSentences = painInput
    .split(/[。；;\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 8 && s.length <= 80);
  const notePainSentences = k.notes
    .join('\n')
    .split(/[。；;\n]/)
    .map((s) => s.trim())
    .filter((s) => /痛点|问题|困难|挑战|不足|缺失|风险|瓶颈|复杂|滞后|分散|孤岛/.test(s) && s.length >= 8 && s.length <= 80)
    .slice(0, 3);
  const industryPainPoints: CommonItem[] = [...new Set([...painSentences, ...notePainSentences])].slice(0, 5).map((title) => ({
    id: fallbackUid('pn'),
    title,
  }));

  // 2) AI 切入点：基于改造目标 + 行业名称生成
  const goals = overview.transformGoals || '';
  const aiEntryPoints: CommonItem[] = [];
  if (goals) {
    aiEntryPoints.push({ id: fallbackUid('ai'), title: `围绕「${goals}」构建 ${pack.name} 智能决策辅助能力` });
  }
  if (overview.customerNeeds) {
    aiEntryPoints.push({ id: fallbackUid('ai'), title: `基于客户需求「${overview.customerNeeds.slice(0, 30)}」设计 AI 赋能场景` });
  }
  // 从知识库中抓取含 AI/智能/预测/识别/调度等关键词的短句
  k.notes
    .join('\n')
    .split(/[。；;\n]/)
    .map((s) => s.trim())
    .filter((s) => /AI|智能|预测|识别|调度|优化|自动化|大模型|视觉|NLP/.test(s) && s.length >= 8 && s.length <= 80)
    .slice(0, 3)
    .forEach((title) => aiEntryPoints.push({ id: fallbackUid('ai'), title }));

  // 3) 风险点：通用项目风险 + 行业关键词
  const riskPoints: CommonItem[] = [
    { id: fallbackUid('rk'), title: `${pack.name} 监管政策与合规要求变化带来的落地不确定性`, level: '中' },
    { id: fallbackUid('rk'), title: `客户需求与现场实际存在偏差，导致方案返工`, level: '中' },
    { id: fallbackUid('rk'), title: `多系统对接复杂，集成周期超出预期`, level: '中' },
  ];
  if (overview.integrationSystems) {
    riskPoints.push({ id: fallbackUid('rk'), title: `与 ${overview.integrationSystems} 对接存在接口不稳定或数据质量风险`, level: '中' });
  }

  return {
    aiEntryPoints: aiEntryPoints.slice(0, 5),
    riskPoints: riskPoints.slice(0, 5),
    industryPainPoints,
    notes: [],
    aiLimitations: [],
    archHints: [],
    reportPoints: [],
  };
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

/** 用 AI 撰写单个文档章节的叙述段（带缓存与并发控制）。 */
export async function generateSectionNarrative(
  industryId: IndustryId,
  node: SectionNode,
  overview: ProjectOverview,
  sensitive: boolean,
): Promise<string | undefined> {
  const cacheKey = `${industryId}|${node.title}|${overview.client}`;
  const cached = narrativeCache.get(cacheKey);
  if (cached) {
    console.log('[AI] 文档叙述段命中缓存', { sectionTitle: node.title });
    return cached;
  }

  try {
    const release = await llmLimiter.acquire();
    try {
      const pack = getIndustryPack(industryId);
      const knowledge = [
        ...pack.knowledge.policies.slice(0, 2),
        ...pack.knowledge.painPoints.slice(0, 2),
        ...pack.knowledge.unspokenRules.slice(0, 2),
        ...pack.knowledge.notes.slice(0, 3),
      ].join('；').slice(0, 600);
      console.log('[AI] 开始生成文档叙述段', {
        industryId,
        sectionTitle: node.title,
        sensitive,
        knowledgeLength: knowledge.length,
      });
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
              node.industryHint ? `行业专项指引：\n${node.industryHint}` : '',
              '请直接输出该段正文（中文，2-4 句，专业简洁，不要解释、不要标题）。',
            ]
              .filter(Boolean)
              .join('\n'),
          },
        ],
        { temperature: 0.6, maxTokens: 600, sensitive },
      );
      const text = res.text.trim();
      console.log('[AI] 文档叙述段生成结果:', {
        sectionTitle: node.title,
        resultLength: text.length,
        result: text,
      });
      if (text) {
        narrativeCache.set(cacheKey, text);
      }
      return text || undefined;
    } finally {
      release();
    }
  } catch (e) {
    console.warn('[AI] 文档叙述段生成失败:', e instanceof Error ? e.message : e);
    return undefined;
  }
}
