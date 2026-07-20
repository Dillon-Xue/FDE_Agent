// ============================================================================
// 路由表（T01）—— 全路由路径 + 导航项（interaction-spec §一）
// 集中管理路径与导航，避免各页面硬编码重复字符串。
// ============================================================================

import React from 'react';
import DashboardIcon from '@mui/icons-material/Dashboard';
import AddIcon from '@mui/icons-material/Add';
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks';
import CategoryIcon from '@mui/icons-material/Category';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import SettingsIcon from '@mui/icons-material/Settings';

/** 全应用路径构造器。 */
export const routes = {
  dashboard: '/dashboard',
  newProject: '/projects/new',
  project: (id: string): string => `/projects/${id}`,
  stage: (id: string, n: number): string => `/projects/${id}/stage/${n}`,
  doc: (id: string, docId: string): string => `/projects/${id}/doc/${docId}`,
  versions: (id: string): string => `/projects/${id}/versions`,
  common: (id: string): string => `/projects/${id}/common`,
  industryPacks: '/industry-packs',
  import: '/import',
  knowledge: '/knowledge',
  settings: '/settings',
};

/** 左侧导航项。 */
export interface NavItem {
  key: string;
  label: string;
  to: string;
  enabled: boolean;
  icon: React.ReactNode;
}

/** 导航项（占位路由 enabled=false，提示「后续迭代」）。 */
export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: '工作台', to: routes.dashboard, enabled: true, icon: <DashboardIcon /> },
  { key: 'new', label: '新建项目', to: routes.newProject, enabled: true, icon: <AddIcon /> },
  { key: 'knowledge', label: '知识库', to: routes.knowledge, enabled: false, icon: <LibraryBooksIcon /> },
  { key: 'industry', label: '行业', to: routes.industryPacks, enabled: true, icon: <CategoryIcon /> },
  { key: 'import', label: '导入', to: routes.import, enabled: false, icon: <UploadFileIcon /> },
  { key: 'settings', label: '设置', to: routes.settings, enabled: false, icon: <SettingsIcon /> },
];
