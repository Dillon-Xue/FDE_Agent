// ============================================================================
// 模板状态仓库（zustand，v1.1.0，模板管理）
// 维护 userTemplates（用户自定义模板覆盖）；内置 17 模板只读，永不修改。
// 底层数据落在 StorageService(Dexie/IndexedDB)。
// ============================================================================

import { create } from 'zustand';
import type { UserTemplate } from '../types/template';
import { storage } from '../services/storage';

interface TemplateState {
  userTemplates: UserTemplate[];
  loaded: boolean;

  /** 启动时从存储加载全部用户模板覆盖。 */
  hydrate: () => Promise<void>;
  /** 重新加载（内部刷新）。 */
  refresh: () => Promise<void>;
  /** 保存用户模板覆盖（新增或更新）。 */
  saveUserTemplate: (t: UserTemplate) => Promise<void>;
  /** 删除用户模板覆盖（还原为内置）。 */
  deleteUserTemplate: (templateId: string) => Promise<void>;
  /** 取单个用户模板覆盖（异步）。 */
  getUserTemplate: (templateId: string) => Promise<UserTemplate | undefined>;
  /** 还原全部（清空 userTemplates）。 */
  resetAll: () => Promise<void>;
}

export const useTemplateStore = create<TemplateState>((set, get) => ({
  userTemplates: [],
  loaded: false,

  hydrate: async () => {
    const list = await storage.listUserTemplates();
    set({ userTemplates: list, loaded: true });
  },

  refresh: async () => {
    const list = await storage.listUserTemplates();
    set({ userTemplates: list });
  },

  saveUserTemplate: async (t) => {
    await storage.saveUserTemplate(t);
    await get().refresh();
  },

  deleteUserTemplate: async (templateId) => {
    await storage.deleteUserTemplate(templateId);
    await get().refresh();
  },

  getUserTemplate: (templateId) => storage.getUserTemplate(templateId),

  resetAll: async () => {
    const list = get().userTemplates;
    for (const t of list) await storage.deleteUserTemplate(t.templateId);
    set({ userTemplates: [] });
  },
}));
