// ============================================================================
// 行业关联服务（v1.2.0，模块 E）—— 行业关联的唯一读写入口
// 所有三外键的读（getAssoc）/ 写（setAssoc）只经本服务，UI 不直接改
// IndustryPack 三外键，也不直接改 SopDoc.industryIds / TemplateSet.industryIds /
// AiModel.industryIds（由本服务双写维护），避免双写不一致。
//
// 1:1:1 与「不关联」：
//   - 关联 = 设值；取消关联 = 置 null；二次关联 = 设新值（自动替换旧值）。
//   - 行业 → 目标实体 为 1:1（单数外键）；目标 → 行业 为 1:N（反向 industryIds）。
// ============================================================================

import type { IndustryId, IndustryAssocOverride, Project } from '../types';
import { storage } from '../services/storage';
import { getIndustryPack, listIndustryPacks, writeIndustryAssoc } from '../data/industryPacks';

/** 关联字段（与 IndustryAssocOverride 对应，便于反向派生与 diff）。 */
export type AssocField = 'model' | 'sop' | 'templateSet';

/** 行业关联快照（三外键，均可空）。 */
export interface IndustryAssoc {
  modelId?: string;
  sopId?: string;
  templateSetId?: string;
}

/**
 * 关联写补丁：每个字段可缺省（保持现状）、设值（关联）或置 null/undefined（取消关联）。
 * 用「键是否存在」区分「保持」与「取消」，故清除关联需显式传 `sopId: null`（或 undefined）。
 */
export interface AssocPatch {
  modelId?: string | null;
  sopId?: string | null;
  templateSetId?: string | null;
}

const ASSOC_KEYS: (keyof IndustryAssoc)[] = ['modelId', 'sopId', 'templateSetId'];

const FIELD_KEYS: Record<AssocField, keyof IndustryAssoc> = {
  model: 'modelId',
  sop: 'sopId',
  templateSet: 'templateSetId',
};

// ---------------------------------------------------------------------------
// 读取
// ---------------------------------------------------------------------------

/** 读取某行业当前关联（同步，来自内存缓存的合并 pack）。 */
export function getAssoc(industryId: IndustryId): IndustryAssoc {
  const pack = getIndustryPack(industryId);
  return { modelId: pack.modelId, sopId: pack.sopId, templateSetId: pack.templateSetId };
}

/** 反向派生：哪些行业关联了某 SOP。 */
export function getIndustriesBySop(sopId: string): IndustryId[] {
  return listIndustryPacks()
    .filter((p) => p.sopId === sopId)
    .map((p) => p.industryId);
}

/** 反向派生：哪些行业关联了某模板集。 */
export function getIndustriesByTemplateSet(templateSetId: string): IndustryId[] {
  return listIndustryPacks()
    .filter((p) => p.templateSetId === templateSetId)
    .map((p) => p.industryId);
}

/** 反向派生：哪些行业关联了某 AI 模型。 */
export function getIndustriesByModel(modelId: string): IndustryId[] {
  return listIndustryPacks()
    .filter((p) => p.modelId === modelId)
    .map((p) => p.industryId);
}

// ---------------------------------------------------------------------------
// 写入（单写者双写）
// ---------------------------------------------------------------------------

/**
 * 设置某行业的关联（单值覆盖，1:1:1 替换语义）。
 * - 字段缺省 → 保持现状；设值（string）→ 关联；置 null/undefined → 取消关联。
 * - 写行业三外键（内置包写 industry_overrides，自定义包写 customPacks）。
 * - 双写目标实体 industryIds（增/删反向关联，保证 SOP/模板集/模型 的 industryIds 与行业一致）。
 * @returns 写入后的完整关联。
 */
export async function setAssoc(industryId: IndustryId, patch: AssocPatch): Promise<IndustryAssoc> {
  const before = getAssoc(industryId);

  const next: IndustryAssoc = { ...before };
  for (const k of ASSOC_KEYS) {
    if (k in patch) {
      const v = (patch as Record<keyof IndustryAssoc, string | null | undefined>)[k];
      next[k] = v ?? undefined; // null / undefined → 取消关联
    }
  }
  await writeIndustryAssoc(industryId, next);
  await syncReverse(before, next, industryId);
  return next;
}

/** 取消某行业的全部关联（三外键置空）。 */
export async function clearAssoc(industryId: IndustryId): Promise<void> {
  await setAssoc(industryId, { modelId: null, sopId: null, templateSetId: null });
}

/**
 * 反向同步：根据前后关联差异，维护目标实体（SopDoc/TemplateSet/AiModel）的 industryIds。
 * 旧目标移除本行业；新目标加入本行业（1:1:1 → 目标侧 1:N）。
 */
async function syncReverse(before: IndustryAssoc, after: IndustryAssoc, industryId: IndustryId): Promise<void> {
  for (const field of Object.keys(FIELD_KEYS) as AssocField[]) {
    const key = FIELD_KEYS[field];
    const b = before[key] ?? undefined;
    const a = after[key] ?? undefined;
    if (b === a) continue;
    if (b) await removeIndustryFromTarget(field, b, industryId);
    if (a) await addIndustryToTarget(field, a, industryId);
  }
}

async function addIndustryToTarget(field: AssocField, targetId: string, industryId: IndustryId): Promise<void> {
  if (field === 'sop') {
    const sop = await storage.getSop(targetId);
    if (!sop || sop.industryIds.includes(industryId)) return;
    await storage.saveSop({ ...sop, industryIds: [...sop.industryIds, industryId] });
  } else if (field === 'templateSet') {
    const ts = await storage.getTemplateSet(targetId);
    if (!ts || ts.industryIds.includes(industryId)) return;
    await storage.saveTemplateSet({ ...ts, industryIds: [...ts.industryIds, industryId] });
  } else {
    const m = await storage.getAiModel(targetId);
    if (!m || (m.industryIds ?? []).includes(industryId)) return;
    await storage.saveAiModel({ ...m, industryIds: [...(m.industryIds ?? []), industryId] });
  }
}

async function removeIndustryFromTarget(field: AssocField, targetId: string, industryId: IndustryId): Promise<void> {
  if (field === 'sop') {
    const sop = await storage.getSop(targetId);
    if (!sop || !sop.industryIds.includes(industryId)) return;
    await storage.saveSop({ ...sop, industryIds: sop.industryIds.filter((x) => x !== industryId) });
  } else if (field === 'templateSet') {
    const ts = await storage.getTemplateSet(targetId);
    if (!ts || !ts.industryIds.includes(industryId)) return;
    await storage.saveTemplateSet({ ...ts, industryIds: ts.industryIds.filter((x) => x !== industryId) });
  } else {
    const m = await storage.getAiModel(targetId);
    if (!m || !(m.industryIds ?? []).includes(industryId)) return;
    await storage.saveAiModel({ ...m, industryIds: (m.industryIds ?? []).filter((x) => x !== industryId) });
  }
}

// ---------------------------------------------------------------------------
// 与项目快照比对（驱动重新生成横幅）
// ---------------------------------------------------------------------------

/** 关联差异（用于项目详情「重新生成」横幅）。 */
export interface AssocDiff {
  changed: boolean;
  fields: AssocField[];
}

/**
 * 比对项目创建时快照的 bound* 与当前行业配置，返回变更字段。
 * null 与 undefined 视为等价（均未关联）。
 */
export function diffWithBound(project: Project): AssocDiff {
  const current = getAssoc(project.industryId);
  const norm = (v: string | null | undefined): string | undefined => (v ?? undefined);
  const fields: AssocField[] = [];
  if (norm(project.boundModelId) !== norm(current.modelId)) fields.push('model');
  if (norm(project.boundSopId) !== norm(current.sopId)) fields.push('sop');
  if (norm(project.boundTemplateSetId) !== norm(current.templateSetId)) fields.push('templateSet');
  return { changed: fields.length > 0, fields };
}
