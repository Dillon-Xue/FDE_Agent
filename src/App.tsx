// ============================================================================
// FDE Agent v2 —— 全局壳 + 路由（T01 / T03 / T04 / T05）
// 路由：/dashboard · /projects/new · /projects/:id · /projects/:id/stage/:n
//       · /projects/:id/doc/:docId · /projects/:id/versions
//       · /industry-packs · /settings（模板管理）· /sop（SOP 模块）
// 删除了 /import 注册与导航「导入」项（向导内 ImportDropzone 保留）。
// ============================================================================

import React, { useEffect } from 'react';
import {
  Box,
  AppBar,
  Toolbar,
  Typography,
  Tooltip,
} from '@mui/material';
import { Routes, Route, Navigate, Outlet, useNavigate, useLocation, Link } from 'react-router-dom';
import { useProjectStore } from './store/useProjectStore';
import { useIndustryStore } from './store/useIndustryStore';
import { useSopStore } from './store/useSopStore';
import { useTemplateStore } from './store/useTemplateStore';
import { useTemplateSetStore } from './store/useTemplateSetStore';
import { useAiModelStore } from './store/useAiModelStore';
import { routes, NAV_ITEMS } from './routes';
import { DashboardPage } from './pages/DashboardPage';
import { NewProjectWizard } from './pages/NewProjectWizard/Wizard';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { StageCardPage } from './pages/StageCardPage';
import { CommonContentPage } from './pages/CommonContentPage';
import { DocEditorPage } from './pages/DocEditorPage';
import { RequirementVersionsPage } from './pages/RequirementVersionsPage';
import { IndustryPacksPage } from './pages/IndustryPacksPage';
import { SettingsLayout } from './pages/Settings/SettingsLayout';
import { TemplateManagerPage } from './pages/Settings/TemplateManagerPage';
import { TemplateEditorPage } from './pages/Settings/TemplateEditorPage';
import { TemplateReplacePage } from './pages/Settings/TemplateReplacePage';
import { AiModelManagerPage } from './pages/Settings/AiModelManagerPage';
import { SopListPage } from './pages/Sop/SopListPage';
import { SopDetailPage } from './pages/Sop/SopDetailPage';
import { SopEditPage } from './pages/Sop/SopEditPage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { AiModeChip } from './components/common';
import type { AiMode } from './types';
import { createDemoProject, generateProjectDocs } from './data/planGenerator';

// ============================================================================
// 全局壳：左侧导航 Rail + 顶部条 TopBar + 内容区
// ============================================================================

function Rail() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <Box
      sx={{
        width: 76,
        flexShrink: 0,
        borderRight: '1px solid #E2E8F0',
        background: '#FFFFFF',
        display: 'flex',
        flexDirection: 'column',
        py: 2,
        gap: 0.5,
      }}
    >
      {NAV_ITEMS.map((it) => {
        const active = it.enabled && location.pathname.startsWith(it.to);
        return (
          <Tooltip key={it.key} title={it.enabled ? it.label : `${it.label}（后续迭代）`} placement="right">
            <Box
              onClick={() => {
                if (it.enabled) navigate(it.to);
              }}
              sx={{
                mx: 'auto',
                width: 60,
                py: 1.5,
                borderRadius: 2,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 0.5,
                cursor: it.enabled ? 'pointer' : 'default',
                opacity: it.enabled ? 1 : 0.4,
                background: active ? '#EFF6FF' : 'transparent',
                color: active ? '#2563EB' : '#64748B',
                '&:hover': { background: it.enabled ? '#F1F5F9' : 'transparent' },
              }}
            >
              {it.icon}
              <Typography variant="caption" sx={{ fontSize: 11 }}>
                {it.label}
              </Typography>
            </Box>
          </Tooltip>
        );
      })}
    </Box>
  );
}

function TopBar() {
  const location = useLocation();
  const projects = useProjectStore((s) => s.projects);
  const match = location.pathname.match(/\/projects\/([^/]+)/);
  const project = match ? projects.find((p) => p.projectId === match[1]) : undefined;
  const mode: AiMode = project ? project.aiMode : 'local';
  return (
    <AppBar
      position="static"
      color="inherit"
      elevation={0}
      sx={{ borderBottom: '1px solid #E2E8F0', background: '#FFFFFF' }}
    >
      <Toolbar sx={{ gap: 1.5 }}>
        <Typography variant="h6" sx={{ color: '#0F172A' }}>
          FDE Agent
        </Typography>
        <Box sx={{ flex: 1 }} />
        <Typography variant="body2" sx={{ color: '#94A3B8', fontSize: 13, mr: 1 }}>
          v1.1.0
        </Typography>
        {project && <AiModeChip mode={mode} />}
      </Toolbar>
    </AppBar>
  );
}

function Layout() {
  useEffect(() => {
    const s = useProjectStore.getState();
    if (!s.loaded) {
      // 首次启动：加载本地库；若为空则种入医疗示例项目，保证开箱可演示。
      s.hydrate().then(() => {
        const st = useProjectStore.getState();
        if (st.projects.length === 0) {
          const demo = createDemoProject();
          generateProjectDocs(demo, []).then((docs) => st.addProject(demo, docs));
        }
      });
    }
    // 加载自定义行业包与资料缓存（内部先 ensureSeedIndustryAssoc 再合并覆盖）。
    useIndustryStore.getState().hydrate();
    // v1.1.0：加载 SOP 与用户模板覆盖缓存。
    useSopStore.getState().hydrate();
    useTemplateStore.getState().hydrate();
    // v1.2.0：加载模板集与 AI 模型缓存（含种子）。
    useTemplateSetStore.getState().hydrate();
    useAiModelStore.getState().hydrate();
  }, []);
  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', background: '#F8FAFC' }}>
      <Rail />
      <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <TopBar />
        <Box
          component="main"
          sx={{ flex: 1, p: { xs: 2, md: 3 }, maxWidth: 1280, width: '100%', mx: 'auto' }}
        >
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}

// ============================================================================
// 路由出口
// ============================================================================

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Navigate to={routes.dashboard} replace />} />
        <Route path={routes.dashboard} element={<DashboardPage />} />
        <Route path={routes.newProject} element={<NewProjectWizard />} />
        <Route path="/projects/:id" element={<ProjectDetailPage />} />
        <Route path="/projects/:id/stage/:n" element={<StageCardPage />} />
        <Route path="/projects/:id/common" element={<CommonContentPage />} />
        <Route path="/projects/:id/doc/:docId" element={<DocEditorPage />} />
        <Route
          path="/projects/:id/versions"
          element={<RequirementVersionsPage />}
        />
        <Route path={routes.industryPacks} element={<IndustryPacksPage />} />

        {/* v1.1.0：SOP 模块 */}
        <Route path={routes.sop} element={<SopListPage />} />
        <Route path={routes.sopNew} element={<SopEditPage />} />
        <Route path="/sop/:id/edit" element={<SopEditPage />} />
        <Route path="/sop/:id" element={<SopDetailPage />} />

        {/* v1.1.0：设置（模板管理） */}
        <Route path={routes.settings} element={<SettingsLayout />}>
          <Route index element={<Navigate to={routes.settingsTemplates} replace />} />
          <Route path="templates" element={<TemplateManagerPage />} />
          <Route path="templates/:id/edit" element={<TemplateEditorPage />} />
          <Route path="templates/:id/replace" element={<TemplateReplacePage />} />
          {/* v1.2.0，模块 D：AI 模型配置 */}
          <Route path="ai-models" element={<AiModelManagerPage />} />
        </Route>

        <Route path="*" element={<Navigate to={routes.dashboard} replace />} />
      </Route>
    </Routes>
  );
}
