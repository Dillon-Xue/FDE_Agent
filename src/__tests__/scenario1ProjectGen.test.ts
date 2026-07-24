// ============================================================================
// 场景1 / 场景2 集成测试（v2.0.0，模块 A + E）
// 场景1：创建医疗行业项目 → 按关联配置生成
//   ③ 项目 bound* 应快照 aimodel-local-ollama / sop-main / tplset-common
//   ① 7 阶段计划卡应注入 sop-main 方法论（notes 含「依据 SOP：<标题>」来源标注）
//   ② 生成文档应取自 tplset-common 的 17 个 templateIds（13 行业共用同一套）
// 场景2（服务层）：行业关联反向派生过滤
//   getIndustriesByTemplateSet('tplset-common') 返回全部 13 个行业
//   getIndustriesByModel('aimodel-local-ollama') 返回 medical + finance
//   getIndustriesBySop('sop-main') 返回全部 13 个行业
// 行业关联覆盖采用与生产一致的「种子 override」路径写入（ensureSeedIndustryAssoc →
// storage.saveIndustryOverride → hydrateIndustryCache 合并），不经由 setAssoc，以忠实复现
// 创建项目快照的真实数据流。
// ============================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { AiModel, TemplateSet, SopDoc, IndustryPack, Project } from '../types';
import {
  createProjectFromInput,
  generateProjectDocs,
  extractSopMethodology,
  type NewProjectInput,
} from '../data/planGenerator';
import { getIndustriesBySop, getIndustriesByTemplateSet, getIndustriesByModel, setAssoc } from '../services/industryAssocService';
import { hydrateIndustryCache } from '../data/industryPacks';
import { buildSeedSops } from '../data/seedSop';
import { buildSeedTemplateSets } from '../data/seedTemplateSet';
import { buildSeedAiModels } from '../data/seedAiModel';
import { buildSeedIndustryAssocs } from '../data/seedIndustryAssoc';

// ---- DocEngine mock（确定性、离线）----
vi.mock('../services/doc/DocEngine', () => ({
  DocEngine: {
    fillTemplate: vi.fn(async (ir: { templateId: string; title: string; format: string }, ctx: { projectId: string; stage: number }) => ({
      docId: `doc-${ctx.projectId}-${ir.templateId}`,
      projectId: ctx.projectId,
      stage: ctx.stage,
      templateId: ir.templateId,
      templateName: ir.title,
      format: ir.format,
      version: 'V1.0.0',
      sections: [],
      fieldMap: {},
      completion: 1,
      redFieldCount: 0,
    })),
  },
}));

// ---- storage mock（内存版，模拟 IndexedDB 语义）----
const { mockStorage, resetStorage } = vi.hoisted(() => {
  const clone = <T>(v: T): T => (v === undefined ? (undefined as unknown as T) : (structuredClone(v) as T));
  const sopDocs = new Map<string, SopDoc>();
  const templateSets = new Map<string, TemplateSet>();
  const aiModels = new Map<string, AiModel>();
  const customPacks = new Map<string, IndustryPack>();
  const overrides = new Map<string, unknown>();

  const storage = {
    getSop: vi.fn(async (id: string) => clone(sopDocs.get(id))),
    saveSop: vi.fn(async (s: SopDoc) => { sopDocs.set(s.id, clone(s) as SopDoc); }),
    listSops: vi.fn(async () => [...sopDocs.values()].map((v) => clone(v) as SopDoc)),
    getTemplateSet: vi.fn(async (id: string) => clone(templateSets.get(id))),
    saveTemplateSet: vi.fn(async (t: TemplateSet) => { templateSets.set(t.id, clone(t) as TemplateSet); }),
    listTemplateSets: vi.fn(async () => [...templateSets.values()].map((v) => clone(v) as TemplateSet)),
    getAiModel: vi.fn(async (id: string) => clone(aiModels.get(id))),
    saveAiModel: vi.fn(async (m: AiModel) => { aiModels.set(m.id, clone(m) as AiModel); }),
    listAiModels: vi.fn(async () => [...aiModels.values()].map((v) => clone(v) as AiModel)),
    saveCustomPack: vi.fn(async (p: IndustryPack) => { customPacks.set(p.industryId, clone(p) as IndustryPack); }),
    listCustomPacks: vi.fn(async () => [...customPacks.values()].map((v) => clone(v) as IndustryPack)),
    saveIndustryOverride: vi.fn(async (id: string, o: unknown) => { overrides.set(id, clone(o)); }),
    listIndustryOverrides: vi.fn(async () => { const out: Record<string, unknown> = {}; for (const [k, v] of overrides) out[k] = clone(v); return out; }),
    ensureSeedSop: vi.fn(async () => {}),
    ensureSeedTemplateSet: vi.fn(async () => {}),
    ensureSeedAiModel: vi.fn(async () => {}),
    ensureSeedIndustryAssoc: vi.fn(async () => {}),
    saveSopLink: vi.fn(),
    deleteSopLink: vi.fn(),
    listSopLinks: vi.fn(async () => []),
    saveSopCategory: vi.fn(),
    listSopCategories: vi.fn(async () => []),
    listPackMaterials: vi.fn(async () => []),
    savePackMaterial: vi.fn(),
  };

  const resetStorage = () => { sopDocs.clear(); templateSets.clear(); aiModels.clear(); customPacks.clear(); overrides.clear(); };
  return { mockStorage: storage, resetStorage };
});

vi.mock('../services/storage', () => ({ storage: mockStorage }));

beforeEach(async () => {
  resetStorage();
  // 模拟应用启动：种子 SOP / 模板集 / AI 模型 已落库
  for (const s of buildSeedSops()) await mockStorage.saveSop(s);
  for (const t of buildSeedTemplateSets()) await mockStorage.saveTemplateSet(t);
  for (const m of buildSeedAiModels()) await mockStorage.saveAiModel(m);
  // 模拟种子行业关联（与生产一致：ensureSeedIndustryAssoc 写 override，而非 setAssoc）
  for (const assoc of buildSeedIndustryAssocs()) {
    await mockStorage.saveIndustryOverride(assoc.industryId, assoc.override);
  }
  await hydrateIndustryCache();
});

const SOP_MAIN_TITLE = 'FDE工程师工作SOP';

function makeInput(): NewProjectInput {
  return {
    industryId: 'medical',
    industryName: '医疗',
    sensitive: true,
    totalWeeks: 8,
    overview: {
      client: '某市三甲医院',
      industryName: '医疗',
      period: { start: '2026-07-01', end: '2026-09-01' },
      budget: '120 万',
      cost: '80 万',
      customerNeeds: '在门诊部署 AI 问诊辅助',
      customerPainPoints: '分诊排队久',
      transformGoals: '分诊提速 30%',
      integrationSystems: 'HIS/EMR/PACS',
      customerTools: '',
      overview: '项目背景',
    } as NewProjectInput['overview'],
  };
}

describe('场景1 ③：创建医疗项目时 bound* 快照关联配置', () => {
  it('boundModelId/boundSopId/boundTemplateSetId 分别快照 aimodel-local-ollama / sop-main / tplset-common', () => {
    const project = createProjectFromInput(makeInput());
    expect(project.boundModelId).toBe('aimodel-local-ollama');
    expect(project.boundSopId).toBe('sop-main');
    expect(project.boundTemplateSetId).toBe('tplset-common');
  });
});

describe('场景1 ①：创建医疗项目时 7 阶段计划卡注入 sop-main 方法论', () => {
  it('extractSopMethodology 能从 sop-main 整篇内容萃取各阶段方法论（来源标注「依据 SOP：<标题>」）', async () => {
    const sopMain = (await mockStorage.getSop('sop-main')) as unknown as SopDoc;
    const methodology = extractSopMethodology(sopMain);
    const anyWithSource = Object.values(methodology).some((m) => m.notes.some((n) => n.startsWith('依据 SOP：')));
    expect(anyWithSource).toBe(true);
  });

  it('createProjectFromInput 注入方法论后，阶段卡 notes 含「依据 SOP：<标题>」来源标注', async () => {
    const sopMain = (await mockStorage.getSop('sop-main')) as unknown as SopDoc;
    const methodology = extractSopMethodology(sopMain);
    const project = createProjectFromInput(makeInput(), methodology);
    const allNotes = project.stages.flatMap((s) => s.notes);
    expect(allNotes.some((n) => n.startsWith(`依据 SOP：${SOP_MAIN_TITLE}`))).toBe(true);
    // 不仅是来源标注，还应含萃取到的真实方法论要点
    const stagesWithInjected = project.stages.filter((s) => s.notes.length >= 2);
    expect(stagesWithInjected.length).toBeGreaterThan(0);
  });
});

describe('场景1 ②：生成文档取自 tplset-common 的 17 个 templateIds（13 行业共用）', () => {
  it('generateProjectDocs 用 medical 关联模板集（tplset-common）的 templateIds 生成，且仅这些', async () => {
    const project = createProjectFromInput(makeInput());
    const commonSet = buildSeedTemplateSets().find((t) => t.id === 'tplset-common')!;
    const docs = await generateProjectDocs(project, [], commonSet.templateIds);
    expect(docs.length).toBe(17);
    const got = docs.map((d) => d.templateId).sort();
    const want = [...commonSet.templateIds].sort();
    expect(got).toEqual(want);
    const outside = got.filter((id) => !commonSet.templateIds.includes(id));
    expect(outside).toEqual([]);
  });
});

describe('场景2（服务层）：行业关联反向派生过滤（13 行业共用）', () => {
  it('getIndustriesBySop("sop-main") 返回全部 13 个行业', () => {
    expect(getIndustriesBySop('sop-main').length).toBe(13);
  });
  it('getIndustriesByTemplateSet("tplset-common") 返回全部 13 个行业', () => {
    const industries = getIndustriesByTemplateSet('tplset-common');
    expect(industries.length).toBe(13);
    expect(industries).toContain('medical');
    expect(industries).toContain('finance');
    expect(industries).toContain('manufacturing');
  });
  it('getIndustriesByModel("aimodel-local-ollama") 返回医疗与金融', () => {
    expect(getIndustriesByModel('aimodel-local-ollama')).toContain('medical');
    expect(getIndustriesByModel('aimodel-local-ollama')).toContain('finance');
  });
  it('改绑 medical.sopId 经 setAssoc 后，旧 SOP 反向派生移除 medical、新 SOP 加入', async () => {
    await setAssoc('medical', { sopId: 'sop-test' });
    expect(getIndustriesBySop('sop-main')).not.toContain('medical');
    expect(getIndustriesBySop('sop-test')).toContain('medical');
    // 恢复，避免影响后续测试
    await setAssoc('medical', { sopId: 'sop-main' });
  });
  it('[Bug B] 为行业改绑模型时 setAssoc 不应崩溃（AiModel 需含 industryIds 字段）', async () => {
    // retail 当前无 modelId；改绑模型触发 syncReverse → addIndustryToTarget('model') 读取 AiModel.industryIds
    await expect(setAssoc('retail', { modelId: 'aimodel-local-ollama' })).resolves.toBeDefined();
  });
});
