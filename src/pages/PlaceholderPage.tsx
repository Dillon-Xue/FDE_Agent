// ============================================================================
// 通用占位页（后续迭代页面：行业包 / 导入 / 知识库 / 设置 / 需求版本）。
// P0 仅做路由占位，保证导航可达且不报错（interaction-spec §一）。
// ============================================================================

import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Box, Typography, Button, Paper } from '@mui/material';
import { routes } from '../routes';

/** 通用占位页。 */
export function PlaceholderPage({ title, note }: { title: string; note: string }) {
  const { id } = useParams();
  const navigate = useNavigate();
  return (
    <Paper sx={{ p: 4, textAlign: 'center' }}>
      <Typography variant="h6" gutterBottom>
        {title}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 560, mx: 'auto' }}>
        {note}
      </Typography>
      <Box sx={{ mt: 3, display: 'flex', gap: 1, justifyContent: 'center', flexWrap: 'wrap' }}>
        <Button variant="outlined" onClick={() => navigate(routes.dashboard)}>
          返回工作台
        </Button>
        {id && (
          <Button variant="contained" onClick={() => navigate(routes.project(id))}>
            返回项目
          </Button>
        )}
      </Box>
    </Paper>
  );
}
