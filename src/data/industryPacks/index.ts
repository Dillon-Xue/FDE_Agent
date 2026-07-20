// ============================================================================
// 行业包聚合（13 深包，PRD §七 / architecture-v2 §2）
// 导出 getIndustryPack / listIndustryPacks / AUTO_SENSITIVE。
// 需求 7/8：支持自定义行业包（IndexedDB 持久化）与行业资料（二进制 ArrayBuffer）。
// 内置包与自定义包共存，运行时由内存缓存 + 存储层合并，UI 通过 useIndustryStore 触发刷新。
// ============================================================================

import type { IndustryId, IndustryPack, PackMaterial } from '../../types';
import { storage } from '../../services/storage';
import { MEDICAL } from './medical';
import { FINANCE } from './finance';
import { MANUFACTURING } from './manufacturing';
import { GOVERNMENT } from './government';
import { RETAIL } from './retail';
import { ENERGY } from './energy';
import { LOWALTITUDE } from './lowaltitude';
import { AEROSPACE } from './aerospace';
import { ENTERTAINMENT } from './entertainment';
import { INSURANCE } from './insurance';
import { ENERGYSTORAGE } from './energystorage';
import { CROSSBORDER } from './crossborder';
import { GENERAL } from './general';

export const INDUSTRY_PACKS: IndustryPack[] = [
  MEDICAL,
  FINANCE,
  MANUFACTURING,
  GOVERNMENT,
  RETAIL,
  ENERGY,
  LOWALTITUDE,
  AEROSPACE,
  ENTERTAINMENT,
  INSURANCE,
  ENERGYSTORAGE,
  CROSSBORDER,
  GENERAL,
];

/** 行业是否默认的敏感行业（PRD §十四 Q3：医疗 / 金融自动敏感，强制本地）。 */
export const AUTO_SENSITIVE: IndustryId[] = ['medical', 'finance'];

// ---------------------------------------------------------------------------
// 自定义行业包 + 资料：内存缓存（与 IndexedDB 同步）
// ---------------------------------------------------------------------------

/** 已加载的自定义行业包。 */
let CUSTOM_PACKS: IndustryPack[] = [];
/** 按行业 id 分组的资料（含内置包追加的资料）。 */
let MATERIALS: Record<string, PackMaterial[]> = {};

const BUILTIN_IDS = new Set(INDUSTRY_PACKS.map((p) => p.industryId));

function isBuiltin(id: IndustryId): boolean {
  return BUILTIN_IDS.has(id);
}

/** 从存储层加载自定义包与全部资料到内存缓存（应用启动时调用一次）。 */
export async function hydrateIndustryCache(): Promise<void> {
  CUSTOM_PACKS = await storage.listCustomPacks();
  const all = await loadAllMaterials();
  MATERIALS = regroupMaterials(all);
}

/** 全量读取资料并按行业分组（绕过按 id 过滤，避免多次 IO）。 */
async function loadAllMaterials(): Promise<PackMaterial[]> {
  // 复用存储层：对内置 13 包 + 自定义包逐一拉取并合并。
  const ids = [...INDUSTRY_PACKS.map((p) => p.industryId), ...CUSTOM_PACKS.map((p) => p.industryId)];
  const grouped = await Promise.all(ids.map((id) => storage.listPackMaterials(id)));
  return grouped.flat();
}

function regroupMaterials(list: PackMaterial[]): Record<string, PackMaterial[]> {
  const map: Record<string, PackMaterial[]> = {};
  for (const m of list) {
    (map[m.industryId] ??= []).push(m);
  }
  return map;
}

/** 仅加载资料（已在 hydrate 中调用，独立暴露便于按需刷新）。 */
export async function refreshMaterials(): Promise<void> {
  const all = await loadAllMaterials();
  MATERIALS = regroupMaterials(all);
}

// ---------------------------------------------------------------------------
// 查询
// ---------------------------------------------------------------------------

/** 合并资料后的行业包。 */
function withMaterials(pack: IndustryPack): IndustryPack {
  return { ...pack, materials: MATERIALS[pack.industryId] ?? [] };
}

export function getIndustryPack(id: IndustryId): IndustryPack {
  const builtin = INDUSTRY_PACKS.find((p) => p.industryId === id);
  if (builtin) return withMaterials(builtin);
  const custom = CUSTOM_PACKS.find((p) => p.industryId === id);
  if (custom) return withMaterials(custom);
  return withMaterials(GENERAL);
}

/** 列出全部行业包（内置在前，自定义在后），均已注入 materials。 */
export function listIndustryPacks(): IndustryPack[] {
  return [...INDUSTRY_PACKS, ...CUSTOM_PACKS].map(withMaterials);
}

/** 列出自定义行业包。 */
export function listCustomIndustryPacks(): IndustryPack[] {
  return CUSTOM_PACKS.map(withMaterials);
}

/** 获取某行业包的资料列表（同步读缓存）。 */
export function getPackMaterials(industryId: IndustryId): PackMaterial[] {
  return MATERIALS[industryId] ?? [];
}

/** 行业 id → 中文名（用于向导/筛选）。 */
export const INDUSTRY_LABELS: Record<IndustryId, string> = INDUSTRY_PACKS.reduce(
  (acc, p) => {
    acc[p.industryId] = p.name;
    return acc;
  },
  {} as Record<IndustryId, string>,
);

// ---------------------------------------------------------------------------
// 写入：创建自定义包 / 管理资料
// ---------------------------------------------------------------------------

function detectMaterialKind(name: string): PackMaterial['kind'] {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'docx':
    case 'doc':
      return 'docx';
    case 'xlsx':
    case 'xls':
      return 'xlsx';
    case 'pdf':
      return 'pdf';
    case 'pptx':
    case 'ppt':
      return 'pptx';
    case 'txt':
      return 'txt';
    case 'zip':
      return 'zip';
    default:
      return 'other';
  }
}

function genId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * 创建自定义行业包（状态 draft），并保存上传的资料（二进制 ArrayBuffer 落 IndexedDB）。
 * 自定义包与内置包共存，通过 custom: true 区分。
 */
export async function createCustomPack(
  name: string,
  id: string,
  description: string,
  files: File[],
): Promise<IndustryPack> {
  const pack: IndustryPack = {
    industryId: id,
    name,
    version: '1.0.0',
    depth: 'basic',
    custom: true,
    status: 'draft',
    description,
    knowledge: { notes: [], painPoints: [], difficulties: [], policies: [], processes: [], workHabits: [], unspokenRules: [] },
    stageEnrichments: {},
    complianceChecks: [],
    painPoints: [],
    risks: [],
    aiEntryPoints: [],
    materials: [],
  };
  await storage.saveCustomPack(pack);
  CUSTOM_PACKS = [...CUSTOM_PACKS, pack];

  if (files.length) {
    const saved = await addPackMaterials(id, files);
    pack.materials = saved;
  }
  return withMaterials(pack);
}

/** 向某行业包追加资料，返回新建的资料记录。 */
export async function addPackMaterials(industryId: IndustryId, files: File[]): Promise<PackMaterial[]> {
  const created: PackMaterial[] = [];
  for (const f of files) {
    const buf = await f.arrayBuffer();
    const m: PackMaterial = {
      id: genId('mat'),
      industryId,
      originalName: f.name,
      mime: f.type || 'application/octet-stream',
      kind: detectMaterialKind(f.name),
      size: f.size,
      data: buf,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    await storage.savePackMaterial(m);
    created.push(m);
  }
  await refreshMaterials();
  return created;
}

/** 更新资料描述/标签。 */
export async function updatePackMaterial(id: string, patch: Partial<Pick<PackMaterial, 'description' | 'tags'>>): Promise<void> {
  await storage.updatePackMaterial(id, patch);
  await refreshMaterials();
}

/** 删除资料。 */
export async function deletePackMaterial(id: string): Promise<void> {
  await storage.deletePackMaterial(id);
  await refreshMaterials();
}

// ---------------------------------------------------------------------------
// v1.1.0：行业包 ↔ SOP 关联（仅自定义行业包可写；内置 13 包只读，关联展示留 P2）
// ---------------------------------------------------------------------------

/** 取某行业包关联的 SOP id 列表（内置包返回空数组）。 */
export function getIndustrySopIds(industryId: IndustryId): string[] {
  const pack = getIndustryPack(industryId);
  return pack?.sopIds ?? [];
}

/**
 * 写入某行业包的 SOP 关联列表（双向关联的行业侧）。
 * 仅自定义包生效；内置 13 包只读，写入被忽略（关联展示留 P2）。
 */
export async function setIndustrySopIds(industryId: IndustryId, sopIds: string[]): Promise<void> {
  const builtin = INDUSTRY_PACKS.find((p) => p.industryId === industryId);
  if (builtin) return; // 内置包只读
  const pack = CUSTOM_PACKS.find((p) => p.industryId === industryId);
  if (!pack) return;
  const next: IndustryPack = { ...pack, sopIds: [...sopIds] };
  await storage.saveCustomPack(next);
  CUSTOM_PACKS = CUSTOM_PACKS.map((p) => (p.industryId === industryId ? next : p));
}
