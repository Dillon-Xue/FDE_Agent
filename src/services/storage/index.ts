// ============================================================================
// 存储服务工厂：根据运行环境选择 Dexie(IndexedDB, dev) / Sqlite(prod)。
// P0 阶段默认 Dexie，浏览器直接跑；Electron prod 由 fdeApi 桥接 SQLite（T05）。
// ============================================================================

import type { StorageService } from './StorageService';
import { DexieAdapter } from './DexieAdapter';

/**
 * 当前激活的存储实现。
 * dev（Vite / 浏览器）：DexieAdapter。
 * prod（Electron 主进程）：应在 window.fdeApi 就绪后切换为经桥接的 SQLite 实现。
 */
export const storage: StorageService = new DexieAdapter();

export { DexieAdapter } from './DexieAdapter';
export { SqliteAdapter } from './SqliteAdapter';
export type { StorageService } from './StorageService';
