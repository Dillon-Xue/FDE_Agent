// ============================================================================
// Electron 主进程（T05 完善；P0 仅占位壳）
// dev 下加载 Vite dev server；prod 下加载打包后的 dist/index.html。
// 具体 window.fdeApi 桥接（存储 / 文件 / 系统能力）在 T05 落地。
// 注：本文件位于 src 之外，不进入应用 tsc 构建（仅 Electron 打包时编译）。
// ============================================================================

import { app, BrowserWindow } from 'electron';
import { join } from 'node:path';

const isDev = !app.isPackaged;

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 1024,
    minHeight: 720,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (isDev) {
    void win.loadURL(process.env['VITE_DEV_SERVER_URL'] ?? 'http://localhost:5173');
    win.webContents.openDevTools({ mode: 'detach' });
  } else {
    void win.loadFile(join(__dirname, '../dist/index.html'));
  }
}

void app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
