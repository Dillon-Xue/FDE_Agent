// ============================================================================
// DocEngine —— 文档生成核心（architecture-v2 §3.2 / PRD §八）
// fillTemplate: 解析后的 IR + 项目上下文 → 结构化直填 + AI 叙述段 + 未匹配标红
// 输出可编辑的 GeneratedDoc（内部结构化 JSON）。
// ============================================================================

import type {
  TemplateIR,
  SectionNode,
  GeneratedDoc,
  ProjectOverview,
  CommonContent,
  IndustryPack,
  AiMode,
  Attachment,
  FieldMap,
  Cell,
} from '../../types';
import { computeCompletion } from '../../types/template';
import { matchField, isNarrative, type MatchContext } from './FieldMatcher';
import { generateSectionNarrative } from '../ai/aiPlanService';

/** 填充上下文。 */
export interface FillContext {
  projectId: string;
  overview: ProjectOverview;
  common: CommonContent;
  pack: IndustryPack;
  stage: number;
  aiMode: AiMode;
  sensitive: boolean;
  attachments: Attachment[];
  /** RAG 检索得到的参考文本（P0 轻量：最近导入附件全文）。 */
  ragContext?: string;
}

/** 关键词命中（大小写不敏感）。 */
function includesAny(text: string, keys: string[]): boolean {
  return keys.some((k) => text.includes(k));
}

/**
 * 离线叙述段合成：AI 不可用时，依据章节标题/指引关键词从结构化数据拼出一段中文。
 * 关键词分组与 FieldMatcher 保持一致；命中关键词但对应数据为空 → 返回 ''
 * （交由最终标红），使真正缺失的字段仍以红字呈现。
 */
function composeNarrative(node: SectionNode, ctx: FillContext): string {
  const o = ctx.overview;
  const c = ctx.common;
  const t = `${node.title} ${node.guidance ?? ''}`.toLowerCase();

  // 背景/来源/立项/概述/简介
  if (includesAny(t, ['项目背景', '背景', '来源', '概述', '简介', '立项'])) {
    const parts: string[] = [];
    if (o.overview?.trim()) parts.push(o.overview.trim());
    if (o.customerPainPoints?.trim()) parts.push(`业务现状：${o.customerPainPoints.trim()}`);
    const pains = ctx.pack.knowledge.painPoints.slice(0, 2);
    if (pains.length) parts.push(pains.join('；'));
    return parts.join('；');
  }
  // 目标/改造/建设
  if (includesAny(t, ['项目目标', '改造目标', '建设目标', '目标'])) {
    return o.transformGoals?.trim() ?? '';
  }
  // 需求/建设内容
  if (includesAny(t, ['客户需求', '需求', '建设内容'])) {
    return o.customerNeeds?.trim() ?? '';
  }
  // 现状/痛点/瓶颈
  if (includesAny(t, ['痛点', '现状', '业务现状', '问题', '瓶颈'])) {
    return o.customerPainPoints?.trim() ?? '';
  }
  // 对接/集成/系统
  if (includesAny(t, ['对接系统', '对接', '集成系统', '集成', '系统'])) {
    return o.integrationSystems?.trim() ?? '';
  }
  // 预算/金额
  if (includesAny(t, ['预算', '合同金额', '项目金额', '金额'])) {
    return o.budget?.trim() ?? '';
  }
  // 周期/起止/时间
  if (includesAny(t, ['周期', '起止', '计划完成', '启动日期', '完工', '时间'])) {
    const start = o.period?.start ?? '';
    const end = o.period?.end ?? '';
    if (start || end) return `${start} ~ ${end}`;
    return '';
  }
  // 风险
  if (includesAny(t, ['风险点', '风险'])) {
    return (c.riskPoints ?? [])
      .map((i) => `“${i.title}（${i.level ?? ''}）”`)
      .join('；');
  }
  // AI 切入/智能
  if (includesAny(t, ['ai切入', 'ai 切入', '智能切入', 'ai应用', 'ai 应用', '智能'])) {
    return (c.aiEntryPoints ?? []).map((i) => i.title).join('；');
  }
  // 行业痛点/难点
  if (includesAny(t, ['行业痛点', '行业难点', '行业风险', '难点'])) {
    return (c.industryPainPoints ?? [])
      .map((i) => (i.quantified ? `${i.title}（${i.quantified}）` : i.title))
      .join('；');
  }
  // 架构/部署拓扑
  if (includesAny(t, ['架构', '部署', '拓扑'])) {
    const sys = o.integrationSystems?.trim() || '现有';
    return `基于 ${sys} 系统集成，面向 ${o.industryName ?? ''} 场景，详见部署方案与运维手册。`;
  }
  // 议程/目录/总结/标题/核心内容（pptx）
  if (includesAny(t, ['议程', '目录', '总结', '标题', '核心内容'])) {
    const parts: string[] = [];
    if (o.client?.trim()) parts.push(o.client.trim());
    if (o.transformGoals?.trim()) parts.push(o.transformGoals.trim());
    return parts.join('：');
  }

  return '';
}

/** 递归填充单个节点。 */
async function fillNode(node: SectionNode, ctx: FillContext, fieldMap: FieldMap): Promise<SectionNode> {
  if (node.type === 'heading') {
    const children = node.children ? await Promise.all(node.children.map((c) => fillNode(c, ctx, fieldMap))) : [];
    return { ...node, filled: true, children };
  }

  if (node.type === 'table') {
    const rows: Cell[][] = (node.rows ?? []).map((row) =>
      row.map((cell) => {
        const text = `${cell.placeholder ?? ''} ${cell.value ?? ''}`;
        const m = matchField(text, ctx as MatchContext);
        if (m && m.value) return { ...cell, value: m.value, filled: true };
        if (cell.value) return { ...cell, filled: true };
        return { ...cell, filled: false };
      }),
    );
    return { ...node, rows, filled: true };
  }

  // paragraph / placeholder：先规则匹配字段
  const text = `${node.title} ${node.guidance ?? ''} ${node.placeholder ?? ''}`;
  const m = matchField(text, ctx as MatchContext);
  if (m && m.value) {
    fieldMap[node.id] = m.fieldRef;
    return { ...node, value: m.value, filled: true, fieldRef: m.fieldRef, redHint: undefined };
  }

  // 无直接字段：叙述性段落尝试 AI 撰写
  if (isNarrative(text) || node.guidance) {
    console.log('[Doc] 尝试 AI 填充叙述段', { nodeId: node.id, title: node.title, industryId: ctx.pack.industryId });
    try {
      const text2 = await generateSectionNarrative(ctx.pack.industryId, node, ctx.overview, ctx.sensitive);
      if (text2) {
        console.log('[Doc] AI 填充成功', { nodeId: node.id, title: node.title, textLength: text2.length });
        fieldMap[node.id] = 'ai.narrative';
        return { ...node, value: text2, filled: true, fieldRef: 'ai.narrative', redHint: undefined };
      }
      console.log('[Doc] AI 返回空，尝试离线合成', { nodeId: node.id, title: node.title });
    } catch (e) {
      console.warn('[Doc] AI 填充失败，尝试离线合成:', e instanceof Error ? e.message : e);
      // AI 不可用：尝试用结构化数据离线合成（下方 composeNarrative）
    }
  }

  // AI 不可用或未命中：用结构化数据离线合成叙述段（命中关键词且有数据即填充）
  const composed = composeNarrative(node, ctx);
  if (composed) {
    return { ...node, value: composed, filled: true, fieldRef: 'composed', redHint: undefined };
  }

  // 无法填充：红字
  return { ...node, value: '', filled: false, redHint: '需填写' };
}

/**
 * 行业专项增强：把行业包的阶段数据注入 IR 各叶子节点的 industryHint，
 * 供 AI 叙述（generateSectionNarrative）使用，不影响 guidance（避免污染离线 composeNarrative 关键词匹配）。
 * 纯函数，深拷贝 IR，不修改入参；无增强数据时原样返回。
 */
export function enhanceTemplate(ir: TemplateIR, pack: IndustryPack, stage: number): TemplateIR {
  if (!pack || !pack.stageEnrichments) return ir;
  const block = buildEnrichmentBlock(pack, stage);
  if (!block) return ir;
  const sections = ir.sections.map((s) => enhanceNode(s, block));
  return { ...ir, sections };
}

function enhanceNode(node: SectionNode, block: string): SectionNode {
  if (node.type === 'heading') {
    const children = node.children ? node.children.map((c) => enhanceNode(c, block)) : node.children;
    return { ...node, children };
  }
  if (node.type === 'table') return node; // 表格单元格不参与 AI 叙述
  return { ...node, industryHint: node.industryHint ? `${node.industryHint}\n${block}` : block };
}

function buildEnrichmentBlock(pack: IndustryPack, stage: number): string | null {
  const lines: string[] = [];
  const se = pack.stageEnrichments[stage];
  if (se) {
    if (se.notes?.length) lines.push(`行业注意事项：${se.notes.join('；')}`);
    if (se.risks?.length) lines.push(`行业风险点：${se.risks.map((r) => `${r.text}(${r.level})`).join('；')}`);
    if (se.aiEntryPoints?.length) lines.push(`AI 可辅助：${se.aiEntryPoints.join('；')}`);
    if (se.aiLimitations?.length) lines.push(`AI 受限点：${se.aiLimitations.join('；')}`);
  }
  const cc = (pack.complianceChecks ?? []).filter((c) => c.stage === stage);
  if (cc.length) lines.push(`合规要求：${cc.map((c) => `${c.text}(${c.severity === 'block' ? '强约束' : '建议'})`).join('；')}`);
  const pains = (pack.painPoints ?? []).filter((p) => !p.stageHint || p.stageHint.includes(stage));
  if (pains.length) lines.push(`行业痛点：${pains.map((p) => (p.quantified ? `${p.title}(${p.quantified})` : p.title)).join('；')}`);
  const risks = (pack.risks ?? []).filter((r) => !r.stageHint || r.stageHint.includes(stage));
  if (risks.length) lines.push(`行业风险(全局)：${risks.map((r) => `${r.title}(${r.level})`).join('；')}`);
  const ais = (pack.aiEntryPoints ?? []).filter((a) => !a.stageHint || a.stageHint.includes(stage));
  if (ais.length) lines.push(`AI 切入点(全局)：${ais.map((a) => a.title).join('；')}`);

  if (!lines.length) return null;
  return `🔻 行业专项（${pack.name} · 阶段${stage}）\n${lines.join('\n')}`;
}

export class DocEngine {
  /**
   * 填充模板 IR。
   * @returns 可编辑的 GeneratedDoc（含 sections / fieldMap / completion / redFieldCount）。
   */
  static async fillTemplate(ir: TemplateIR, ctx: FillContext): Promise<GeneratedDoc> {
    console.log('[Doc] 开始填充模板', { templateId: ir.templateId, title: ir.title, projectId: ctx.projectId, stage: ctx.stage });
    // 行业专项增强：把行业包阶段数据注入各节点 industryHint，供 AI 叙述使用（不影响 guidance）
    const enhancedIr = enhanceTemplate(ir, ctx.pack, ctx.stage);
    const fieldMap: FieldMap = {};
    const sections = await Promise.all(enhancedIr.sections.map((s) => fillNode(s, ctx, fieldMap)));
    const { completion, redFieldCount } = computeCompletion(sections);
    console.log('[Doc] 模板填充完成', { templateId: ir.templateId, completion, redFieldCount });

    return {
      docId: `doc-${ctx.projectId}-${ir.templateId}`,
      projectId: ctx.projectId,
      stage: ctx.stage,
      templateId: ir.templateId,
      templateName: ir.title,
      format: ir.format,
      version: 'V1.0.0',
      sections,
      fieldMap,
      completion,
      redFieldCount,
    };
  }

  /** 重新生成（基于现有 IR 与最新上下文）。 */
  static async regenerate(
    ir: TemplateIR,
    ctx: FillContext,
    prevVersion: string,
  ): Promise<GeneratedDoc> {
    const doc = await DocEngine.fillTemplate(ir, ctx);
    doc.version = bumpVersion(prevVersion);
    return doc;
  }
}

/** 版本号自增（主.次.修订）。 */
export function bumpVersion(v: string): string {
  const m = /^V?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  if (!m) return 'V1.1.0';
  const [_, a, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return `V${a}.${b + 1}.0`;
}
