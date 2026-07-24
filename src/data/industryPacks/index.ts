// ============================================================================
// 行业包聚合（v2.0.0，由 build-seeds.mjs 从用户本地知识库生成）
// 导出 getIndustryPack / listIndustryPacks / AUTO_SENSITIVE。
// ============================================================================

import type { IndustryId, IndustryPack, PackMaterial, IndustryAssocOverride } from '../../types';
import { storage } from '../../services/storage';
import { MANUFACTURING } from './manufacturing';
import { LOWALTITUDE } from './lowaltitude';
import { INSURANCE } from './insurance';
import { ENERGYSTORAGE } from './energystorage';
import { EMBODIED_INTELLIGENCE } from './embodied-intelligence';
import { MEDICAL } from './medical';
import { GOVERNMENT } from './government';
import { ENTERTAINMENT } from './entertainment';
import { ENERGY } from './energy';
import { AEROSPACE } from './aerospace';
import { CROSSBORDER_ECOMMERCE } from './crossborder-ecommerce';
import { FINANCE } from './finance';
import { RETAIL } from './retail';

export const INDUSTRY_PACKS: IndustryPack[] = [
  MANUFACTURING,
  LOWALTITUDE,
  INSURANCE,
  ENERGYSTORAGE,
  EMBODIED_INTELLIGENCE,
  MEDICAL,
  GOVERNMENT,
  ENTERTAINMENT,
  ENERGY,
  AEROSPACE,
  CROSSBORDER_ECOMMERCE,
  FINANCE,
  RETAIL,
];

/** 行业是否默认的敏感行业（医疗 / 金融强制本地模型）。 */
export const AUTO_SENSITIVE: IndustryId[] = ['medical', 'finance'];

// ---------------------------------------------------------------------------
// 自定义行业包 + 资料：内存缓存（与 IndexedDB 同步）
// ---------------------------------------------------------------------------

let CUSTOM_PACKS: IndustryPack[] = [];
let MATERIALS: Record<string, PackMaterial[]> = {};
let OVERRIDES: Record<IndustryId, IndustryAssocOverride> = {};

const BUILTIN_IDS = new Set(INDUSTRY_PACKS.map((p) => p.industryId));

function isBuiltin(id: IndustryId): boolean {
  return BUILTIN_IDS.has(id);
}

export async function hydrateIndustryCache(): Promise<void> {
  CUSTOM_PACKS = await storage.listCustomPacks();
  OVERRIDES = await storage.listIndustryOverrides();
  const all = await loadAllMaterials();
  MATERIALS = regroupMaterials(all);
}

async function loadAllMaterials(): Promise<PackMaterial[]> {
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

export async function refreshMaterials(): Promise<void> {
  const all = await loadAllMaterials();
  MATERIALS = regroupMaterials(all);
}

function withMaterials(pack: IndustryPack): IndustryPack {
  return { ...pack, materials: MATERIALS[pack.industryId] ?? [] };
}

export function getIndustryPack(id: IndustryId): IndustryPack {
  const builtin = INDUSTRY_PACKS.find((p) => p.industryId === id);
  if (builtin) {
    const o = OVERRIDES[id];
    return withMaterials(o ? { ...builtin, ...o } : builtin);
  }
  const custom = CUSTOM_PACKS.find((p) => p.industryId === id);
  if (custom) return withMaterials(custom);
  return withMaterials(INDUSTRY_PACKS[0]);
}

export function listIndustryPacks(): IndustryPack[] {
  return [...INDUSTRY_PACKS, ...CUSTOM_PACKS].map((p) => {
    const o = OVERRIDES[p.industryId];
    return withMaterials(o ? { ...p, ...o } : p);
  });
}

export function listCustomIndustryPacks(): IndustryPack[] {
  return CUSTOM_PACKS.map(withMaterials);
}

export async function deleteCustomPack(industryId: IndustryId): Promise<void> {
  await storage.deleteCustomPack(industryId);
  CUSTOM_PACKS = CUSTOM_PACKS.filter((p) => p.industryId !== industryId);
  delete MATERIALS[industryId];
  delete OVERRIDES[industryId];
}

export function getPackMaterials(industryId: IndustryId): PackMaterial[] {
  return MATERIALS[industryId] ?? [];
}

export function getIndustrySopIds(industryId: IndustryId): string[] {
  const pack = getIndustryPack(industryId);
  return pack?.sopId ? [pack.sopId] : [];
}

export async function writeIndustryAssoc(industryId: IndustryId, assoc: IndustryAssocOverride): Promise<void> {
  const builtin = INDUSTRY_PACKS.find((p) => p.industryId === industryId);
  if (builtin) {
    const next: IndustryAssocOverride = { ...(OVERRIDES[industryId] ?? {}), ...assoc };
    OVERRIDES[industryId] = next;
    await storage.saveIndustryOverride(industryId, next);
    return;
  }
  const idx = CUSTOM_PACKS.findIndex((p) => p.industryId === industryId);
  if (idx < 0) return;
  const next: IndustryPack = { ...CUSTOM_PACKS[idx], ...assoc };
  await storage.saveCustomPack(next);
  CUSTOM_PACKS = CUSTOM_PACKS.map((p, i) => (i === idx ? next : p));
}

export async function updatePackMaterial(id: string, patch: Partial<Pick<PackMaterial, 'description' | 'tags'>>): Promise<void> {
  await storage.updatePackMaterial(id, patch);
  await refreshMaterials();
}

export async function deletePackMaterial(id: string): Promise<void> {
  await storage.deletePackMaterial(id);
  await refreshMaterials();
}

export const INDUSTRY_LABELS: Record<IndustryId, string> = INDUSTRY_PACKS.reduce(
  (acc, p) => {
    acc[p.industryId] = p.name;
    return acc;
  },
  {} as Record<IndustryId, string>,
);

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

export async function addPackMaterials(industryId: IndustryId, files: File[]): Promise<PackMaterial[]> {
  const created: PackMaterial[] = [];
  for (const file of files) {
    const data = await file.arrayBuffer();
    const material: PackMaterial = {
      id: genId('mat'),
      industryId,
      originalName: file.name,
      mime: file.type || 'application/octet-stream',
      kind: detectMaterialKind(file.name),
      size: data.byteLength,
      data,
      createdAt: new Date().toISOString(),
    };
    await storage.savePackMaterial(material);
    created.push(material);
  }
  if (!MATERIALS[industryId]) MATERIALS[industryId] = [];
  MATERIALS[industryId].push(...created);
  return created;
}
