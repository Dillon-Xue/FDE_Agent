// ============================================================================
// ContractReport —— 模板替换契约校验结果展示（v1.1.0，模板管理）
// 列出全部 ContractIssue：error=阻断（红）/ warn=告警（黄），含修复建议。
// ============================================================================

import React from 'react';
import { Box, Typography, Paper, Chip, List, ListItem, ListItemIcon, ListItemText, Alert } from '@mui/material';
import ErrorIcon from '@mui/icons-material/Error';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import type { ContractIssue } from '../../types/template';

/** 契约校验报告。 */
export function ContractReport({ issues, ok }: { issues: ContractIssue[]; ok: boolean }) {
  if (issues.length === 0) {
    return (
      <Alert severity="success" icon={<CheckCircleIcon />}>
        契约校验通过，可以替换模板。
      </Alert>
    );
  }
  const errors = issues.filter((i) => i.level === 'error');
  const warns = issues.filter((i) => i.level === 'warn');
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
        <Chip
          size="small"
          label={ok ? '通过（含告警）' : '未通过'}
          color={ok ? 'warning' : 'error'}
        />
        <Typography variant="subtitle2">
          校验项：{errors.length} 个阻断 · {warns.length} 个告警
        </Typography>
      </Box>
      <List dense disablePadding>
        {issues.map((it, idx) => (
          <ListItem key={idx} alignItems="flex-start" disableGutters>
            <ListItemIcon sx={{ minWidth: 32, mt: 0.5 }}>
              {it.level === 'error' ? (
                <ErrorIcon fontSize="small" color="error" />
              ) : (
                <WarningAmberIcon fontSize="small" color="warning" />
              )}
            </ListItemIcon>
            <ListItemText
              primary={
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Chip size="small" label={it.code} variant="outlined" />
                  <Typography variant="body2" component="span">{it.message}</Typography>
                </Box>
              }
              secondary={it.suggestion ? `建议：${it.suggestion}` : undefined}
              primaryTypographyProps={{ component: 'div' }}
              secondaryTypographyProps={{ variant: 'caption' }}
            />
          </ListItem>
        ))}
      </List>
    </Paper>
  );
}
