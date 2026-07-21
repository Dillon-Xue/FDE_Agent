// ============================================================================
// 场景5 集成测试（v1.2.0，模块 D）：AI 模型配置
//   覆盖：新增/编辑/删除 cloud 与 local 两类模型；
//   保存后经 useAiModelStore 持久化（刷新/重载后仍可读到）。
//   注：apiKey 密码框「不回显」属 UI 表现，需人工/渲染验证，本测试不覆盖 DOM 层。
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
    saveAiModel: vi.fn(async (m: AiModel) => { aiModels.set(m.id, clone(m) as AiModel); }),
    deleteAiModel: vi.fn(async (id: string) => { aiModels.delete(id); }),
    // 其余桩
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

  const resetStorage = () => { aiModels.clear(); };

  return { mockStorage: storage, resetStorage };
});

vi.mock('../services/storage', () => ({ storage: mockStorage }));

beforeEach(async () => {
  resetStorage();
  useAiModelStore.setState({ aiModels: [], loaded: false });
  await useAiModelStore.getState().hydrate();
});

describe('场景5：AI 模型持久化（新增后重载仍可读取）', () => {
  it('新增 cloud 模型并保存后，重载（清空 store 状态再 hydrate）仍能读到', async () => {
    const cloud: AiModel = {
      id: 'aimodel-custom-cloud',
      name: '云端 GPT',
      type: 'cloud',
      baseUrl: 'https://api.example.com',
      modelName: 'gpt-4o',
      apiKey: 'sk-secret-123',
      note: '云端模型',
    };
    await useAiModelStore.getState().saveAiModel(cloud);

    // 模拟刷新/重载：清空内存态后重新 hydrate（从存储重新读取）
    useAiModelStore.setState({ aiModels: [], loaded: false });
    await useAiModelStore.getState().hydrate();

    const models = useAiModelStore.getState().aiModels;
    const reread = models.find((m) => m.id === 'aimodel-custom-cloud');
    expect(reread).toBeTruthy();
    expect(reread!.type).toBe('cloud');
    expect(reread!.apiKey).toBe('sk-secret-123');
  });

  it('新增 local 模型（apiKey 可空）并保存后，重载仍能读到', async () => {
    const local: AiModel = {
      id: 'aimodel-custom-local',
      name: '本地 Gemma',
      type: 'local',
      baseUrl: 'http://localhost:11434',
      modelName: 'gemma2:9b',
      apiKey: '',
      note: '本地模型',
    };
    await useAiModelStore.getState().saveAiModel(local);

    useAiModelStore.setState({ aiModels: [], loaded: false });
    await useAiModelStore.getState().hydrate();

    const reread = useAiModelStore.getState().aiModels.find((m) => m.id === 'aimodel-custom-local');
    expect(reread).toBeTruthy();
    expect(reread!.type).toBe('local');
    expect(reread!.apiKey).toBe('');
  });

  it('编辑现有模型（同 id 改名）持久化生效', async () => {
    const m: AiModel = {
      id: 'aimodel-edit-1',
      name: '原名',
      type: 'local',
      baseUrl: 'http://localhost:11434',
      modelName: 'llama3',
      apiKey: '',
    };
    await useAiModelStore.getState().saveAiModel(m);
    await useAiModelStore.getState().saveAiModel({ ...m, name: '新名' });

    useAiModelStore.setState({ aiModels: [], loaded: false });
    await useAiModelStore.getState().hydrate();

    const reread = useAiModelStore.getState().aiModels.find((x) => x.id === 'aimodel-edit-1')!;
    expect(reread.name).toBe('新名');
  });

  it('删除模型后重载不再出现', async () => {
    const m: AiModel = {
      id: 'aimodel-del-1',
      name: '待删',
      type: 'cloud',
      baseUrl: 'https://x',
      modelName: 'x',
      apiKey: 'k',
    };
    await useAiModelStore.getState().saveAiModel(m);
    await useAiModelStore.getState().deleteAiModel('aimodel-del-1');

    useAiModelStore.setState({ aiModels: [], loaded: false });
    await useAiModelStore.getState().hydrate();

    expect(useAiModelStore.getState().aiModels.some((x) => x.id === 'aimodel-del-1')).toBe(false);
  });

  it('种子含本地 + 云端两模型；云端模型含 apiKey', async () => {
    const models = useAiModelStore.getState().aiModels;
    expect(models.find((m) => m.id === 'aimodel-local-ollama')?.type).toBe('local');
    expect(models.find((m) => m.id === 'aimodel-cloud-qwen')?.type).toBe('cloud');
    expect(models.find((m) => m.id === 'aimodel-cloud-qwen')?.apiKey).toBeDefined();
  });
});
