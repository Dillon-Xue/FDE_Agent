// ============================================================================
// AI 模型配置单元测试（v1.2.0，模块 D）
// 关键不变量：
//   1) ensureSeedAiModel 幂等种入本地 + 云端两个模型（aimodel-local-ollama / aimodel-cloud-qwen）。
//   2) useAiModelStore.hydrate → listAiModels 可见；saveAiModel 新增/更新；deleteAiModel 删除。
//   3) 云端模型含 apiKey（明文落库，决策 #8）；本地模型 apiKey 可空。
// ============================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { AiModel } from '../types/aiModel';
import { useAiModelStore } from '../store/useAiModelStore';
import { buildSeedAiModels } from '../data/seedAiModel';

const { mockStorage, resetStorage } = vi.hoisted(() => {
  const clone = <T>(v: T): T => (v === undefined ? (undefined as unknown as T) : (structuredClone(v) as T));
  const aiModels = new Map<string, AiModel>();

  const storage = {
    ensureSeedAiModel: vi.fn(async () => {
      if (aiModels.size === 0) {
        for (const m of buildSeedAiModels()) aiModels.set(m.id, clone(m) as AiModel);
      }
    }),
    listAiModels: vi.fn(async () => [...aiModels.values()].map((v) => clone(v) as AiModel)),
    getAiModel: vi.fn(async (id: string) => clone(aiModels.get(id))),
    saveAiModel: vi.fn(async (m: AiModel) => {
      aiModels.set(m.id, clone(m) as AiModel);
    }),
    deleteAiModel: vi.fn(async (id: string) => {
      aiModels.delete(id);
    }),
    // 其余 StorageService 方法（桩）
    ensureSeedSop: vi.fn(async () => {}),
    listSops: vi.fn(async () => []),
    ensureSeedTemplateSet: vi.fn(async () => {}),
    listTemplateSets: vi.fn(async () => []),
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
    aiModels.clear();
  };

  return { mockStorage: storage, resetStorage };
});

vi.mock('../services/storage', () => ({ storage: mockStorage }));

beforeEach(async () => {
  resetStorage();
  useAiModelStore.setState({ aiModels: [], loaded: false });
});

describe('AI 模型种子与仓库', () => {
  it('ensureSeedAiModel 种入本地 + 云端两个模型', async () => {
    await useAiModelStore.getState().hydrate();
    const models = useAiModelStore.getState().aiModels;
    expect(models.find((m) => m.id === 'aimodel-local-ollama')).toBeTruthy();
    expect(models.find((m) => m.id === 'aimodel-cloud-qwen')).toBeTruthy();
    const local = models.find((m) => m.id === 'aimodel-local-ollama')!;
    const cloud = models.find((m) => m.id === 'aimodel-cloud-qwen')!;
    expect(local.type).toBe('local');
    expect(cloud.type).toBe('cloud');
    expect(cloud.apiKey).toBeDefined();
  });

  it('saveAiModel 新增自定义模型；deleteAiModel 删除', async () => {
    await useAiModelStore.getState().hydrate();
    const custom: AiModel = {
      id: 'aimodel-custom-1',
      name: '本地 Gemma',
      type: 'local',
      baseUrl: 'http://localhost:11434',
      modelName: 'gemma2:9b',
      apiKey: '',
      note: '轻量本地模型',
    };
    await useAiModelStore.getState().saveAiModel(custom);
    expect(useAiModelStore.getState().aiModels.some((m) => m.id === 'aimodel-custom-1')).toBe(true);

    await useAiModelStore.getState().deleteAiModel('aimodel-custom-1');
    expect(useAiModelStore.getState().aiModels.some((m) => m.id === 'aimodel-custom-1')).toBe(false);
  });

  it('种子幂等：再次 ensure 不重复新增', async () => {
    await useAiModelStore.getState().hydrate();
    await useAiModelStore.getState().hydrate();
    const models = useAiModelStore.getState().aiModels;
    expect(models.filter((m) => m.id === 'aimodel-local-ollama').length).toBe(1);
    expect(models.filter((m) => m.id === 'aimodel-cloud-qwen').length).toBe(1);
  });
});
