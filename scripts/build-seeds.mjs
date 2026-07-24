#!/usr/bin/env node
// ============================================================================
// build-seeds.mjs —— 根据用户本地文档生成内置行业包 / SOP / 行业关联种子
// 输入：
//   /mnt/d/A_Study/*知识库*.docx            -> 13 个行业包
//   /mnt/d/obsidian/Dillon/工作流程SOP/FDE工程师工作SOP.docx -> 1 条 SOP
// 输出：
//   src/data/industryPacks/*.ts (13)
//   src/data/industryPacks/index.ts
//   src/data/seedSop.ts
//   src/data/seedIndustryAssoc.ts
//   src/data/seedAiModel.ts (更新敏感行业关联)
// ============================================================================

import fs from 'fs';
import path from 'path';
import mammoth from 'mammoth';

const ROOT = '/mnt/d';
const KNOWLEDGE_DIR = `${ROOT}/A_Study`;
const SOP_FILE = `${ROOT}/obsidian/Dillon/工作流程SOP/FDE工程师工作SOP.docx`;
const OUT_DIR = process.argv[2] || './src/data';

const INDUSTRY_ID_MAP = {
  '具身智能': 'embodied-intelligence',
  '跨境电商': 'crossborder-ecommerce',
  '文娱': 'entertainment',
  '储能': 'energystorage',
  '低空经济': 'lowaltitude',
  '航空航天': 'aerospace',
  '保险': 'insurance',
  '零售': 'retail',
  '能源': 'energy',
  '传统制造': 'manufacturing',
  '政务': 'government',
  '金融': 'finance',
  '医疗': 'medical',
};

function escapeTemplateString(str) {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$/g, '\\$');
}

function toCodeName(name) {
  return name.toUpperCase().replace(/-/g, '_');
}

function chunkNotes(text, maxLen = 800) {
  const lines = text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const notes = [];
  let cur = '';
  for (const line of lines) {
    if ((cur + '\n' + line).length > maxLen && cur.length > 0) {
      notes.push(cur.trim());
      cur = line;
    } else {
      cur = cur ? cur + '\n' + line : line;
    }
  }
  if (cur.trim()) notes.push(cur.trim());
  return notes.slice(0, 60); // 控制数量
}

function renderStringArray(arr) {
  if (arr.length === 0) return '[]';
  return `[\n${arr.map((s) => `    \`${escapeTemplateString(s)}\`,`).join('\n')}\n  ]`;
}

async function extractText(file) {
  const buf = fs.readFileSync(file);
  const { value } = await mammoth.extractRawText({ buffer: buf });
  return value;
}

async function extractMarkdown(file) {
  const buf = fs.readFileSync(file);
  const { value } = await mammoth.convertToMarkdown({ buffer: buf });
  return value;
}

function parseIndustryName(filename) {
  const base = path.basename(filename);
  const m = base.match(/^(.+?)行业知识库/);
  return m ? m[1] : base.replace(/\.docx$/i, '');
}

async function buildIndustryPacks() {
  const files = fs
    .readdirSync(KNOWLEDGE_DIR)
    .filter((f) => /知识库.*\.docx$/i.test(f))
    .map((f) => path.join(KNOWLEDGE_DIR, f))
    .sort();

  console.log(`发现 ${files.length} 个行业知识库文档`);

  const packs = [];
  const packDir = path.join(OUT_DIR, 'industryPacks');
  fs.mkdirSync(packDir, { recursive: true });

  // 清空旧行业包 ts（保留 index.ts 由后续生成）
  for (const f of fs.readdirSync(packDir)) {
    if (f !== 'index.ts' && f.endsWith('.ts')) {
      fs.unlinkSync(path.join(packDir, f));
    }
  }

  for (const file of files) {
    const cnName = parseIndustryName(file);
    const industryId = INDUSTRY_ID_MAP[cnName];
    if (!industryId) {
      console.warn(`未映射行业名：${cnName}，跳过`);
      continue;
    }
    const text = await extractText(file);
    const notes = chunkNotes(text);
    const codeName = toCodeName(industryId);
    const safeNotes = renderStringArray(notes);

    const ts = `// ============================================================================
// ${cnName}行业包（由 build-seeds.mjs 从用户本地知识库生成）
// 源文件：${path.basename(file)}
// ============================================================================

import type { IndustryPack } from '../../types';

export const ${codeName}: IndustryPack = {
  industryId: '${industryId}',
  name: '${cnName}',
  version: '2.0.0',
  depth: 'deep',
  knowledge: {
    notes: ${safeNotes},
    painPoints: [],
    difficulties: [],
    policies: [],
    processes: [],
    workHabits: [],
    unspokenRules: [],
  },
  stageEnrichments: {},
  complianceChecks: [],
  painPoints: [],
  risks: [],
  aiEntryPoints: [],
};
`;
    fs.writeFileSync(path.join(packDir, `${industryId}.ts`), ts, 'utf-8');
    packs.push({ industryId, cnName, codeName, file: `${industryId}.ts` });
  }

  // 生成 index.ts
  const imports = packs
    .map((p) => `import { ${p.codeName} } from './${p.industryId}';`)
    .join('\n');
  const exportsArr = packs.map((p) => `  ${p.codeName},`).join('\n');

  const indexTs = `// ============================================================================
// 行业包聚合（v2.0.0，由 build-seeds.mjs 从用户本地知识库生成）
// 导出 getIndustryPack / listIndustryPacks / AUTO_SENSITIVE。
// ============================================================================

import type { IndustryId, IndustryPack, PackMaterial, IndustryAssocOverride } from '../../types';
import { storage } from '../../services/storage';
${imports}

export const INDUSTRY_PACKS: IndustryPack[] = [
${exportsArr}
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
  return \`\${prefix}-\${Date.now().toString(36)}-\${Math.random().toString(36).slice(2, 8)}\`;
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
`;
  fs.writeFileSync(path.join(packDir, 'index.ts'), indexTs, 'utf-8');
  return packs;
}

async function buildSopSeed() {
  console.log('生成 SOP 种子...');
  const md = await extractMarkdown(SOP_FILE);
  const safeMd = escapeTemplateString(md);
  const ts = `// ============================================================================
// SOP 种子数据（v2.0.0，由 build-seeds.mjs 从用户本地文档生成）
// 源文件：FDE工程师工作SOP.docx
// 该 SOP 关联全部 13 个内置行业。
// ============================================================================

import type { SopDoc } from '../types/sop';

function nowIso(): string {
  return new Date().toISOString();
}

const SOP_CONTENT = \`${safeMd}\`;

export function buildSeedSops(): SopDoc[] {
  const now = nowIso();
  return [
    {
      id: 'sop-main',
      title: 'FDE工程师工作SOP',
      content: SOP_CONTENT,
      summary: '面向全部行业的 FDE 交付通用工作 SOP，覆盖项目全生命周期与产出物规范。',
      tags: ['seed', 'SOP', '全流程'],
      status: 'published',
      favorite: false,
      industryIds: [
        'embodied-intelligence',
        'crossborder-ecommerce',
        'entertainment',
        'energystorage',
        'lowaltitude',
        'aerospace',
        'insurance',
        'retail',
        'energy',
        'manufacturing',
        'government',
        'finance',
        'medical',
      ],
      source: 'seed',
      version: 1,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
`;
  fs.writeFileSync(path.join(OUT_DIR, 'seedSop.ts'), ts, 'utf-8');
}

function buildIndustryAssocSeed() {
  console.log('生成行业关联种子...');
  const ids = Object.values(INDUSTRY_ID_MAP);
  const entries = ids
    .map((id) => {
      const override = id === 'medical'
        ? `{ modelId: 'aimodel-local-ollama', sopId: 'sop-main', templateSetId: 'tplset-med' }`
        : id === 'finance'
        ? `{ modelId: 'aimodel-local-ollama', sopId: 'sop-main' }`
        : `{ sopId: 'sop-main' }`;
      return `    {\n      industryId: '${id}',\n      override: ${override},\n    },`;
    })
    .join('\n');

  const ts = `// ============================================================================
// 行业关联种子数据（v2.0.0，由 build-seeds.mjs 生成）
// 全部 13 个内置行业关联同一 SOP（sop-main）；
// medical 额外关联医疗模板集（tplset-med）；
// finance / medical 默认使用本地模型。
// ============================================================================

import type { IndustryId, IndustryAssocOverride } from '../types';

export interface SeedIndustryAssoc {
  industryId: IndustryId;
  override: IndustryAssocOverride;
}

export function buildSeedIndustryAssocs(): SeedIndustryAssoc[] {
  return [
${entries}
  ];
}
`;
  fs.writeFileSync(path.join(OUT_DIR, 'seedIndustryAssoc.ts'), ts, 'utf-8');
}

function buildAiModelSeed() {
  console.log('更新 AI 模型种子...');
  const ts = `// ============================================================================
// AI 模型种子数据（v2.0.0，由 build-seeds.mjs 生成）
// ============================================================================

import type { AiModel } from '../types';

export function buildSeedAiModels(): AiModel[] {
  return [
    {
      id: 'aimodel-local-ollama',
      name: '本地 Ollama（默认）',
      type: 'local',
      baseUrl: 'http://localhost:11434',
      modelName: 'qwen2.5:14b',
      apiKey: '',
      note: '本地推理，敏感数据不出域；默认用于医疗 / 金融行业。',
      industryIds: ['medical', 'finance'],
    },
    {
      id: 'aimodel-cloud-qwen',
      name: '通义千问（云端）',
      type: 'cloud',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      modelName: 'qwen-max',
      apiKey: '',
      note: '云端大模型，适合非敏感场景；性能强、无需本地算力。',
      industryIds: [],
    },
  ];
}
`;
  fs.writeFileSync(path.join(OUT_DIR, 'seedAiModel.ts'), ts, 'utf-8');
}

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const packs = await buildIndustryPacks();
  await buildSopSeed();
  buildIndustryAssocSeed();
  buildAiModelSeed();
  console.log(`\n完成。生成 ${packs.length} 个行业包：${packs.map((p) => p.cnName).join('、')}`);
})();
