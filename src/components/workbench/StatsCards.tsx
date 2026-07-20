import React from 'react';
import { Paper, Box, Typography } from '@mui/material';
import type { Project } from '../../types';
import { overallRisk } from '../../data/planGenerator';

export interface DashboardStats {
  total: number;
  inProgress: number;
  delayed: number;
  soonDelayed: number;
  paused: number;
  completed: number;
}

/** 汇总统计卡（PRD §12.4 / interaction-spec §4.1）。 */
export function StatsCards({ stats }: { stats: DashboardStats }) {
  const cards: { label: string; value: number; color: string }[] = [
    { label: '项目总数', value: stats.total, color: '#0F172A' },
    { label: '进行中', value: stats.inProgress, color: '#2563EB' },
    { label: '🔴延期', value: stats.delayed, color: '#DC2626' },
    { label: '🟠即将延期', value: stats.soonDelayed, color: '#F59E0B' },
    { label: '已暂停', value: stats.paused, color: '#64748B' },
    { label: '已完成', value: stats.completed, color: '#16A34A' },
  ];
  return (
    <Paper sx={{ p: 3, mb: 2.5, display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
      {cards.map((c) => (
        <Box key={c.label} sx={{ minWidth: 120, flex: '1 1 120px' }}>
          <Typography variant="h4" sx={{ fontWeight: 800, color: c.color, lineHeight: 1 }}>
            {c.value}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {c.label}
          </Typography>
        </Box>
      ))}
    </Paper>
  );
}

/** 从项目列表计算统计（轻量启发式；Q5 精确审计在 T04）。 */
export function computeStats(projects: Project[]): DashboardStats {
  let inProgress = 0;
  let delayed = 0;
  let soonDelayed = 0;
  let paused = 0;
  let completed = 0;
  for (const p of projects) {
    const status = p.status;
    if (status === 'paused') paused += 1;
    else if (status === 'completed') completed += 1;
    else {
      inProgress += 1;
      const risk = overallRisk(p);
      const stage = p.stages.find((s) => s.stage === p.currentStage);
      const remaining = stage?.timeWindow.remainingDays ?? 0;
      if (risk === 'red') delayed += 1;
      else if (remaining >= 0 && remaining <= 7) soonDelayed += 1;
    }
  }
  return {
    total: projects.length,
    inProgress,
    delayed,
    soonDelayed,
    paused,
    completed,
  };
}
