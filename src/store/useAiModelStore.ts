// ============================================================================
// AI 模型状态仓库（zustand，v1.2.0，模块 D）
// 维护 AI 模型配置（云上 / 本地）；原型阶段 apiKey 明文落 IndexedDB。
// 底层数据落在 StorageService(Dexie/IndexedDB)。
// ============================================================================

import { create } from 'zustand';
import type { AiModel } from '../types';
import { storage } from '../services/storage';

interface AiModelState {
  aiModels: AiModel[];
  loaded: boolean;

  /** 启动时：首次为空则种入本地 + 云端两个模型，再加载全部。 */
  hydrate: () => Promise<void>;
  /** 重新加载（内部刷新）。 */
  refresh: () => Promise<void>;
  /** 取单个模型。 */
  getAiModel: (id: string) => Promise<AiModel | undefined>;
  /** 列出全部模型。 */
  listAiModels: () => Promise<AiModel[]>;
  /** 保存（新增或更新）模型。 */
  saveAiModel: (m: AiModel) => Promise<void>;
  /** 删除模型。 */
  deleteAiModel: (id: string) => Promise<void>;
}

export const useAiModelStore = create<AiModelState>((set, get) => ({
  aiModels: [],
  loaded: false,

  hydrate: async () => {
    await storage.ensureSeedAiModel();
    const aiModels = await storage.listAiModels();
    set({ aiModels, loaded: true });
  },

  refresh: async () => {
    const aiModels = await storage.listAiModels();
    set({ aiModels });
  },

  getAiModel: (id) => storage.getAiModel(id),

  listAiModels: () => storage.listAiModels(),

  saveAiModel: async (m) => {
    await storage.saveAiModel(m);
    await get().refresh();
  },

  deleteAiModel: async (id) => {
    await storage.deleteAiModel(id);
    await get().refresh();
  },
}));
