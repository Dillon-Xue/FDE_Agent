// ============================================================================
// 模板集模块单元测试（v2.0.0，模块 B）
// 关键不变量：
//   1) ensureSeedTemplateSet 幂等种入通用模板集（tplset-common，13 行业共用，含 17 个模板 id）。
//   2) useTemplateSetStore.hydrate → listTemplateSets 可见种子；saveTemplateSet 新增；deleteTemplateSet 删除。
// ============================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { TemplateSet } from '../types';
import { useTemplateSetStore } from '../store/useTemplateSetStore';
import { buildSeedTemplateSets } from '../data/seedTemplateSet';

const { mockStorage, resetStorage } = vi.hoisted(() => {
  const clone = <T>(v: T): T => (v === undefined ? (undefined as unknown as T) : (structuredClone(v) as T));
  const templateSets = new Map<string, TemplateSet>();

  const storage = {
    ensureSeedTemplateSet: vi.fn(async () => {
      if (templateSets.size === 0) {
        for (const t of buildSeedTemplateSets()) templateSets.set(t.id, clone(t) as TemplateSet);
      }
    }),
    listTemplateSets: vi.fn(async () => [...templateSets.values()].map((v) => clone(v) as TemplateSet)),
    getTemplateSet: vi.fn(async (id: string) => clone(templateSets.get(id))),
    saveTemplateSet: vi.fn(async (t: TemplateSet) => {
      templateSets.set(t.id, clone(t) as TemplateSet);
    }),
    deleteTemplateSet: vi.fn(async (id: string) => {
      templateSets.delete(id);
    }),
    // 其余 StorageService 方法（桩）
    ensureSeedSop: vi.fn(async () => {}),
    listSops: vi.fn(async () => []),
    ensureSeedAiModel: vi.fn(async () => {}),
    listAiModels: vi.fn(async () => []),
    ensureSeedIndustryAssoc: vi.fn(async () => {}),
    listIndustryOverrides: vi.fn(async () => ({})),
    saveIndustryOverride: vi.fn(),
    listProjects: vi.fn(async () => []),
    saveProject: vi.fn(),
    listVersions: vi.fn(async () => []),
    saveVersion: vi.fn(),
    listDocs: vi.fn(async () => []),
    saveDoc: vi.fn(),
    getSop: vi.fn(),
    saveSop: vi.fn(),
    listCustomPacks: vi.fn(async () => []),
    saveCustomPack: vi.fn(),
    listPackMaterials: vi.fn(async () => []),
  };

  const resetStorage = () => {
    templateSets.clear();
  };

  return { mockStorage: storage, resetStorage };
});

vi.mock('../services/storage', () => ({ storage: mockStorage }));

beforeEach(async () => {
  resetStorage();
  useTemplateSetStore.setState({ templateSets: [], loaded: false });
});

describe('模板集种子与仓库', () => {
  it('ensureSeedTemplateSet 种入通用模板集（tplset-common，17 个模板 id，13 行业共用）', async () => {
    await useTemplateSetStore.getState().hydrate();
    const sets = useTemplateSetStore.getState().templateSets;
    const common = sets.find((s) => s.id === 'tplset-common');
    expect(common).toBeTruthy();
    expect(common!.templateIds.length).toBe(17);
    expect(common!.industryIds.length).toBe(13);
    expect(common!.industryIds).toContain('medical');
    expect(common!.industryIds).toContain('finance');
    expect(common!.industryIds).toContain('manufacturing');
  });

  it('种子幂等：再次 ensure 不重复新增', async () => {
    await useTemplateSetStore.getState().hydrate();
    await useTemplateSetStore.getState().hydrate();
    const sets = useTemplateSetStore.getState().templateSets;
    expect(sets.filter((s) => s.id === 'tplset-common').length).toBe(1);
  });

  it('saveTemplateSet 新增自定义模板集；deleteTemplateSet 删除', async () => {
    await useTemplateSetStore.getState().hydrate();
    const custom: TemplateSet = {
      id: 'tplset-custom-1',
      name: '自定义集',
      templateIds: ['tpl-01', 'tpl-02'],
      industryIds: ['general'],
    };
    await useTemplateSetStore.getState().saveTemplateSet(custom);
    expect(useTemplateSetStore.getState().templateSets.some((s) => s.id === 'tplset-custom-1')).toBe(true);

    await useTemplateSetStore.getState().deleteTemplateSet('tplset-custom-1');
    expect(useTemplateSetStore.getState().templateSets.some((s) => s.id === 'tplset-custom-1')).toBe(false);
  });
});
