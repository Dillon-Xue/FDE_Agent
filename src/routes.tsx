// ============================================================================
// 路由表（T01）—— 全路由路径 + 导航项（interaction-spec §一）
// 集中管理路径与导航，避免各页面硬编码重复字符串。
// v1.1.0：启用 /settings（模板管理）；/knowledge → /sop（SOP 模块）；移除 /import。
// ============================================================================

import React from 'react';
import DashboardIcon from '@mui/icons-material/Dashboard';
import AddIcon from '@mui/icons-material/Add';
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks';
import CategoryIcon from '@mui/icons-material/Category';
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
  sop: '/sop',
  sopNew: '/sop/new',
  sopDetail: (id: string): string => `/sop/${id}`,
  sopEdit: (id: string): string => `/sop/${id}/edit`,
  settings: '/settings',
  settingsTemplates: '/settings/templates',
  settingsTemplateEdit: (id: string): string => `/settings/templates/${id}/edit`,
  settingsAiModels: '/settings/ai-models',
  settingsTemplateReplace: (id: string): string => `/settings/templates/${id}/replace`,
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
  { key: 'sop', label: 'SOP', to: routes.sop, enabled: true, icon: <LibraryBooksIcon /> },
  { key: 'industry', label: '行业', to: routes.industryPacks, enabled: true, icon: <CategoryIcon /> },
  { key: 'settings', label: '设置', to: routes.settings, enabled: true, icon: <SettingsIcon /> },
];
