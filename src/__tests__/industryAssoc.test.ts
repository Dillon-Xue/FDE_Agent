// ============================================================================
// 行业关联服务单元测试（v1.2.0，模块 E）
// 关键不变量：
//   1) setAssoc 写入三外键；getAssoc 读回（含内置包经 OVERRIDES 合并，决策 #7）。
//   2) 1:1:1 替换：仅传某字段则保持其它字段；传 null 表示取消关联（与「保持」区分）。
//   3) clearAssoc 清空三外键。
//   4) 双写反向：setAssoc(sopId) 后 SopDoc.industryIds 含该行业（并经 getIndustriesBySop 反查）。
//   5) diffWithBound：bound* 与当前关联一致 → changed=false；不一致 → 列出变更字段。
// 用内存版 storage mock（模拟 IndexedDB 语义），经 hydrateIndustryCache 重置 OVERRIDES 缓存。
// ============================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { AiModel, TemplateSet, SopDoc, IndustryId, IndustryPack, Project } from '../types';
import { getAssoc, setAssoc, clearAssoc, diffWithBound, getIndustriesBySop } from '../services/industryAssocService';
import { hydrateIndustryCache } from '../data/industryPacks';

const { mockStorage, resetStorage } = vi.hoisted(() => {
  const clone = <T>(v: T): T => (v === undefined ? (undefined as unknown as T) : (structuredClone(v) as T));
  const sopDocs = new Map<string, SopDoc>();
  const templateSets = new Map<string, TemplateSet>();
  const aiModels = new Map<string, AiModel>();
  const customPacks = new Map<string, IndustryPack>();
  const overrides = new Map<string, unknown>();

  const storage = {
    // ---- SOP（反向双写） ----
    getSop: vi.fn(async (id: string) => clone(sopDocs.get(id))),
    saveSop: vi.fn(async (s: SopDoc) => {
      sopDocs.set(s.id, clone(s) as SopDoc);
    }),
    listSops: vi.fn(async () => [...sopDocs.values()].map((v) => clone(v) as SopDoc)),
    // ---- 模板集（反向双写） ----
    getTemplateSet: vi.fn(async (id: string) => clone(templateSets.get(id))),
    saveTemplateSet: vi.fn(async (t: TemplateSet) => {
      templateSets.set(t.id, clone(t) as TemplateSet);
    }),
    listTemplateSets: vi.fn(async () => [...templateSets.values()].map((v) => clone(v) as TemplateSet)),
    // ---- AI 模型（反向双写） ----
    getAiModel: vi.fn(async (id: string) => clone(aiModels.get(id))),
    saveAiModel: vi.fn(async (m: AiModel) => {
      aiModels.set(m.id, clone(m) as AiModel);
    }),
    listAiModels: vi.fn(async () => [...aiModels.values()].map((v) => clone(v) as AiModel)),
    // ---- 自定义行业包 / 关联覆盖 ----
    saveCustomPack: vi.fn(async (p: IndustryPack) => {
      customPacks.set(p.industryId, clone(p) as IndustryPack);
    }),
    listCustomPacks: vi.fn(async () => [...customPacks.values()].map((v) => clone(v) as IndustryPack)),
    saveIndustryOverride: vi.fn(async (id: IndustryId, o: unknown) => {
      overrides.set(id, clone(o));
    }),
    listIndustryOverrides: vi.fn(async () => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of overrides) out[k] = clone(v);
      return out;
    }),
    // ---- 种子（桩） ----
    ensureSeedSop: vi.fn(async () => {}),
    ensureSeedTemplateSet: vi.fn(async () => {}),
    ensureSeedAiModel: vi.fn(async () => {}),
    ensureSeedIndustryAssoc: vi.fn(async () => {}),
    // ---- 其余桩 ----
    saveSopLink: vi.fn(),
    deleteSopLink: vi.fn(),
    listSopLinks: vi.fn(async () => []),
    saveSopCategory: vi.fn(),
    listSopCategories: vi.fn(async () => []),
    listPackMaterials: vi.fn(async () => []),
    savePackMaterial: vi.fn(),
  };

  const resetStorage = () => {
    sopDocs.clear();
    templateSets.clear();
    aiModels.clear();
    customPacks.clear();
    overrides.clear();
  };

  return { mockStorage: storage, resetStorage };
});

vi.mock('../services/storage', () => ({ storage: mockStorage }));

beforeEach(async () => {
  resetStorage();
  await hydrateIndustryCache();
});

async function seedSop(id: string): Promise<void> {
  await mockStorage.saveSop({
    id,
    title: id,
    content: '# ' + id,
    tags: [],
    status: 'published',
    favorite: false,
    industryIds: [],
    source: 'seed',
    version: 1,
    createdAt: '',
    updatedAt: '',
  } as SopDoc);
}

function makeProject(bound: {
  modelId?: string | null;
  sopId?: string | null;
  templateSetId?: string | null;
}): Project {
  return {
    projectId: 'p1',
    name: 'x',
    industryId: 'medical',
    industryName: '医疗',
    aiMode: 'local',
    status: 'in-progress',
    currentStage: 1,
    period: { start: '', end: '' },
    sensitive: false,
    paused: false,
    deleted: false,
    createdAt: '',
    client: '',
    overview: {} as Project['overview'],
    common: {} as Project['common'],
    stages: [],
    requirementVersion: 'V1.0.0',
    boundModelId: bound.modelId ?? null,
    boundSopId: bound.sopId ?? null,
    boundTemplateSetId: bound.templateSetId ?? null,
  } as Project;
}

describe('行业关联读写（getAssoc / setAssoc / clearAssoc）', () => {
  it('setAssoc 写入三外键，getAssoc 读回（内置包经 OVERRIDES，决策 #7）', async () => {
    await setAssoc('medical', { modelId: 'm1', sopId: 's1', templateSetId: 't1' });
    const a = getAssoc('medical');
    expect(a).toEqual({ modelId: 'm1', sopId: 's1', templateSetId: 't1' });
  });

  it('1:1:1 替换：只传 sopId 时保持其它字段', async () => {
    await setAssoc('medical', { modelId: 'm1', sopId: 's1', templateSetId: 't1' });
    await setAssoc('medical', { sopId: 's2' });
    const a = getAssoc('medical');
    expect(a).toEqual({ modelId: 'm1', sopId: 's2', templateSetId: 't1' });
  });

  it('传 null 表示取消关联（区别于「保持」）', async () => {
    await setAssoc('medical', { modelId: 'm1', sopId: 's1', templateSetId: 't1' });
    // 键存在 + 值 null → 取消 sopId，但 modelId / templateSetId 保持
    await setAssoc('medical', { sopId: null });
    const a = getAssoc('medical');
    expect(a.modelId).toBe('m1');
    expect(a.sopId).toBeUndefined();
    expect(a.templateSetId).toBe('t1');
  });

  it('clearAssoc 清空三外键', async () => {
    await setAssoc('medical', { modelId: 'm1', sopId: 's1', templateSetId: 't1' });
    await clearAssoc('medical');
    expect(getAssoc('medical')).toEqual({ modelId: undefined, sopId: undefined, templateSetId: undefined });
  });
});

describe('反向双写一致', () => {
  it('setAssoc(sopId) 后 SopDoc.industryIds 含该行业，并可经 getIndustriesBySop 反查', async () => {
    await seedSop('s1');
    await setAssoc('medical', { sopId: 's1' });

    const sop = await mockStorage.getSop('s1');
    expect(sop!.industryIds).toContain('medical');
    expect(getIndustriesBySop('s1')).toContain('medical');
  });

  it('改绑 sopId 时从旧 SOP 移除行业（1:1 替换）', async () => {
    await seedSop('s1');
    await seedSop('s2');
    await setAssoc('medical', { sopId: 's1' });
    await setAssoc('medical', { sopId: 's2' });

    const oldSop = await mockStorage.getSop('s1');
    const newSop = await mockStorage.getSop('s2');
    expect(oldSop!.industryIds).not.toContain('medical');
    expect(newSop!.industryIds).toContain('medical');
  });
});

describe('diffWithBound —— 变更横幅基准比对', () => {
  it('bound* 与当前关联一致 → changed=false', async () => {
    await setAssoc('medical', { modelId: 'm1', sopId: 's1', templateSetId: 't1' });
    const diff = diffWithBound(makeProject({ modelId: 'm1', sopId: 's1', templateSetId: 't1' }));
    expect(diff.changed).toBe(false);
    expect(diff.fields).toEqual([]);
  });

  it('某字段不一致 → changed=true 且列出该字段', async () => {
    await setAssoc('medical', { modelId: 'm1', sopId: 's1', templateSetId: 't1' });
    const diff = diffWithBound(makeProject({ modelId: 'm-x', sopId: 's1', templateSetId: 't1' }));
    expect(diff.changed).toBe(true);
    expect(diff.fields).toEqual(['model']);
  });

  it('null / undefined 视为等价（未关联）', async () => {
    await clearAssoc('medical'); // 当前三外键全空
    const diff = diffWithBound(makeProject({ modelId: null, sopId: undefined, templateSetId: null }));
    expect(diff.changed).toBe(false);
  });
});
