// ============================================================================
// 行业包状态仓库（zustand）—— 自定义行业包 + 行业资料的 UI 状态协调。
// 底层数据在 industryPacks/index.ts 维护的内存缓存 + IndexedDB；
// 本 store 仅负责触发 hydrate 与变更后的版本自增，驱动卡片列表重渲染。
// ============================================================================

import { create } from 'zustand';
import type { IndustryId, IndustryPack, PackMaterial } from '../types';
import {
  hydrateIndustryCache,
  createCustomPack,
  addPackMaterials,
  updatePackMaterial,
  deletePackMaterial,
} from '../data/industryPacks';
import { storage } from '../services/storage';

interface IndustryState {
  hydrated: boolean;
  /** 自增版本：任何行业包/资料变更后 +1，供列表组件订阅强制刷新。 */
  version: number;

  hydrate: () => Promise<void>;
  createCustomPack: (name: string, id: string, description: string, files: File[]) => Promise<IndustryPack>;
  addPackMaterials: (industryId: IndustryId, files: File[]) => Promise<PackMaterial[]>;
  updatePackMaterial: (id: string, patch: Partial<Pick<PackMaterial, 'description' | 'tags'>>) => Promise<void>;
  deletePackMaterial: (id: string) => Promise<void>;
  /** 三外键关联变更后触发行业卡片重渲染（不重新 hydrate，仅自增版本）。 */
  bump: () => void;
}

export const useIndustryStore = create<IndustryState>((set, get) => ({
  hydrated: false,
  version: 0,

  hydrate: async () => {
    if (get().hydrated) return;
    // 先写入医疗/通用种子关联覆盖（幂等），再加载行业缓存（含 override 合并）。
    await storage.ensureSeedIndustryAssoc();
    await hydrateIndustryCache();
    set((s) => ({ hydrated: true, version: s.version + 1 }));
  },

  createCustomPack: async (name, id, description, files) => {
    const pack = await createCustomPack(name, id, description, files);
    set((s) => ({ version: s.version + 1 }));
    return pack;
  },

  addPackMaterials: async (industryId, files) => {
    const created = await addPackMaterials(industryId, files);
    set((s) => ({ version: s.version + 1 }));
    return created;
  },

  updatePackMaterial: async (id, patch) => {
    await updatePackMaterial(id, patch);
    set((s) => ({ version: s.version + 1 }));
  },

  deletePackMaterial: async (id) => {
    await deletePackMaterial(id);
    set((s) => ({ version: s.version + 1 }));
  },

  bump: () => {
    set((s) => ({ version: s.version + 1 }));
  },
}));
