// ============================================================================
// Electron 预加载脚本（T05 完善；P0 占位壳）
// 向渲染进程暴露 window.fdeApi；具体实现经由 contextBridge 调用主进程 IPC。
// 当前方法均抛 notImplemented，待 T05 接入 SQLite / 文件系统后补全。
// ============================================================================

import { contextBridge, ipcRenderer } from 'electron';

const notImplemented = (name: string): never => {
  throw new Error(`${name} 将在 T05 实现`);
};

const fdeApi = {
  platform: process.platform,
  storage: {
    listProjects: () => Promise.reject(notImplemented('storage.listProjects')),
    getProject: () => Promise.reject(notImplemented('storage.getProject')),
    saveProject: () => Promise.reject(notImplemented('storage.saveProject')),
    listDocs: () => Promise.reject(notImplemented('storage.listDocs')),
    getDoc: () => Promise.reject(notImplemented('storage.getDoc')),
    saveDoc: () => Promise.reject(notImplemented('storage.saveDoc')),
  },
  openFile: () => Promise.reject(notImplemented('openFile')),
  saveFile: () => Promise.reject(notImplemented('saveFile')),
};

contextBridge.exposeInMainWorld('fdeApi', fdeApi);
