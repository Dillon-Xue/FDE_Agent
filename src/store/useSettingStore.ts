// ============================================================================
// 设置状态仓库（zustand）—— AI 模式 / 敏感行业映射 / 存储路径 等。
// 开发期默认云上 qwen；设置可覆盖（T05 设置页落地）。
// ============================================================================

import { create } from 'zustand';
import { storage } from '../services/storage';
import type { AiMode, IndustryId } from '../types';

interface SettingState {
  aiDefaultMode: AiMode;
  /** 各行业本地/云映射覆盖（不填则用默认）。 */
  sensitiveMap: Partial<Record<IndustryId, 'local' | 'cloud' | 'forced-local'>>;
  storagePath: string;
  loaded: boolean;
  hydrate: () => Promise<void>;
  setAiDefaultMode: (mode: AiMode) => Promise<void>;
  setSensitiveMap: (id: IndustryId, mode: 'local' | 'cloud' | 'forced-local') => Promise<void>;
  setStoragePath: (path: string) => Promise<void>;
}

export const useSettingStore = create<SettingState>((set, get) => ({
  aiDefaultMode: 'cloud',
  sensitiveMap: { medical: 'forced-local', finance: 'forced-local' },
  storagePath: '',
  loaded: false,

  hydrate: async () => {
    const mode = await storage.getSetting('aiDefaultMode');
    const path = await storage.getSetting('storagePath');
    const mapRaw = await storage.getSetting('sensitiveMap');
    let sensitiveMap = get().sensitiveMap;
    if (mapRaw) {
      try {
        sensitiveMap = { ...sensitiveMap, ...(JSON.parse(mapRaw) as Record<IndustryId, 'local' | 'cloud' | 'forced-local'>) };
      } catch {
        /* 忽略损坏配置 */
      }
    }
    set({
      aiDefaultMode: (mode as AiMode) ?? 'cloud',
      storagePath: path ?? '',
      sensitiveMap,
      loaded: true,
    });
  },

  setAiDefaultMode: async (mode) => {
    await storage.setSetting('aiDefaultMode', mode);
    set({ aiDefaultMode: mode });
  },

  setSensitiveMap: async (id, mode) => {
    const next = { ...get().sensitiveMap, [id]: mode };
    await storage.setSetting('sensitiveMap', JSON.stringify(next));
    set({ sensitiveMap: next });
  },

  setStoragePath: async (path) => {
    await storage.setSetting('storagePath', path);
    set({ storagePath: path });
  },
}));
