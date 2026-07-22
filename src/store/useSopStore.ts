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
import { getIndustryPack } from '../data/industryPacks';
import { setAssoc } from '../services/industryAssocService';

function nowIso(): string {
  return new Date().toISOString();
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** upsert 入参。 */
export interface UpsertSopInput {
  id?: string;
  title: string;
  categoryId?: string;
  content: string;
  tags?: string[];
  status?: SopStatus;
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
        tags: input.tags ?? [],
        status: input.status ?? 'draft',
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
        tags: input.tags ?? prev?.tags ?? [],
        status: input.status ?? prev?.status ?? 'draft',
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
      tags: input.tags ?? [],
      status: input.status ?? 'draft',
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
    // v1.2.0：删除 SOP 前检查是否存在引用它的未结束项目。
    const projects = await storage.listProjects();
    const active = projects.filter((p) => p.boundSopId === id && p.status !== 'completed');
    if (active.length > 0) {
      throw new Error(
        `该 SOP 已被 ${active.length} 个未结束项目引用，无法删除。请先将相关项目归档或删除。`,
      );
    }

    // 先取消所有行业关联，再删除 SOP 本体与关联边。
    const links = await storage.listSopLinks(id);
    for (const link of links) {
      await get().unlinkIndustry(id, link.industryId);
    }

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
    // 行业 → SOP 为 1:1（内置/自定义均可写）；setAssoc 双写 SOP.industryIds。
    await setAssoc(industryId, { sopId });
    await get().refresh();
  },

  unlinkIndustry: async (sopId, industryId) => {
    const links = await storage.listSopLinks(sopId);
    const hit = links.find((l) => l.industryId === industryId);
    if (hit) await storage.deleteSopLink(hit.id);
    // 该行业当前正关联此 SOP 时，取消其 1:1 关联（双写移除 SOP.industryIds）。
    const pack = getIndustryPack(industryId);
    if (pack.sopId === sopId) {
      await setAssoc(industryId, { sopId: undefined });
    }
    // 兜底：确保 SOP.industryIds 不含本行业（setAssoc 反向同步已处理）。
    const sop = await storage.getSop(sopId);
    if (sop && sop.industryIds.includes(industryId)) {
      await storage.saveSop({ ...sop, industryIds: sop.industryIds.filter((x) => x !== industryId) });
    }
    await get().refresh();
  },

  setIndustrySopLinks: async (industryId, sopIds) => {
    // v1.2.0：行业 → SOP 为 1:1，取数组末位作为唯一关联（空数组=取消关联）。
    const sopId = sopIds.length > 0 ? sopIds[sopIds.length - 1] : undefined;
    await setAssoc(industryId, { sopId });
    await get().refresh();
  },

  listLinks: (sopId?, industryId?) => storage.listSopLinks(sopId, industryId),

  saveVersion: (v) => storage.saveSopVersion(v),
  listVersions: (sopId) => storage.listSopVersions(sopId),
}));
