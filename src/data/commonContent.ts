// ============================================================================
// 项目级通用内容（反馈③：AI切入/风险点/行业痛点 改为项目级，被各阶段共享）
// 创建项目时从所选行业包预填，之后可在「项目级通用内容」中编辑。
// ============================================================================

import type { CommonContent, CommonItem, IndustryPack, StageEnrichment } from '../types';

let seq = 0;
function uid(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now().toString(36)}-${seq}`;
}

/** 跨阶段字符串字段合并（去重，按值）。 */
function mergeStageStrings(pack: IndustryPack, pick: (e: StageEnrichment) => string[] | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const stage of Object.values(pack.stageEnrichments)) {
    if (!stage) continue;
    for (const v of pick(stage) ?? []) {
      if (v && !seen.has(v)) {
        seen.add(v);
        out.push(v);
      }
    }
  }
  return out;
}

/** 从行业包派生项目级通用内容的默认种子。 */
export function buildDefaultCommon(pack: IndustryPack): CommonContent {
  const aiEntryPoints: CommonItem[] = pack.aiEntryPoints.map((a) => ({
    id: uid('ai'),
    title: a.title,
    stageHint: a.stageHint,
  }));

  const riskPoints: CommonItem[] = pack.risks.map((r) => ({
    id: uid('rk'),
    title: r.title,
    level: r.level,
    stageHint: r.stageHint,
  }));

  const industryPainPoints: CommonItem[] = pack.painPoints.map((p) => ({
    id: uid('pn'),
    title: p.title,
    quantified: p.quantified,
    stageHint: p.stageHint,
  }));

  // 4 个新增项目级字符串字段：合并全部 7 个阶段的增强内容并去重。
  const notes = mergeStageStrings(pack, (e) => e.notes);
  const aiLimitations = mergeStageStrings(pack, (e) => e.aiLimitations);
  const archHints = mergeStageStrings(pack, (e) => e.archHints);
  const reportPoints = mergeStageStrings(pack, (e) => e.reportPoints);

  return { aiEntryPoints, riskPoints, industryPainPoints, notes, aiLimitations, archHints, reportPoints };
}

/** 空通用内容（兜底）。 */
export function emptyCommon(): CommonContent {
  return {
    aiEntryPoints: [],
    riskPoints: [],
    industryPainPoints: [],
    notes: [],
    aiLimitations: [],
    archHints: [],
    reportPoints: [],
  };
}
