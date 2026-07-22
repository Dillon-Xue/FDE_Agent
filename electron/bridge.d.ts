// ============================================================================
// 渲染进程全局桥接类型声明（T05 完善；P0 占位）
// 与 electron/preload.ts 暴露的 window.fdeApi 结构保持一致。
// ============================================================================

export interface FdeStorageBridge {
  listProjects: () => Promise<unknown>;
  getProject: () => Promise<unknown>;
  saveProject: () => Promise<void>;
  listDocs: () => Promise<unknown>;
  getDoc: () => Promise<unknown>;
  saveDoc: () => Promise<void>;
}

export interface FdeApi {
  platform: string;
  storage: FdeStorageBridge;
  openFile: () => Promise<{ path: string; name: string } | null>;
  saveFile: (path: string, data: Uint8Array) => Promise<void>;
}

declare global {
  interface Window {
    fdeApi?: FdeApi;
  }
}

export {};
