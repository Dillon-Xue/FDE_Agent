// ============================================================================
// projectRegenService —— 项目重新生成（v1.2.0，模块 E 隐藏需求②）
// 重新生成 = 先归档（保存当前文档为版本快照）→ 重新生成计划与文档
// → 按 docId 合并（保留用户已填字段，不覆盖）→ 更新 bound* 为当前行业关联。
// 单写者：仅本服务写「重新生成」，避免与计划卡编辑双写冲突。
// ============================================================================

import type { ArchivedDoc, GeneratedDoc, Project, RequirementVersion } from '../types';
import type { SectionNode } from '../types/template';
import { computeCompletion } from '../types/template';
import { storage } from './storage';
import { createProjectFromInputAiEnhanced, generateProjectDocs, type NewProjectInput } from '../data/planGenerator';
import { getIndustryPack } from '../data/industryPacks';
import { getAssoc } from './industryAssocService';
import { toArchivedDoc } from './export/Exporter';

/** 解析版本号 'V1.0.0' → [1,0,0]。 */
function parseVersion(v: string): [number, number, number] {
  const m = /^V?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  if (!m) return [1, 0, 0];
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** 递增补丁号：'V1.0.0' → 'V1.0.1'。 */
function bumpVersion(v: string): string {
  const [maj, min, pat] = parseVersion(v);
  return `V${maj}.${min}.${pat + 1}`;
}

/** 由周期推算周数。 */
function computeWeeks(period: { start: string; end: string }): number {
  if (!period.start || !period.end) return 8;
  const a = new Date(period.start).getTime();
  const b = new Date(period.end).getTime();
  if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return 8;
  return Math.max(1, Math.round((b - a) / (7 * 86400000)));
}

/**
 * 合并两棵章节树：以 generated 为骨架，逐节点优先采用 archived 中「用户已填」的内容，
 * 未填（红字）则回退 generated（保持重新生成带来的模板/上下文更新）。
 * 不覆盖用户已填字段，实现「可续填、可重生成、不丢数据」。
 */
function mergeNodes(gen: SectionNode[], arc: SectionNode[]): SectionNode[] {
  const arcById = new Map(arc.map((n) => [n.id, n]));
  return gen.map((g) => {
    const a = arcById.get(g.id);
    if (!a) return g; // 新节点（模板新增）：用重新生成的结果
    if (g.type === 'table') {
      const arcFilled = a.rows?.some((row) => row.some((c) => c.filled)) ?? false;
      return arcFilled ? a : g;
    }
    if (g.type === 'heading') {
      return { ...g, children: g.children ? mergeNodes(g.children, a.children ?? []) : g.children };
    }
    // paragraph / placeholder：用户已填则保留，否则用重新生成值
    return a.filled && a.value ? a : g;
  });
}

/** 单文档合并（按 docId 匹配），并重算完成度。 */
function mergeDoc(generated: GeneratedDoc, archived?: ArchivedDoc): GeneratedDoc {
  if (!archived) return generated;
  const sections = mergeNodes(generated.sections, archived.sections);
  const { completion, redFieldCount } = computeCompletion(sections);
  return { ...generated, sections, completion, redFieldCount };
}

/** 重新生成结果。 */
export interface RegenResult {
  project: Project;
  docs: GeneratedDoc[];
}

/**
 * 重新生成项目（归档 → 重生成 → 合并 → 更新 bound*）。
 * @param project 当前项目（含创建时快照的 bound* 与最新 stages/overview）。
 * @returns 重新生成并合并后的项目与文档（已落库）。
 */
export async function regenerateProject(project: Project): Promise<RegenResult> {
  // ① 归档：保存当前全部文档为版本快照（docsSnapshot 含 sections/completion/redFieldCount）。
  const currentDocs = await storage.listDocs(project.projectId);
  const docsSnapshot: ArchivedDoc[] = currentDocs.map(toArchivedDoc);
  const archivedByDocId = new Map(currentDocs.map((d) => [d.docId, toArchivedDoc(d)]));

  const version: RequirementVersion = {
    projectId: project.projectId,
    version: bumpVersion(project.requirementVersion),
    createdAt: new Date().toISOString(),
    snapshot: {
      overview: JSON.parse(JSON.stringify(project.overview)) as Project['overview'],
      common: JSON.parse(JSON.stringify(project.common)) as Project['common'],
    },
    linkedDocs: currentDocs.map((d) => d.docId),
    docsSnapshot,
    changeNote: '重新生成前自动归档',
  };
  await storage.saveVersion(version);

  // ② 重新生成计划 + 文档（保留当前阶段进度）。
  const pack = getIndustryPack(project.industryId);
  const input: NewProjectInput = {
    industryId: project.industryId,
    industryName: pack.name,
    sensitive: project.sensitive,
    totalWeeks: computeWeeks(project.period),
    overview: project.overview,
  };
  const aiProject = await createProjectFromInputAiEnhanced(input);
  // 保留当前阶段进度：将已生成项目的阶段任务完成状态迁移到新计划
  const stageDoneMap = new Map(project.stages.map((s) => [s.stage, s.tasks.filter((t) => t.done).map((t) => t.text)]));
  const stages = aiProject.stages.map((s) => {
    const doneTexts = stageDoneMap.get(s.stage) ?? [];
    return { ...s, tasks: s.tasks.map((t) => ({ ...t, done: doneTexts.includes(t.text) })) };
  });
  const regenProject: Project = {
    ...project,
    stages,
    common: aiProject.common,
    currentStage: project.currentStage,
    requirementVersion: version.version,
  };
  const generated = await generateProjectDocs(regenProject, []);

  // ③ 按 docId 合并：保留用户已填字段，不覆盖。
  const merged = generated.map((g) => mergeDoc(g, archivedByDocId.get(g.docId)));

  // ④ 更新 bound* 为「当前」行业关联（变更横幅的基准刷新）。
  const assoc = getAssoc(project.industryId);
  const finalProject: Project = {
    ...regenProject,
    boundModelId: assoc.modelId ?? null,
    boundSopId: assoc.sopId ?? null,
    boundTemplateSetId: assoc.templateSetId ?? null,
  };

  // ⑤ 落库：先写文档（合并后），再写项目（bound* 已更新）。
  for (const d of merged) await storage.saveDoc(d);
  await storage.saveProject(finalProject);

  return { project: finalProject, docs: merged };
}
