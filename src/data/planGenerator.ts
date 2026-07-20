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
} from '../types';
import { SOP_STAGES } from './sopStages';
import { getIndustryPack, AUTO_SENSITIVE } from './industryPacks';
import { buildDefaultCommon } from './commonContent';
import { TEMPLATES, templateIdForOutput, templateIdForInput, anchorIdForName } from './templates';
import { DocEngine, type FillContext } from '../services/doc/DocEngine';
import { getEffectiveIr } from '../services/template/templateResolver';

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

/** 融合 SOP 通用 + 行业包阶段增强 → 单阶段计划卡。 */
export function generatePlanCard(
  stageIdx: number,
  overview: ProjectOverview,
  pack: IndustryPack,
  currentStage: number,
  totalWeeks: number,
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

  const notes = dedupe([...base.notes, ...enr.notes]);
  const aiEntryPoints = dedupe([...base.aiEntryPoints, ...(enr.aiEntryPoints ?? [])]);
  const aiLimitations = dedupe([...base.aiLimitations, ...(enr.aiLimitations ?? [])]);
  const risks: RiskItem[] = dedupeRisks([...base.risks, ...(enr.risks ?? [])]);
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

/** 生成全部 7 张计划卡。 */
export function generatePlan(input: NewProjectInput, pack: IndustryPack, currentStage = 1): PlanCard[] {
  return SOP_STAGES.map((_, idx) =>
    generatePlanCard(idx, input.overview, pack, currentStage, input.totalWeeks),
  );
}

// ---------------------------------------------------------------------------
// 项目对象构造
// ---------------------------------------------------------------------------

export function createProjectFromInput(input: NewProjectInput): Project {
  const pack = getIndustryPack(input.industryId);
  const sensitive = input.sensitive || AUTO_SENSITIVE.includes(input.industryId);
  const stages = generatePlan(input, pack, 1);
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
  };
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
  };
}

// ---------------------------------------------------------------------------
// 阶段交付物文档生成（M2）
// ---------------------------------------------------------------------------

/**
 * 为项目生成全部阶段交付物文档（每个模板一份，共享模板仅一份实例）。
 * 异步调用 DocEngine（结构化直填 + AI 叙述段；AI 不可用则标红）。
 */
export async function generateProjectDocs(project: Project, attachments: Attachment[] = []): Promise<GeneratedDoc[]> {
  const pack = getIndustryPack(project.industryId);
  const ctx: FillContext = {
    projectId: project.projectId,
    overview: project.overview,
    common: project.common,
    pack,
    stage: 1,
    aiMode: project.aiMode,
    attachments,
    ragContext: attachments.map((a) => a.originalName).join('；'),
  };

  const docs: GeneratedDoc[] = [];
  const seen = new Set<string>();
  for (const tpl of TEMPLATES) {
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
