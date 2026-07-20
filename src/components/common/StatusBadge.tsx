import React from 'react';
import { Chip } from '@mui/material';
import type { ProjectStatus } from '../../types';

const MAP: Record<ProjectStatus, { label: string; color: 'success' | 'error' | 'warning' | 'info' | 'primary' | 'default' }> = {
  'in-progress': { label: '进行中', color: 'primary' },
  completed: { label: '已完成', color: 'success' },
  paused: { label: '已暂停', color: 'default' },
  delayed: { label: '🔴延期', color: 'error' },
  'soon-delayed': { label: '🟠即将延期', color: 'warning' },
  deviated: { label: '🟡偏离', color: 'warning' },
};

/** 项目状态徽标。 */
export function StatusBadge({ status }: { status: ProjectStatus }) {
  const m = MAP[status];
  return (
    <Chip
      size="small"
      label={m.label}
      color={m.color}
      variant={status === 'in-progress' || status === 'paused' ? 'outlined' : 'filled'}
    />
  );
}
