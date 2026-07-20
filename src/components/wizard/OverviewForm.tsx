import React from 'react';
import { Grid, TextField, Box, FormControlLabel, Switch } from '@mui/material';
import LockIcon from '@mui/icons-material/Lock';
import type { ProjectOverview } from '../../types';

/**
 * 项目概述表单（丰富字段 + 必填模板提示；去决策人/使用者/反对者）。
 * interaction-spec §4.3 / §5.1。
 */
export function OverviewForm({
  overview,
  onChange,
  sensitive,
  autoSensitive,
  onSensitiveChange,
}: {
  overview: ProjectOverview;
  onChange: (o: ProjectOverview) => void;
  sensitive: boolean;
  autoSensitive: boolean;
  onSensitiveChange: (v: boolean) => void;
}) {
  const set = (patch: Partial<ProjectOverview>) => onChange({ ...overview, ...patch });

  return (
    <Box>
      <Grid container spacing={2} sx={{ mt: 0.5 }}>
        <Grid item xs={12} md={6}>
          <TextField
            fullWidth
            required
            label="客户名称"
            value={overview.client}
            onChange={(e) => set({ client: e.target.value })}
          />
        </Grid>
        <Grid item xs={6} md={3}>
          <TextField
            fullWidth
            type="date"
            label="周期起"
            InputLabelProps={{ shrink: true }}
            value={overview.period.start}
            onChange={(e) => set({ period: { ...overview.period, start: e.target.value } })}
          />
        </Grid>
        <Grid item xs={6} md={3}>
          <TextField
            fullWidth
            type="date"
            label="周期止"
            InputLabelProps={{ shrink: true }}
            value={overview.period.end}
            onChange={(e) => set({ period: { ...overview.period, end: e.target.value } })}
          />
        </Grid>
        <Grid item xs={6} md={3}>
          <TextField fullWidth label="项目预算" placeholder="如 120 万" value={overview.budget} onChange={(e) => set({ budget: e.target.value })} />
        </Grid>
        <Grid item xs={6} md={3}>
          <TextField fullWidth label="项目成本" placeholder="如 80 万" value={overview.cost} onChange={(e) => set({ cost: e.target.value })} />
        </Grid>
        <Grid item xs={12}>
          <TextField
            fullWidth
            required
            multiline
            minRows={2}
            label="客户需求"
            value={overview.customerNeeds}
            onChange={(e) => set({ customerNeeds: e.target.value })}
          />
        </Grid>
        <Grid item xs={12}>
          <TextField
            fullWidth
            required
            multiline
            minRows={2}
            label="客户痛点"
            value={overview.customerPainPoints}
            onChange={(e) => set({ customerPainPoints: e.target.value })}
          />
        </Grid>
        <Grid item xs={12}>
          <TextField
            fullWidth
            required
            multiline
            minRows={2}
            label="改造目标"
            value={overview.transformGoals}
            onChange={(e) => set({ transformGoals: e.target.value })}
          />
        </Grid>
        <Grid item xs={12}>
          <TextField
            fullWidth
            required
            multiline
            minRows={2}
            label="项目概述（叙事）"
            value={overview.overview}
            onChange={(e) => set({ overview: e.target.value })}
          />
        </Grid>
        <Grid item xs={12}>
          <FormControlLabel
            control={
              <Switch
                checked={sensitive}
                disabled={autoSensitive}
                onChange={(e) => onSensitiveChange(e.target.checked)}
              />
            }
            label={
              autoSensitive ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <LockIcon fontSize="small" sx={{ color: '#DC2626' }} />
                  敏感项目（医疗/金融自动敏感，强制本地）
                </Box>
              ) : (
                '敏感项目（勾选后强制本地推理）'
              )
            }
          />
        </Grid>
      </Grid>
    </Box>
  );
}
