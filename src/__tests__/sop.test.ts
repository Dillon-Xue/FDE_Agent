// ============================================================================
// SOP 模块单元测试（v1.1.0）—— CRUD + 行业关联双向一致
// 关键不变量：
//   1) saveSop(upsertSop) → listSops 可查到；deleteSop → 查不到且级联删 sopLinks。
//   2) linkIndustry(sopId, customIndustryId) 双向同步：
//        SopDoc.industryIds 含该行业 + sopLinks 有对应边 +
//        自定义 IndustryPack.sopIds 含该 SOP（行业侧同步）。
//   3) unlinkIndustry 反向一致。
//   4) listLinks(sopId) 与 listLinks(industryId) 互为反向投影。
//   5) 内置行业包（非 custom）关联被忽略：IndustryPack.sopIds 不变（SOP 侧仍记录）。
// 用内存版 storage mock（模拟 IndexedDB 语义），并通过 hydrateIndustryCache 重置
// industryPacks 的 CUSTOM_PACKS 缓存以保证用例间隔离。
// 注：真实 store 方法名为 linkIndustry / unlinkIndustry / listLinks(sopId?, industryId?)，
//     与任务简报中的 saveSop/listLinksForSop 等命名不同，此处以真实源码签名为准。
// ============================================================================

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { SopDoc } from '../types/sop';
import type { IndustryId, IndustryPack } from '../types';
import { useSopStore } from '../store/useSopStore';
import { createCustomPack, getIndustrySopIds, hydrateIndustryCache } from '../data/industryPacks';

const { mockStorage, resetStorage } = vi.hoisted(() => {
  // 读取均返回深拷贝；未命中返回 undefined（运行时），类型上以 T 表示（mock 不强制 StorageService 签名）
  const clone = <T>(v: T): T => (v === undefined ? (undefined as unknown as T) : (structuredClone(v) as T));
  const sopDocs = new Map<string, SopDoc>();
  const sopLinks = new Map<string, { id: string; sopId: string; industryId: string; createdAt: string }>();
  const sopVersions = new Map<string, unknown>();
  const sopCategories = new Map<string, unknown>();
  const customPacks = new Map<string, IndustryPack>();

  const storage = {
    // ---- SOP 模块 ----
    ensureSeedSop: vi.fn(async () => {}),
    saveSop: vi.fn(async (s: SopDoc) => {
      sopDocs.set(s.id, clone(s) as SopDoc);
    }),
    getSop: vi.fn(async (id: string) => clone(sopDocs.get(id))),
    listSops: vi.fn(async () => [...sopDocs.values()].map((v) => clone(v) as SopDoc)),
    deleteSop: vi.fn(async (id: string) => {
      sopDocs.delete(id);
      for (const [lid, l] of sopLinks) if (l.sopId === id) sopLinks.delete(lid);
      for (const [vid, v] of sopVersions) {
        const ver = v as { sopId: string };
        if (ver.sopId === id) sopVersions.delete(vid);
      }
    }),
    saveSopCategory: vi.fn(async (c: unknown) => {
      sopCategories.set((c as { id: string }).id, clone(c));
    }),
    listSopCategories: vi.fn(async () => [...sopCategories.values()].map((v) => clone(v))),
    saveSopLink: vi.fn(async (l: { id: string; sopId: string; industryId: string; createdAt: string }) => {
      sopLinks.set(l.id, clone(l));
    }),
    deleteSopLink: vi.fn(async (id: string) => {
      sopLinks.delete(id);
    }),
    listSopLinks: vi.fn(
      async (sopId?: string, industryId?: string) => {
        let arr = [...sopLinks.values()];
        if (sopId) arr = arr.filter((l) => l.sopId === sopId);
        if (industryId) arr = arr.filter((l) => l.industryId === industryId);
        return arr.map((v) => clone(v));
      },
    ),
    saveSopVersion: vi.fn(async (v: unknown) => {
      const ver = v as { id: string };
      sopVersions.set(ver.id, clone(v));
    }),
    listSopVersions: vi.fn(async (sopId: string) =>
      [...sopVersions.values()]
        .filter((v) => (v as { sopId: string }).sopId === sopId)
        .map((v) => clone(v)),
    ),

    // ---- 自定义行业包 ----
    saveCustomPack: vi.fn(async (p: IndustryPack) => {
      customPacks.set(p.industryId, clone(p) as IndustryPack);
    }),
    listCustomPacks: vi.fn(async () => [...customPacks.values()].map((v) => clone(v) as IndustryPack)),
    getCustomPack: vi.fn(async (id: IndustryId) => clone(customPacks.get(id))),
    // ---- 行业关联覆盖（v1.2.0） ----
    saveIndustryOverride: vi.fn(),
    getIndustryOverride: vi.fn(),
    listIndustryOverrides: vi.fn(async () => ({})),
    // ---- 其余（模板集 / AI 模型，本测试不直接断言） ----
    ensureSeedTemplateSet: vi.fn(),
    saveTemplateSet: vi.fn(),
    getTemplateSet: vi.fn(),
    listTemplateSets: vi.fn(async () => []),
    deleteTemplateSet: vi.fn(),
    ensureSeedAiModel: vi.fn(),
    saveAiModel: vi.fn(),
    getAiModel: vi.fn(),
    listAiModels: vi.fn(async () => []),
    deleteAiModel: vi.fn(),
    ensureSeedIndustryAssoc: vi.fn(),
    savePackMaterial: vi.fn(),
    listPackMaterials: vi.fn(async () => []),
    updatePackMaterial: vi.fn(),
    deletePackMaterial: vi.fn(),

    // ---- 其余 StorageService 方法（桩） ----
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
    getUserTemplate: vi.fn(),
    saveUserTemplate: vi.fn(),
    listUserTemplates: vi.fn(async () => []),
    deleteUserTemplate: vi.fn(),
  };

  const resetStorage = () => {
    sopDocs.clear();
    sopLinks.clear();
    sopVersions.clear();
    sopCategories.clear();
    customPacks.clear();
  };

  return { mockStorage: storage, resetStorage };
});

vi.mock('../services/storage', () => ({ storage: mockStorage }));

beforeEach(async () => {
  resetStorage();
  // 重置 industryPacks 的 CUSTOM_PACKS 内存缓存（从空存储重载）
  await hydrateIndustryCache();
  useSopStore.setState({ sops: [], categories: [], loaded: false });
});

async function newSop(title: string): Promise<SopDoc> {
  return useSopStore.getState().upsertSop({
    title,
    content: `# ${title}`,
    tags: ['t'],
    status: 'draft',
  });
}

describe('SOP CRUD', () => {
  it('upsertSop 新建后 listSops 可查到', async () => {
    const sop = await newSop('SOP-A');
    const list = await useSopStore.getState().listSops();
    expect(list.find((s) => s.id === sop.id)).toBeTruthy();
  });

  it('upsertSop 带 id 更新时 version 自增', async () => {
    const sop = await newSop('SOP-B');
    const updated = await useSopStore.getState().upsertSop({
      id: sop.id,
      title: 'SOP-B2',
      content: 'c2',
      tags: [],
      status: 'review',
    });
    expect(updated.version).toBe(sop.version + 1);
    expect(updated.title).toBe('SOP-B2');
  });

  it('deleteSop 后查不到，且级联删除 sopLinks', async () => {
    const a = await newSop('SOP-C');
    const b = await newSop('SOP-D');
    await createCustomPack('行业X', 'custom-x', 'desc', []);
    await useSopStore.getState().linkIndustry(a.id, 'custom-x');

    await useSopStore.getState().deleteSop(a.id);

    const list = await useSopStore.getState().listSops();
    expect(list.find((s) => s.id === a.id)).toBeFalsy();
    expect(list.find((s) => s.id === b.id)).toBeTruthy();
    // 级联：a 的关联边应被删除
    const links = await useSopStore.getState().listLinks(a.id);
    expect(links.length).toBe(0);
  });

  it('deleteSop 在存在未结束项目引用时抛出错误并阻止删除', async () => {
    const a = await newSop('SOP-Active');
    mockStorage.listProjects.mockResolvedValueOnce([
      {
        projectId: 'proj-1',
        name: '项目1',
        industryId: 'custom-x',
        boundSopId: a.id,
        status: 'in-progress',
      },
    ]);

    await expect(useSopStore.getState().deleteSop(a.id)).rejects.toThrow(/未结束项目/);

    const list = await useSopStore.getState().listSops();
    expect(list.find((s) => s.id === a.id)).toBeTruthy();
  });
});

describe('行业关联双向一致', () => {
  it('linkIndustry：SopDoc.industryIds / sopLinks / 自定义 IndustryPack.sopIds 三者同步', async () => {
    await createCustomPack('行业Y', 'custom-y', 'desc', []);
    const sop = await newSop('SOP-E');

    await useSopStore.getState().linkIndustry(sop.id, 'custom-y');

    const got = await useSopStore.getState().getSop(sop.id);
    expect(got!.industryIds).toContain('custom-y');

    const links = await useSopStore.getState().listLinks(sop.id);
    expect(links.some((l) => l.industryId === 'custom-y')).toBe(true);

    // 行业侧同步（核心双向性）
    expect(getIndustrySopIds('custom-y')).toContain(sop.id);
  });

  it('unlinkIndustry 反向一致', async () => {
    await createCustomPack('行业Z', 'custom-z', 'desc', []);
    const sop = await newSop('SOP-F');

    await useSopStore.getState().linkIndustry(sop.id, 'custom-z');
    expect(getIndustrySopIds('custom-z')).toContain(sop.id);

    await useSopStore.getState().unlinkIndustry(sop.id, 'custom-z');

    const got = await useSopStore.getState().getSop(sop.id);
    expect(got!.industryIds).not.toContain('custom-z');
    expect((await useSopStore.getState().listLinks(sop.id)).some((l) => l.industryId === 'custom-z')).toBe(false);
    expect(getIndustrySopIds('custom-z')).not.toContain(sop.id);
  });

  it('listLinks(sopId) 与 listLinks(industryId) 互为反向投影', async () => {
    await createCustomPack('行业W', 'custom-w', 'desc', []);
    const s1 = await newSop('SOP-G1');
    const s2 = await newSop('SOP-G2');
    await useSopStore.getState().linkIndustry(s1.id, 'custom-w');
    await useSopStore.getState().linkIndustry(s2.id, 'custom-w');

    const bySop1 = await useSopStore.getState().listLinks(s1.id);
    const byInd = await useSopStore.getState().listLinks(undefined, 'custom-w');

    // 每条从 sop 侧查到的边，都能在 industry 侧查到（同 id）
    for (const l of bySop1) {
      expect(byInd.some((x) => x.id === l.id)).toBe(true);
    }
    expect(byInd.length).toBe(2);
    expect(bySop1.every((l) => l.industryId === 'custom-w')).toBe(true);
  });

  it('内置行业包关联可读写（v1.2.0 决策 #7：放开内置包写）', async () => {
    const sop = await newSop('SOP-H');

    const before = getIndustrySopIds('medical'); // 种子未注入时为 []
    expect(before).toEqual([]);
    await useSopStore.getState().linkIndustry(sop.id, 'medical');
    const after = getIndustrySopIds('medical');

    expect(after).toContain(sop.id); // 内置包 sopId 现可被写入
    const got = await useSopStore.getState().getSop(sop.id);
    expect(got!.industryIds).toContain('medical'); // SOP 侧记录
    const links = await useSopStore.getState().listLinks(sop.id);
    expect(links.some((l) => l.industryId === 'medical')).toBe(true); // 边存在

    // 取消关联后回到无关联
    await useSopStore.getState().unlinkIndustry(sop.id, 'medical');
    expect(getIndustrySopIds('medical')).toEqual([]);
    const got2 = await useSopStore.getState().getSop(sop.id);
    expect(got2!.industryIds).not.toContain('medical');
  });
});
