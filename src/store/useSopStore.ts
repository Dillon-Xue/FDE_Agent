// ============================================================================
// SOP 状态仓库（zustand，v1.1.0）
// 维护 SOP 文档 / 分类 / 行业关联 / 版本；双向同步 IndustryPack.sopIds 与 sopLinks。
// 底层数据落在 StorageService(Dexie/IndexedDB)。
// ============================================================================

import { create } from 'zustand';
import type {
  SopDoc,
  SopFilter,
  SopCategory,
  SopIndustryLink,
  SopVersion,
  SopStatus,
} from '../types/sop';
import { storage } from '../services/storage';
import { getIndustrySopIds, setIndustrySopIds } from '../data/industryPacks';

function nowIso(): string {
  return new Date().toISOString();
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function addUnique(arr: string[], v: string): string[] {
  return Array.from(new Set([...arr, v]));
}

/** upsert 入参。 */
export interface UpsertSopInput {
  id?: string;
  title: string;
  categoryId?: string;
  content: string;
  tags: string[];
  status: SopStatus;
  favorite?: boolean;
  industryIds?: string[];
  source?: SopDoc['source'];
}

interface SopState {
  sops: SopDoc[];
  categories: SopCategory[];
  loaded: boolean;

  /** 启动时：首次为空则种入 7 条种子 SOP，再加载全部。 */
  hydrate: () => Promise<void>;
  /** 重新拉取（内部刷新）。 */
  refresh: () => Promise<void>;
  listSops: (filter?: SopFilter) => Promise<SopDoc[]>;
  getSop: (id: string) => Promise<SopDoc | undefined>;
  /** 新建 / 更新（自动维护 version 与版本快照）。 */
  upsertSop: (input: UpsertSopInput) => Promise<SopDoc>;
  deleteSop: (id: string) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;

  saveCategory: (c: SopCategory) => Promise<void>;
  listCategories: () => Promise<SopCategory[]>;

  /** 关联行业（SOP 侧：新增/移除一条边，同步两端）。 */
  linkIndustry: (sopId: string, industryId: string) => Promise<void>;
  unlinkIndustry: (sopId: string, industryId: string) => Promise<void>;
  /** 批量设置某行业关联的 SOP（行业侧：覆盖式写入，同步两端）。 */
  setIndustrySopLinks: (industryId: string, sopIds: string[]) => Promise<void>;
  listLinks: (sopId?: string, industryId?: string) => Promise<SopIndustryLink[]>;

  saveVersion: (v: SopVersion) => Promise<void>;
  listVersions: (sopId: string) => Promise<SopVersion[]>;
}

export const useSopStore = create<SopState>((set, get) => ({
  sops: [],
  categories: [],
  loaded: false,

  hydrate: async () => {
    await storage.ensureSeedSop();
    const sops = await storage.listSops();
    const categories = await storage.listSopCategories();
    set({ sops, categories, loaded: true });
  },

  refresh: async () => {
    const sops = await storage.listSops();
    const categories = await storage.listSopCategories();
    set({ sops, categories });
  },

  listSops: (filter) => storage.listSops(filter),
  getSop: (id) => storage.getSop(id),

  upsertSop: async (input) => {
    const now = nowIso();
    if (input.id) {
      const prev = await storage.getSop(input.id);
      const base: SopDoc = prev ?? {
        id: input.id,
        title: input.title,
        content: input.content,
        tags: input.tags,
        status: input.status,
        favorite: false,
        industryIds: [],
        source: input.source ?? 'user',
        version: 0,
        createdAt: now,
        updatedAt: now,
      };
      // 历史快照（保存上一版）
      if (prev) {
        await storage.saveSopVersion({
          id: uid('ver'),
          sopId: prev.id,
          title: prev.title,
          content: prev.content,
          version: prev.version,
          updatedAt: prev.updatedAt,
        });
      }
      const next: SopDoc = {
        ...base,
        title: input.title,
        categoryId: input.categoryId,
        content: input.content,
        tags: input.tags,
        status: input.status,
        favorite: input.favorite ?? prev?.favorite ?? false,
        industryIds: input.industryIds ?? prev?.industryIds ?? [],
        source: input.source ?? prev?.source ?? 'user',
        version: (prev?.version ?? 0) + 1,
        updatedAt: now,
      };
      await storage.saveSop(next);
      await get().refresh();
      return next;
    }
    const id = `sop-${uid('u')}`;
    const next: SopDoc = {
      id,
      title: input.title,
      categoryId: input.categoryId,
      content: input.content,
      tags: input.tags,
      status: input.status,
      favorite: input.favorite ?? false,
      industryIds: input.industryIds ?? [],
      source: input.source ?? 'user',
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    await storage.saveSop(next);
    await get().refresh();
    return next;
  },

  deleteSop: async (id) => {
    await storage.deleteSop(id);
    await get().refresh();
  },

  toggleFavorite: async (id) => {
    const sop = await storage.getSop(id);
    if (!sop) return;
    await storage.saveSop({ ...sop, favorite: !sop.favorite, updatedAt: nowIso() });
    await get().refresh();
  },

  saveCategory: async (c) => {
    await storage.saveSopCategory(c);
    await get().refresh();
  },

  listCategories: () => storage.listSopCategories(),

  linkIndustry: async (sopId, industryId) => {
    const links = await storage.listSopLinks(sopId);
    if (!links.some((l) => l.industryId === industryId)) {
      await storage.saveSopLink({
        id: `link-${sopId}-${industryId}`,
        sopId,
        industryId,
        createdAt: nowIso(),
      });
    }
    const sop = await storage.getSop(sopId);
    if (sop && !sop.industryIds.includes(industryId)) {
      await storage.saveSop({ ...sop, industryIds: [...sop.industryIds, industryId] });
    }
    await setIndustrySopIds(industryId, addUnique(await getIndustrySopIds(industryId), sopId));
    await get().refresh();
  },

  unlinkIndustry: async (sopId, industryId) => {
    const links = await storage.listSopLinks(sopId);
    const hit = links.find((l) => l.industryId === industryId);
    if (hit) await storage.deleteSopLink(hit.id);
    const sop = await storage.getSop(sopId);
    if (sop && sop.industryIds.includes(industryId)) {
      await storage.saveSop({ ...sop, industryIds: sop.industryIds.filter((x) => x !== industryId) });
    }
    await setIndustrySopIds(
      industryId,
      (await getIndustrySopIds(industryId)).filter((x) => x !== sopId),
    );
    await get().refresh();
  },

  setIndustrySopLinks: async (industryId, sopIds) => {
    const existing = await storage.listSopLinks(undefined, industryId);
    const existingSopIds = new Set(existing.map((l) => l.sopId));
    const target = new Set(sopIds);

    // 新增关联
    for (const sid of sopIds) {
      if (!existingSopIds.has(sid)) {
        await storage.saveSopLink({
          id: `link-${sid}-${industryId}`,
          sopId: sid,
          industryId,
          createdAt: nowIso(),
        });
        const sop = await storage.getSop(sid);
        if (sop && !sop.industryIds.includes(industryId)) {
          await storage.saveSop({ ...sop, industryIds: [...sop.industryIds, industryId] });
        }
      }
    }
    // 移除不再关联的边，并同步 SOP.industryIds
    for (const l of existing) {
      if (!target.has(l.sopId)) {
        await storage.deleteSopLink(l.id);
        const sop = await storage.getSop(l.sopId);
        if (sop) {
          await storage.saveSop({ ...sop, industryIds: sop.industryIds.filter((x) => x !== industryId) });
        }
      }
    }
    await setIndustrySopIds(industryId, sopIds);
    await get().refresh();
  },

  listLinks: (sopId?, industryId?) => storage.listSopLinks(sopId, industryId),

  saveVersion: (v) => storage.saveSopVersion(v),
  listVersions: (sopId) => storage.listSopVersions(sopId),
}));
