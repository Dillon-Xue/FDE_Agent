// ============================================================================
// 模板管理单元测试（v1.1.0）—— 非破坏硬约束 + 还原
// 关键不变量：
//   1) 内置 17 模板常量（TEMPLATES）永不被修改（深拷贝隔离）。
//   2) getEffectiveIr：未覆盖→内置 fallbackIr；覆盖→用户版 IR。
//   3) resetAllUserTemplates 后回到内置 fallbackIr。
//   4) buildStageDoc 命中 userTemplate 时采用用户版 IR。
// 用内存版 storage mock（模拟 IndexedDB 结构化克隆语义，保证隔离），
// AI 强制离线（composeNarrative 兜底）以保证确定性。
// ============================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { UserTemplate, TemplateIR, SectionNode } from '../types/template';
import { useTemplateStore } from '../store/useTemplateStore';
import { getEffectiveIr } from '../services/template/templateResolver';
import { TEMPLATES, getTemplate } from '../data/templates';
import { buildStageDoc, createDemoProject } from '../data/planGenerator';

// 离线 AI：强制 composeNarrative 兜底，避免真实网络调用，保证确定性
vi.mock('../services/ai/AIProviderManager', () => ({
  AIProviderManager: class MockAIProviderManager {
    resolveMode() { return 'cloud'; }
    getProvider() {
      return {
        isAvailable: () => false,
        chat: vi.fn().mockRejectedValue(new Error('ai-offline')),
        embed: vi.fn().mockResolvedValue([]),
      };
    }
    chat() { return Promise.reject(new Error('ai-offline')); }
    embed() { return Promise.resolve([]); }
    cloudAvailable() { return false; }
    localAvailable() { return false; }
  },
  aiManager: { chat: vi.fn().mockRejectedValue(new Error('ai-offline')) },
}));

// 内存版 storage（模拟 IndexedDB 的“按值复制”语义：读取均返回深拷贝，
// 使 store 对加载对象的篡改不会影响内置常量 / 其他副本）。
const { mockStorage, resetStorage } = vi.hoisted(() => {
  const clone = <T>(v: T): T | undefined => (v === undefined ? undefined : (structuredClone(v) as T));
  const userTemplates = new Map<string, UserTemplate>();

  const storage = {
    // ---- userTemplates ----
    getUserTemplate: vi.fn(async (id: string) => clone(userTemplates.get(id))),
    saveUserTemplate: vi.fn(async (t: UserTemplate) => {
      userTemplates.set(t.templateId, clone(t) as UserTemplate);
    }),
    listUserTemplates: vi.fn(async () => [...userTemplates.values()].map((v) => clone(v) as UserTemplate)),
    deleteUserTemplate: vi.fn(async (id: string) => {
      userTemplates.delete(id);
    }),

    // ---- 其余 StorageService 方法（本测试不直接断言，给桩避免未定义） ----
    listProjects: vi.fn(async () => []),
    getProject: vi.fn(),
    saveProject: vi.fn(),
    softDeleteProject: vi.fn(),
    setPaused: vi.fn(),
    saveDoc: vi.fn(),
    listDocs: vi.fn(async () => []),
    getDoc: vi.fn(),
    saveVersion: vi.fn(),
    listVersions: vi.fn(async () => []),
    saveAttachment: vi.fn(),
    listAttachments: vi.fn(async () => []),
    saveKnowledge: vi.fn(),
    getSetting: vi.fn(),
    setSetting: vi.fn(),
    ensureSeedSop: vi.fn(async () => {}),
    saveSop: vi.fn(),
    getSop: vi.fn(),
    listSops: vi.fn(async () => []),
    deleteSop: vi.fn(),
    saveSopCategory: vi.fn(),
    listSopCategories: vi.fn(async () => []),
    saveSopLink: vi.fn(),
    deleteSopLink: vi.fn(),
    listSopLinks: vi.fn(async () => []),
    saveSopVersion: vi.fn(),
    listSopVersions: vi.fn(async () => []),
    saveCustomPack: vi.fn(),
    listCustomPacks: vi.fn(async () => []),
    getCustomPack: vi.fn(),
    savePackMaterial: vi.fn(),
    listPackMaterials: vi.fn(async () => []),
    updatePackMaterial: vi.fn(),
    deletePackMaterial: vi.fn(),
  };

  const resetStorage = () => {
    userTemplates.clear();
  };

  return { mockStorage: storage, resetStorage };
});

vi.mock('../services/storage', () => ({ storage: mockStorage }));

// 构造一个用户版 UserTemplate（ir 深拷贝自内置，模拟 UI“另存为”）
function makeUserTemplate(templateId: string, mutateIr?: (ir: TemplateIR) => void): UserTemplate {
  const tpl = getTemplate(templateId)!;
  const ir = structuredClone(tpl.fallbackIr);
  mutateIr?.(ir);
  return {
    templateId,
    name: tpl.name,
    format: tpl.format,
    stages: [...tpl.stages],
    ir,
    origin: 'edit',
    createdAt: '2026-07-20T00:00:00.000Z',
    updatedAt: '2026-07-20T00:00:00.000Z',
  };
}

beforeEach(() => {
  resetStorage();
  useTemplateStore.setState({ userTemplates: [], loaded: false });
});

describe('非破坏：内置 17 模板常量引用不变', () => {
  it('保存 userTemplate 后，内置 TEMPLATES 常量未被 mutate（深拷贝隔离）', async () => {
    const builtin = TEMPLATES[0];
    const builtinSnapshot = JSON.stringify(builtin.fallbackIr);

    await useTemplateStore.getState().saveUserTemplate(makeUserTemplate(builtin.templateId));

    // 篡改 store 中加载出的“用户副本”，确认不会影响内置常量
    const stored = useTemplateStore.getState().userTemplates.find((u) => u.templateId === builtin.templateId)!;
    stored.ir.sections[0].title = 'MUTATED_BY_TEST';

    expect(JSON.stringify(builtin.fallbackIr)).toBe(builtinSnapshot);
    expect(TEMPLATES.length).toBe(17);
    // 常量引用本身未被替换
    expect(TEMPLATES[0]).toBe(builtin);
  });
});

describe('getEffectiveIr 覆盖解析', () => {
  it('未覆盖时返回内置 fallbackIr', async () => {
    const id = 'tpl-02';
    const ir = await getEffectiveIr(id);
    expect(ir).toEqual(getTemplate(id)!.fallbackIr);
  });

  it('覆盖后返回用户版 IR（而非内置）', async () => {
    const id = 'tpl-03';
    await useTemplateStore.getState().saveUserTemplate(
      makeUserTemplate(id, (ir) => {
        ir.title = '用户定制版IR_ABC';
      }),
    );
    const ir = await getEffectiveIr(id);
    expect(ir.title).toBe('用户定制版IR_ABC');
  });
});

describe('一键还原 resetAll', () => {
  it('resetAllUserTemplates 后 getEffectiveIr 回到内置 fallbackIr', async () => {
    const id = 'tpl-03';
    await useTemplateStore.getState().saveUserTemplate(
      makeUserTemplate(id, (ir) => {
        ir.title = '用户定制版IR_ABC';
      }),
    );
    expect((await getEffectiveIr(id)).title).toBe('用户定制版IR_ABC');

    await useTemplateStore.getState().resetAll();

    const ir = await getEffectiveIr(id);
    expect(ir.title).toBe(getTemplate(id)!.fallbackIr.title);
    expect(useTemplateStore.getState().userTemplates.length).toBe(0);
  });
});

describe('buildStageDoc 命中用户 IR', () => {
  it('保存用户模板后生成的阶段文档包含用户版专属章节', async () => {
    const id = 'tpl-01';
    // 控制组：未覆盖时不应出现该标记
    const control = await buildStageDoc(createDemoProject(), 'tpl-02');
    expect(JSON.stringify(control.sections)).not.toContain('用户专属章节XYZ');

    const marker: SectionNode = {
      id: 'u-marker',
      title: '用户专属章节XYZ',
      level: 1,
      type: 'heading',
      value: '',
      filled: true,
      children: [],
    };
    await useTemplateStore.getState().saveUserTemplate(
      makeUserTemplate(id, (ir) => {
        ir.sections.push(marker);
      }),
    );

    const doc = await buildStageDoc(createDemoProject(), id);
    expect(JSON.stringify(doc.sections)).toContain('用户专属章节XYZ');
  });
});
