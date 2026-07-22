// ============================================================================
// 模板集状态仓库（zustand，v1.2.0，模块 B）
// 维护模板集（TemplateSet）；行业 1:1 关联。
// 底层数据落在 StorageService(Dexie/IndexedDB)。
// ============================================================================

import { create } from 'zustand';
import type { TemplateSet } from '../types';
import { storage } from '../services/storage';

interface TemplateSetState {
  templateSets: TemplateSet[];
  loaded: boolean;

  /** 启动时：首次为空则种入医疗模板集，再加载全部。 */
  hydrate: () => Promise<void>;
  /** 重新加载（内部刷新）。 */
  refresh: () => Promise<void>;
  /** 取单个模板集。 */
  getTemplateSet: (id: string) => Promise<TemplateSet | undefined>;
  /** 列出全部模板集。 */
  listTemplateSets: () => Promise<TemplateSet[]>;
  /** 保存（新增或更新）模板集。 */
  saveTemplateSet: (ts: TemplateSet) => Promise<void>;
  /** 删除模板集。 */
  deleteTemplateSet: (id: string) => Promise<void>;
}

export const useTemplateSetStore = create<TemplateSetState>((set, get) => ({
  templateSets: [],
  loaded: false,

  hydrate: async () => {
    await storage.ensureSeedTemplateSet();
    const templateSets = await storage.listTemplateSets();
    set({ templateSets, loaded: true });
  },

  refresh: async () => {
    const templateSets = await storage.listTemplateSets();
    set({ templateSets });
  },

  getTemplateSet: (id) => storage.getTemplateSet(id),

  listTemplateSets: () => storage.listTemplateSets(),

  saveTemplateSet: async (ts) => {
    await storage.saveTemplateSet(ts);
    await get().refresh();
  },

  deleteTemplateSet: async (id) => {
    await storage.deleteTemplateSet(id);
    await get().refresh();
  },
}));
