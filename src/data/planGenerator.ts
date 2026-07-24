// ============================================================================
// 计划生成引擎（M3）+ 阶段交付物文档生成入口（M2）
// 融合：(a) SOP 通用 7 阶段骨架 + (b) 所选行业包阶段增强 + (c) 项目级通用内容
// 全部本地计算；文档生成调用 DocEngine（结构化直填 + AI 叙述段，失败标红）。
// ============================================================================

import type {
  IndustryPack,
  PlanCard,
  Project,
  ProjectOverview,
  CommonContent,
  RiskItem,
  IOItem,
  TaskItem,
  IndustryId,
  AiMode,
  GeneratedDoc,
  Attachment,
  TimeWindow,
  SectionNode,
  SopDoc,
} from '../types';
import { SOP_STAGES } from './sopStages';
import { getIndustryPack, AUTO_SENSITIVE } from './industryPacks';
import { buildDefaultCommon } from './commonContent';
import { buildSeedSops } from './seedSop';
import { TEMPLATES, templateIdForOutput, templateIdForInput, anchorIdForName } from './templates';
import { DocEngine, type FillContext } from '../services/doc/DocEngine';
import { getEffectiveIr } from '../services/template/templateResolver';
import { storage } from '../services/storage';
import {
  generateAiEnrichment,
  mergeAiEnrichmentIntoPlan,
  mergeAiEnrichmentIntoCommon,
  buildFallbackCommon,
  type AiPlanContext,
} from '../services/ai/aiPlanService';
import { getAssoc } from '../services/industryAssocService';

// ---------------------------------------------------------------------------
// 工具
// ---------------------------------------------------------------------------

function dedupe(arr: string[]): string[] {
  return Array.from(new Set(arr));
}

function dedupeRisks(arr: RiskItem[]): RiskItem[] {
  const seen = new Set<string>();
  const out: RiskItem[] = [];
  for (const r of arr) {
    const key = `${r.text}__${r.level}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(r);
    }
  }
  return out;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

/** 由起止日期推算项目总周数（至少 1 周）。 */
function computeWeeksFromPeriod(period: { start: string; end: string }): number {
  if (!period.start || !period.end) return 8;
  const a = new Date(period.start).getTime();
  const b = new Date(period.end).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return 8;
  return Math.max(1, Math.round((b - a) / (7 * 86400000)));
}

/** AI 推理模式：敏感项目强制本地，否则开发期默认云上 qwen。 */
export function resolveAiMode(sensitive: boolean): AiMode {
  return sensitive ? 'forced-local' : 'cloud';
}

// ---------------------------------------------------------------------------
// 时间窗
// ---------------------------------------------------------------------------

export function computeTimeWindows(totalWeeks: number): { startWeek: number; endWeek: number }[] {
  const out: { startWeek: number; endWeek: number }[] = [];
  let cum = 0;
  for (const stage of SOP_STAGES) {
    const startFrac = cum;
    cum += stage.durationWeight * 100;
    const endFrac = cum;
    const startWeek = clamp(Math.round((startFrac / 100) * totalWeeks), 1, totalWeeks);
    let endWeek = clamp(Math.round((endFrac / 100) * totalWeeks), 1, totalWeeks);
    if (endWeek < startWeek) endWeek = startWeek;
    out.push({ startWeek, endWeek });
  }
  return out;
}

/** 将 Date 转为 ISO yyyy-mm-dd（本地日期，避免 toISOString 的 UTC 偏移）。 */
function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 按项目起止时间 + 各阶段 durationWeight 计算每阶段的实际日期窗与剩余天数。
 * 累计权重基于 SOP_STAGES 的顺序推算；剩余天数 = 该阶段结束日距今天数（可为负=超期）。
 */
function computeDateWindow(
  stageIdx: number,
  period: { start: string; end: string },
): { startDate: string; endDate: string; remainingDays: number } {
  const startDt = period.start ? new Date(period.start) : null;
  const endDt = period.end ? new Date(period.end) : null;
  if (!startDt || !endDt || Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
    return { startDate: '', endDate: '', remainingDays: 0 };
  }
  const totalDays = Math.max(1, Math.round((endDt.getTime() - startDt.getTime()) / 86400000));

  let cumBefore = 0;
  for (let i = 0; i < stageIdx; i += 1) cumBefore += SOP_STAGES[i].durationWeight;
  const stageWeight = SOP_STAGES[stageIdx].durationWeight;

  const startOffset = Math.round(cumBefore * totalDays);
  const endOffset = Math.round((cumBefore + stageWeight) * totalDays);

  const sd = new Date(startDt.getTime() + startOffset * 86400000);
  const ed = new Date(startDt.getTime() + endOffset * 86400000);

  const today = new Date();
  const remainingDays = Math.round((ed.getTime() - today.getTime()) / 86400000);

  return { startDate: toISODate(sd), endDate: toISODate(ed), remainingDays };
}

/**
 * 阶段时间窗展示文案（UI 第 4 轮需求）。
 * - 若已计算具体日期（startDate/endDate 均存在）→ `2026/07/20—2026/07/31（剩3天）`
 * - 否则降级为周格式 `第 1-2 周（剩 3 天）`（防御性编程，兼容旧持久化项目缺日期字段）
 * 所有阶段统一带「剩 N 天」，不再仅当前阶段展示（UI 第 3 轮需求）。
 */
export function formatTimeWindow(tw: TimeWindow): string {
  if (tw.startDate && tw.endDate) {
    return `${formatISODateLabel(tw.startDate)}—${formatISODateLabel(tw.endDate)}（剩${tw.remainingDays}天）`;
  }
  return `第 ${tw.startWeek}-${tw.endWeek} 周（剩 ${tw.remainingDays} 天）`;
}

/** 将 ISO yyyy-mm-dd 转为展示用 YYYY/MM/DD（避免 toLocaleDateString 的时区/语言差异，保持确定性）。 */
function formatISODateLabel(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${y}/${m}/${d}`;
}

// ---------------------------------------------------------------------------
// 计划生成（7 张计划卡）
// ---------------------------------------------------------------------------

export interface NewProjectInput {
  industryId: IndustryId;
  industryName: string;
  sensitive: boolean;
  totalWeeks: number;
  overview: ProjectOverview;
}

/** 单阶段从 SOP 萃取的方法论（注入计划卡）。 */
export interface StageMethodology {
  notes: string[];
  risks: RiskItem[];
}

/** 阶段号 → 方法论 的映射（注入计划卡用）。 */
export type MethodologyMap = Record<number, StageMethodology>;

/**
 * 中文 / 阿拉伯数字阶段序号互转（支持 一~十、十一~十九、二十~九十九）。
 * 用于把 SOP 标题里的「阶段一 / 阶段七 / 阶段3」映射为 1-7 的阿拉伯阶段号。
 */
const CN_DIGITS: Record<string, number> = {
  零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};

function parseStageNumeral(token: string): number {
  if (/^\d+$/.test(token)) return parseInt(token, 10);
  if (token === '十') return 10;
  if (token.startsWith('十')) return 10 + (CN_DIGITS[token[1] ?? ''] ?? 0);
  if (token.endsWith('十')) return (CN_DIGITS[token[0] ?? ''] ?? 1) * 10;
  if (token.includes('十')) {
    const parts = token.split('十');
    return (CN_DIGITS[parts[0] ?? ''] ?? 1) * 10 + (CN_DIGITS[parts[1] ?? ''] ?? 0);
  }
  return CN_DIGITS[token] ?? 0;
}

/**
 * 从单个阶段的正文行中萃取方法论要点。
 * - 子章节标题含「目标 / 关键任务 / 注意事项 / AI 切入 / 产出 / 要点」→ 其下列表项归为 notes；
 * - 子章节标题含「风险」，或行内以「风险：」开头的列表项 → 归为 risks（带级别）。
 * 同时兼容 sop-gen「- 目标：… / - 风险：…（中）」式行内标注。
 */
function extractStageContent(body: string[]): { notes: string[]; risks: RiskItem[] } {
  const notes: string[] = [];
  const risks: RiskItem[] = [];
  let curSection = '';
  const NOTE_SECTION = /注意事项|关键任务|目标|产出|要点|AI\s*切入/;
  const RISK_SECTION = /风险/;
  const NOTE_INLINE = /^(目标|关键任务|注意事项|AI\s*切入(?:点)?|产出|要点)\s*[：:]/;
  const RISK_INLINE = /风险\s*[：:]/;

  for (const raw of body) {
    const line = raw.trim();
    if (!line) continue;
    const h = /^(#{2,6})\s+(.+?)\s*$/.exec(line);
    if (h) {
      curSection = h[2];
      continue;
    }
    const bullet = /^[-*]\s+(.+)$/.exec(line) ?? /^\d+[.、)]\s+(.+)$/.exec(line);
    if (!bullet) continue;
    const txt = bullet[1].trim();
    const lvlMatch = /[（(](高|中|低)[)）]\s*$/.exec(txt);
    const level: RiskItem['level'] = lvlMatch ? (lvlMatch[1] as RiskItem['level']) : '中';
    const isRisk = RISK_SECTION.test(curSection) || RISK_INLINE.test(txt);
    if (isRisk) {
      const riskText = txt.replace(/^风险\s*[：:]\s*/, '').replace(/[（(](高|中|低)[)）]\s*$/, '').trim();
      if (riskText) risks.push({ text: riskText, level });
    } else if (NOTE_SECTION.test(curSection) || NOTE_INLINE.test(txt)) {
      const noteText = txt.replace(/[（(](高|中|低)[)）]\s*$/, '').trim();
      if (noteText) notes.push(noteText);
    }
  }
  return { notes, risks };
}

/**
 * 从 SOP 文档（整篇 Markdown）萃取各阶段方法论（v1.2.0，模块 A，Bug A 修复）。
 * 兼容两种阶段标题格式：
 *   - 「## 3 阶段二 · 业务调研与需求诊断」（sop-gen：中文数字紧跟「阶段」）
 *   - 「# 2 项目启动与进场准备阶段」（sop-med：章节编号 2-8 对应阶段一~七）
 * 启发式：识别阶段标题分段，收集其下「目标 / 关键任务 / 注意事项 / 风险 / AI 切入 / 产出」
 * 要点为 notes，风险要点为 risks；每条 notes 以「依据 SOP：<标题>」标注来源（PRD AC / 测试验收）。
 * 用于创建项目时将行业关联 SOP 的方法论注入 7 张计划卡。
 */
export function extractSopMethodology(sop: SopDoc): MethodologyMap {
  const source = `依据 SOP：${sop.title}`;
  const lines = sop.content.split(/\r?\n/);
  const map: MethodologyMap = {};

  const headingRe = /^(#{1,6})\s+(\d+(?:\.\d+)*)\s+(.+?)\s*$/;
  const sectionRe = /阶段\s*([一二三四五六七八九十\d]+)/; // 含「阶段一」式
  const endsWithStage = /阶段\s*$/; // 含「…阶段」式（sop-med）

  interface StageHeading { lineIdx: number; stage: number }
  const headings: StageHeading[] = [];
  lines.forEach((raw, i) => {
    const line = raw.trim();
    const m = headingRe.exec(line);
    if (!m) return;
    const title = m[3];
    if (!/阶段/.test(title)) return;
    let stage = 0;
    const cn = sectionRe.exec(title);
    if (cn) {
      stage = parseStageNumeral(cn[1]);
    } else if (endsWithStage.test(title)) {
      stage = parseInt(m[2], 10) - 1; // sop-med：区段编号 2-8 → 阶段 1-7
    }
    if (stage >= 1 && stage <= 7) headings.push({ lineIdx: i, stage });
  });

  headings.forEach((h, idx) => {
    const start = h.lineIdx + 1;
    const end = idx + 1 < headings.length ? headings[idx + 1].lineIdx : lines.length;
    const body = lines.slice(start, end);
    const { notes, risks } = extractStageContent(body);
    // 即便某阶段无萃取要点，也写入来源标注，保证「notes 含依据 SOP」成立。
    map[h.stage] = {
      notes: notes.length ? [source, ...notes] : [source],
      risks,
    };
  });

  return map;
}

/** 融合 SOP 通用 + 行业包阶段增强 → 单阶段计划卡。可选注入行业关联 SOP 的方法论。 */
export function generatePlanCard(
  stageIdx: number,
  overview: ProjectOverview,
  pack: IndustryPack,
  currentStage: number,
  totalWeeks: number,
  methodology?: StageMethodology,
): PlanCard {
  const base = SOP_STAGES[stageIdx];
  const stage = base.stage;
  const enr = pack.stageEnrichments[stage] ?? {
    notes: [],
    aiEntryPoints: [],
    aiLimitations: [],
    risks: [],
    archHints: [],
    reportPoints: [],
    tasks: [],
  };

  const notes = dedupe([...base.notes, ...enr.notes, ...(methodology?.notes ?? [])]);
  const aiEntryPoints = dedupe([...base.aiEntryPoints, ...(enr.aiEntryPoints ?? [])]);
  const aiLimitations = dedupe([...base.aiLimitations, ...(enr.aiLimitations ?? [])]);
  const risks: RiskItem[] = dedupeRisks([...base.risks, ...(enr.risks ?? []), ...(methodology?.risks ?? [])]);
  const archHints = dedupe([...base.archHints, ...(enr.archHints ?? [])]);
  const reportPoints = dedupe([...base.reportPoints, ...(enr.reportPoints ?? [])]);

  const extraTasks: TaskItem[] = (enr.tasks ?? []).map((t, i) => ({
    id: `ex-${stage}-${i}`,
    text: t,
    done: false,
  }));
  const tasks: TaskItem[] = base.tasks
    .map((t, i) => ({ id: `t-${stage}-${i}`, text: t, done: false }))
    .concat(extraTasks);

  const inputs: IOItem[] = base.inputs.map((n, i) => ({
    id: `i-${stage}-${i}`,
    name: n,
    filled: false,
    templateId: templateIdForInput(stage, n),
  }));
  const outputs: IOItem[] = base.outputs.map((n, i) => ({
    id: `o-${stage}-${i}`,
    name: n,
    filled: false,
    templateId: templateIdForOutput(stage, n),
  }));

  const windows = computeTimeWindows(totalWeeks);
  const win = windows[stageIdx];
  const dateWin = computeDateWindow(stageIdx, overview.period);
  const remainingDays = dateWin.remainingDays;

  return {
    stage,
    name: base.name,
    goal: base.goal,
    timeWindow: {
      startWeek: win.startWeek,
      endWeek: win.endWeek,
      remainingDays,
      startDate: dateWin.startDate,
      endDate: dateWin.endDate,
    },
    tasks,
    notes,
    aiEntryPoints,
    aiLimitations,
    risks,
    archHints,
    reportPoints,
    inputs,
    outputs,
    keyPeople: base.keyRoles,
    audit: { severity: 'info', deviation: false, note: '暂无偏离' },
  };
}

/**
 * 生成全部 7 张计划卡。可选注入行业关联 SOP 的方法论（methodology 来自 extractSopMethodology）。
 */
export function generatePlan(
  input: NewProjectInput,
  pack: IndustryPack,
  currentStage = 1,
  methodology?: MethodologyMap,
): PlanCard[] {
  return SOP_STAGES.map((_, idx) =>
    generatePlanCard(idx, input.overview, pack, currentStage, input.totalWeeks, methodology?.[idx + 1]),
  );
}

// ---------------------------------------------------------------------------
// 项目对象构造
// ---------------------------------------------------------------------------

/**
 * 从行业包关联 SOP 同步萃取方法论（供 createProjectFromInput 注入计划卡）。
 * 因 Dexie / SQLite 的 getSop 为异步，而 createProjectFromInput 需同步返回，
 * 此处直接用内存种子 SOP（种子 SOP 必为 seed 来源，可同步获得正文）。
 * 自定义 SOP 在创建期不注入（详情页手动重新生成时可补全）。
 */
function resolveMethodologyFromPack(pack: IndustryPack): MethodologyMap | undefined {
  if (!pack.sopId) return undefined;
  const seed = buildSeedSops().find((s) => s.id === pack.sopId);
  if (!seed) return undefined;
  return extractSopMethodology(seed);
}

export function createProjectFromInput(input: NewProjectInput, methodology?: MethodologyMap): Project {
  const pack = getIndustryPack(input.industryId);
  const sensitive = input.sensitive || AUTO_SENSITIVE.includes(input.industryId);
  // [Bug A 修复] 未显式传入方法论时，自动从行业关联 SOP 萃取并随计划卡注入；
  // 显式传入（测试 / 复用）优先。使 extractSopMethodology 在工程链路中被实际调用。
  const finalMethodology = methodology ?? resolveMethodologyFromPack(pack);
  const stages = generatePlan(input, pack, 1, finalMethodology);
  const common: CommonContent = buildDefaultCommon(pack);
  const name = input.overview.client
    ? `${input.overview.client} · ${input.overview.transformGoals.slice(0, 12) || pack.name}`
    : `${pack.name}项目`;

  return {
    projectId: `proj-${input.industryId}-${Date.now().toString(36)}`,
    name,
    industryId: input.industryId,
    industryName: pack.name,
    aiMode: resolveAiMode(sensitive),
    status: 'in-progress',
    currentStage: 1,
    period: input.overview.period,
    sensitive,
    paused: false,
    deleted: false,
    createdAt: new Date().toISOString().slice(0, 10),
    client: input.overview.client,
    overview: input.overview,
    common,
    stages,
    requirementVersion: 'V1.0.0',
    // v1.2.0（隐藏需求②）：创建时快照行业关联配置，用于后续变更横幅比对。
    boundModelId: pack.modelId ?? null,
    boundSopId: pack.sopId ?? null,
    boundTemplateSetId: pack.templateSetId ?? null,
  };
}

/**
 * AI 增强版项目创建：在规则骨架基础上，调用行业关联大模型生成深度内容。
 * 若行业未配置模型或 AI 调用失败，自动降级为规则版 createProjectFromInput。
 */
export async function createProjectFromInputAiEnhanced(
  input: NewProjectInput,
  methodology?: MethodologyMap,
): Promise<Project> {
  console.log('[AI] createProjectFromInputAiEnhanced 开始', {
    industryId: input.industryId,
    client: input.overview.client,
    sensitive: input.sensitive,
  });
  const project = createProjectFromInput(input, methodology);
  const assoc = getAssoc(input.industryId);
  console.log('[AI] 行业关联配置', {
    industryId: input.industryId,
    sopId: assoc.sopId,
    modelId: assoc.modelId,
    templateSetId: assoc.templateSetId,
  });
  const sop = assoc.sopId ? await storage.getSop(assoc.sopId) : undefined;
  const templateSet = assoc.templateSetId ? await storage.getTemplateSet(assoc.templateSetId) : undefined;
  const templateNames = templateSet
    ? templateSet.templateIds
        .map((id) => TEMPLATES.find((t) => t.templateId === id)?.name)
        .filter(Boolean) as string[]
    : undefined;

  const ctx: AiPlanContext = {
    industryId: input.industryId,
    overview: input.overview,
    sensitive: project.sensitive,
    totalWeeks: input.totalWeeks,
    sop,
    templateNames,
  };

  const enrichment = await generateAiEnrichment(ctx);
  console.log('[AI] 是否获取到增强内容:', enrichment ? '是' : '否');
  if (enrichment) {
    project.stages = mergeAiEnrichmentIntoPlan(project.stages, enrichment);
    project.common = mergeAiEnrichmentIntoCommon(project.common, enrichment);
  } else {
    console.log('[AI] 增强内容获取失败，使用规则兜底 common');
    project.common = mergeAiEnrichmentIntoCommon(project.common, { stageEnhancements: {}, common: buildFallbackCommon(ctx) });
  }
  console.log('[AI] 合并后项目级通用内容', {
    aiEntryPoints: project.common.aiEntryPoints.length,
    riskPoints: project.common.riskPoints.length,
    industryPainPoints: project.common.industryPainPoints.length,
  });

  return project;
}

/** 预置 demo 项目：市医院 AI 智能问诊辅助（医疗·敏感·8周·120万）。 */
export function createDemoProject(): Project {
  const pack = getIndustryPack('medical');
  const overview: ProjectOverview = {
    client: '某市三甲医院',
    industryName: '医疗',
    period: { start: '2026-07-01', end: '2026-09-01' },
    budget: '120 万',
    cost: '80 万',
    customerNeeds: '在门诊部署 AI 问诊辅助，辅助分诊与病历初写，需对接 HIS。',
    customerPainPoints: '一线数据可得性差，耗时 X 小时/天；分诊排队久。',
    transformGoals: '分诊提速 30%，病历初写效率提升 50%，对接 HIS。',
    integrationSystems: 'HIS/EMR/PACS',
    customerTools: '',
    overview: '项目来源/背景/合作历史……',
  };
  const input: NewProjectInput = {
    industryId: 'medical',
    industryName: '医疗',
    sensitive: true,
    totalWeeks: computeWeeksFromPeriod(overview.period),
    overview,
  };
  const stages = generatePlan(input, pack, 3);
  stages.forEach((s) => {
    if (s.stage < 3) s.tasks.forEach((t) => (t.done = true));
    if (s.stage === 3) {
      if (s.tasks[0]) s.tasks[0].done = true;
      if (s.tasks[1]) s.tasks[1].done = true;
    }
  });
  const common = buildDefaultCommon(pack);
  return {
    projectId: 'proj-med-001',
    name: '市医院 AI 智能问诊辅助',
    industryId: 'medical',
    industryName: '医疗',
    aiMode: 'forced-local',
    status: 'in-progress',
    currentStage: 3,
    period: overview.period,
    sensitive: true,
    paused: false,
    deleted: false,
    createdAt: '2026-07-20',
    client: overview.client,
    overview,
    common,
    stages,
    requirementVersion: 'V1.0.0',
    // v1.2.0（坑 #8）：demo 项目补 bound*，使变更横幅有基准。
    boundModelId: 'aimodel-local-ollama',
    boundSopId: 'sop-main',
    boundTemplateSetId: 'tplset-common',
  };
}

// ---------------------------------------------------------------------------
// 阶段交付物文档生成（M2）
// ---------------------------------------------------------------------------

/**
 * 为项目生成阶段交付物文档（每个模板一份，共享模板仅一份实例）。
 * 异步调用 DocEngine（结构化直填 + AI 叙述段；AI 不可用则标红）。
 * @param templateIds 指定子集（如行业绑定模板集的 templateIds）；缺省遍历全部 17。
 */
export async function generateProjectDocs(
  project: Project,
  attachments: Attachment[] = [],
  templateIds?: string[],
): Promise<GeneratedDoc[]> {
  const pack = getIndustryPack(project.industryId);
  const ctx: FillContext = {
    projectId: project.projectId,
    overview: project.overview,
    common: project.common,
    pack,
    stage: 1,
    aiMode: project.aiMode,
    sensitive: project.sensitive,
    attachments,
    ragContext: attachments.map((a) => a.originalName).join('；'),
  };

  const targetTemplates = templateIds ? TEMPLATES.filter((t) => templateIds.includes(t.templateId)) : TEMPLATES;
  const docs: GeneratedDoc[] = [];
  const seen = new Set<string>();
  for (const tpl of targetTemplates) {
    if (seen.has(tpl.templateId)) continue;
    seen.add(tpl.templateId);
    ctx.stage = tpl.stages[0];
    const doc = await DocEngine.fillTemplate(tpl.fallbackIr, ctx);
    docs.push(doc);
  }
  return docs;
}

/**
 * 在某项目全部阶段的输入/输出项中，按 id 查找其名称（用于共享模板文档标题/锚定区分）。
 */
export function findIoNameById(project: Project, ioItemId: string): string | undefined {
  for (const s of project.stages) {
    const hit = s.inputs.find((o) => o.id === ioItemId) ?? s.outputs.find((o) => o.id === ioItemId);
    if (hit) return hit.name;
  }
  return undefined;
}

/**
 * 将文档 sections 裁剪为「文档信息头部 + 锚定节点及其祖先链」。
 * 用于共享模板（如 tpl-01）被多个 IO 项引用时定位到对应子章节，避免所有项都显示完整模板。
 * - 文档信息头部：约定为首个顶层节点（docx() 生成的「文档信息」）。
 * - 锚定节点及其祖先链：沿 root→anchor 的路径，仅保留路径上的子孙，剪掉无关兄弟。
 * 找不到 anchorId 时返回原样（降级），不崩溃。
 */
export function anchorSections(sections: SectionNode[], anchorId: string): SectionNode[] {
  // 1) 定位 anchor 节点，记录从顶层祖先到 anchor 的路径（DFS 先入栈 anchor，后入栈祖先）
  const path: SectionNode[] = [];
  const dfs = (nodes: SectionNode[]): boolean => {
    for (const n of nodes) {
      if (n.id === anchorId) {
        path.push(n);
        return true;
      }
      if (n.children && dfs(n.children)) {
        path.push(n);
        return true;
      }
    }
    return false;
  };
  if (!dfs(sections)) return sections; // 降级：保留完整模板

  const pathIds = new Set(path.map((n) => n.id));
  const header = sections[0]; // 文档信息头部（约定首个顶层节点）
  const anchorRoot = path[path.length - 1]; // 顶层祖先

  // 2) 重建锚定根子树，仅保留路径上的子孙
  const pruneToPath = (node: SectionNode): SectionNode => {
    if (!node.children || node.children.length === 0) return { ...node };
    return {
      ...node,
      children: node.children.filter((c) => pathIds.has(c.id)).map((c) => pruneToPath(c)),
    };
  };

  const rebuiltRoot = pruneToPath(anchorRoot);
  // 锚定根恰为文档信息头部时，仅保留重建后的根，避免重复
  if (header && header.id === rebuiltRoot.id) return [rebuiltRoot];
  return header ? [header, rebuiltRoot] : [rebuiltRoot];
}

/**
 * 单模板生成文档（从项目输出物列表点击「打开」时调用）。
 * 用该模板 fallbackIr + 当前项目上下文填充，返回可编辑的 GeneratedDoc。
 * docId 与 ProjectDetailPage 阶段交付物 Chips 一致（doc-<projectId>-<templateId>），
 * 已存在则直接复用。
 */
export async function buildStageDoc(
  project: Project,
  templateId: string,
  ioName?: string,
  ioItemId?: string,
  attachments: Attachment[] = [],
): Promise<GeneratedDoc> {
  const pack = getIndustryPack(project.industryId);
  const tpl = TEMPLATES.find((t) => t.templateId === templateId);
  if (!tpl) throw new Error(`未知模板：${templateId}`);
  // v1.1.0：优先用用户版 IR（userTemplates），否则回退内置 fallbackIr。
  const ir = await getEffectiveIr(templateId);
  const ctx: FillContext = {
    projectId: project.projectId,
    overview: project.overview,
    common: project.common,
    pack,
    stage: tpl.stages[0],
    aiMode: project.aiMode,
    sensitive: project.sensitive,
    attachments,
    ragContext: attachments.map((a) => a.originalName).join('；'),
  };
  const doc = await DocEngine.fillTemplate(ir, ctx);
  // 共享模板（如 tpl-01）被多个输入/输出项引用时，以 IO 项名称作为文档标题，
  // 避免所有项都显示「项目启动计划书」而难以区分。
  if (ioName) doc.templateName = ioName;
  // docId 与导航目标严格一致：带 ioItemId → 每个输入/输出项独立文档；
  // 不带（阶段交付物 Chips / 生成的全部模板）→ 每模板一份实例。
  doc.docId = makeDocId(project.projectId, templateId, ioItemId);

  // 共享模板定位到具体子章节（如 tpl-01 的「干系人清单」→ §3.5、「进场 Checklist」→ §3.6）。
  // 解析 anchorId：优先用传入 ioName，DocEditorPage 兜底路径无 ioName 时由 ioItemId 反查项目名称。
  const resolvedName = ioName || (ioItemId ? findIoNameById(project, ioItemId) : undefined);
  if (resolvedName) {
    const anchorId = anchorIdForName(resolvedName, templateId);
    if (anchorId) {
      doc.sections = anchorSections(doc.sections, anchorId);
    }
  }
  return doc;
}

/**
 * 构造文档 id。
 * - 带 ioItemId → doc-<projectId>-<templateId>-<ioItemId>，每个输入/输出项独立文档（避免共享模板互相覆盖）
 * - 不带 → doc-<projectId>-<templateId>，每模板一份实例（阶段交付物 Chips、generateProjectDocs）
 */
export function makeDocId(projectId: string, templateId: string, ioItemId?: string): string {
  return ioItemId ? `doc-${projectId}-${templateId}-${ioItemId}` : `doc-${projectId}-${templateId}`;
}

/**
 * 反解 docId → { projectId, templateId, ioItemId }。
 * 因 projectId 自身可能含连字符，采用路由中的 projectId 作为前缀锚定解析；
 * 无法识别时返回仅含 projectId 的对象（由调用方决定是否可自动初始化）。
 */
export function parseDocId(
  docId: string,
  fallbackProjectId: string,
): { projectId: string; templateId?: string; ioItemId?: string } {
  const prefix = `doc-${fallbackProjectId}-`;
  if (docId.startsWith(prefix)) {
    const rest = docId.slice(prefix.length);
    const m = /^tpl-(\d+)(?:-(.*))?$/.exec(rest);
    if (m) {
      return { projectId: fallbackProjectId, templateId: `tpl-${m[1]}`, ioItemId: m[2] ?? undefined };
    }
  }
  return { projectId: fallbackProjectId };
}

// ---------------------------------------------------------------------------
// 项目级派生指标（看板 / 风险灯 / 里程碑）
// ---------------------------------------------------------------------------

export type ProjectStatus = 'completed' | 'deviated' | 'in-progress' | 'paused';
export type RiskLightLevel = 'green' | 'yellow' | 'red';

export function projectStatus(p: Project): ProjectStatus {
  if (p.paused) return 'paused';
  if (p.stages.some((s) => s.audit.deviation)) return 'deviated';
  const total = p.stages.reduce((a, s) => a + s.tasks.length, 0);
  const done = p.stages.reduce((a, s) => a + s.tasks.filter((t) => t.done).length, 0);
  if (total > 0 && done === total) return 'completed';
  return 'in-progress';
}

export function overallRisk(p: Project): RiskLightLevel {
  let hasHigh = false;
  let hasMid = false;
  for (const s of p.stages) {
    for (const r of s.risks) {
      if (r.level === '高') hasHigh = true;
      else if (r.level === '中') hasMid = true;
    }
  }
  if (hasHigh) return 'red';
  if (hasMid) return 'yellow';
  return 'green';
}

export function milestonePercent(p: Project): number {
  const total = p.stages.reduce((a, s) => a + s.tasks.length, 0);
  const done = p.stages.reduce((a, s) => a + s.tasks.filter((t) => t.done).length, 0);
  return total === 0 ? 0 : Math.round((done / total) * 100);
}

export function deviationCount(p: Project): number {
  return p.stages.filter((s) => s.audit.deviation).length;
}

/** 单阶段审计结论（本地，无网络）。 */
export function computeStageAudit(stage: PlanCard): { severity: 'success' | 'warning' | 'info'; note: string } {
  const hasHigh = stage.risks.some((r) => r.level === '高');
  const allOutputs = stage.outputs.length > 0 && stage.outputs.every((o) => o.filled);
  if (allOutputs && !hasHigh) return { severity: 'success', note: '✅ 暂无偏离' };
  if (hasHigh) return { severity: 'warning', note: '⚠ 含高风险项，请落实缓解措施并留痕' };
  if (!allOutputs) return { severity: 'info', note: '📋 输出物待归档，归档后自动复核' };
  return { severity: 'info', note: '📋 待复核' };
}
