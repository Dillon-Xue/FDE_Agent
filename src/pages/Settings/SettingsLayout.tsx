// ============================================================================
// SettingsLayout —— 设置页二级导航布局（v1.1.0，模板管理）
// 左侧子导航（模板管理 / 后续扩展项占位），右侧 Outlet 渲染具体设置页。
// ============================================================================

import React from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Box, Paper, List, ListItemButton, ListItemText, Typography, Divider } from '@mui/material';
import TuneIcon from '@mui/icons-material/Tune';
import DescriptionIcon from '@mui/icons-material/Description';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import { routes } from '../../routes';

/** 设置子导航项。 */
const SUB_ITEMS = [
  { key: 'templates', label: '模板管理', to: routes.settingsTemplates, icon: <DescriptionIcon fontSize="small" /> },
  { key: 'aiModels', label: 'AI 模型', to: routes.settingsAiModels, icon: <SmartToyIcon fontSize="small" /> },
];

/** 设置页布局（左侧二级导航 + 右侧内容）。 */
export function SettingsLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <Box sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
      <Paper variant="outlined" sx={{ width: 200, flexShrink: 0, p: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, py: 1 }}>
          <TuneIcon fontSize="small" color="action" />
          <Typography variant="subtitle2">设置</Typography>
        </Box>
        <Divider />
        <List dense sx={{ mt: 0.5 }}>
          {SUB_ITEMS.map((it) => {
            const active = location.pathname.startsWith(it.to);
            return (
              <ListItemButton
                key={it.key}
                selected={active}
                onClick={() => navigate(it.to)}
                sx={{ borderRadius: 1 }}
              >
                {it.icon}
                <ListItemText primary={it.label} primaryTypographyProps={{ fontSize: 14 }} sx={{ ml: 1 }} />
              </ListItemButton>
            );
          })}
        </List>
      </Paper>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Outlet />
      </Box>
    </Box>
  );
}
