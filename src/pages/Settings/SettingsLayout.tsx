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
    <Box sx={{ display: 'flex', gap: 3, alignItems: 'flex-start', height: '100%' }}>
      <Paper
        elevation={0}
        variant="outlined"
        sx={{
          width: 220,
          flexShrink: 0,
          borderRadius: 2,
          overflow: 'hidden',
          bgcolor: 'background.paper',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 2 }}>
          <Box
            sx={{
              width: 32,
              height: 32,
              borderRadius: 1,
              bgcolor: 'action.selected',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <TuneIcon fontSize="small" color="primary" />
          </Box>
          <Typography variant="subtitle1" fontWeight={700}>
            设置
          </Typography>
        </Box>
        <Divider />
        <List dense sx={{ p: 1 }}>
          {SUB_ITEMS.map((it) => {
            const active = location.pathname.startsWith(it.to);
            return (
              <ListItemButton
                key={it.key}
                selected={active}
                onClick={() => navigate(it.to)}
                sx={{
                  borderRadius: 1.5,
                  mb: 0.5,
                  px: 1.5,
                  py: 1,
                  color: active ? 'primary.main' : 'text.primary',
                  bgcolor: active ? 'primary.50' : 'transparent',
                  '&:hover': { bgcolor: active ? 'primary.100' : 'action.hover' },
                  '&.Mui-selected': { bgcolor: 'primary.50' },
                  '&.Mui-selected:hover': { bgcolor: 'primary.100' },
                }}
              >
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 28,
                    height: 28,
                    borderRadius: 1,
                    mr: 1.5,
                    color: active ? 'primary.main' : 'text.secondary',
                    bgcolor: active ? 'background.paper' : 'action.hover',
                  }}
                >
                  {it.icon}
                </Box>
                <ListItemText
                  primary={it.label}
                  primaryTypographyProps={{ fontSize: 14, fontWeight: active ? 600 : 400 }}
                />
              </ListItemButton>
            );
          })}
        </List>
      </Paper>
      <Box sx={{ flex: 1, minWidth: 0, pt: 0.5 }}>
        <Outlet />
      </Box>
    </Box>
  );
}
