import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { ThemeProvider, CssBaseline } from '@mui/material';
import { App } from './App';
import { theme } from './theme';

/**
 * 应用入口。
 * - HashRouter：本地 file:// 直接打开或拷贝到别的机器也能路由（无需服务器 rewrite）。
 * - ThemeProvider：注入 design tokens（interaction-spec §6.2）。
 * - 本地优先状态仓库（AppStoreProvider）已内置于 App 中。
 */
ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <HashRouter>
        <App />
      </HashRouter>
    </ThemeProvider>
  </React.StrictMode>,
);
