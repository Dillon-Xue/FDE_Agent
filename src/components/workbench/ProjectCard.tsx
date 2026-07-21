import React from 'react';
import { Card, Box, Typography, Chip, Checkbox, Tooltip } from '@mui/material';
import LockIcon from '@mui/icons-material/Lock';
import type { Project } from '../../types';
import { RiskLight, AiModeChip, StatusBadge } from '../common';
import { overallRisk, milestonePercent } from '../../data/planGenerator';
import { getStageName } from '../../data/sopStages';

/** 项目卡片（interaction-spec §4.1）：项目名+客户 / 行业标签 / 起止时间 / 当前阶段 / 状态 / 风险灯 / AI模式。 */
export function ProjectCard({
  project,
  selected,
  onOpen,
  onToggleSelect,
}: {
  project: Project;
  selected: boolean;
  onOpen: () => void;
  onToggleSelect: (e: React.MouseEvent) => void;
}) {
  const risk = overallRisk(project);
  const milestone = milestonePercent(project);
  return (
    <Card
      onClick={onOpen}
      sx={{
        cursor: 'pointer',
        p: 2,
        height: '100%',
        border: selected ? '2px solid #2563EB' : project.status === 'deviated' ? '1px solid #FCA5A5' : '1px solid #E2E8F0',
        '&:hover': { boxShadow: 3 },
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {project.name}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {project.client || '—'}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          {project.sensitive && (
            <Tooltip title="敏感项目 · 强制本地">
              <LockIcon fontSize="small" sx={{ color: '#DC2626' }} />
            </Tooltip>
          )}
          <Checkbox
            size="small"
            checked={selected}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(e);
            }}
          />
        </Box>
      </Box>
      <Box sx={{ display: 'flex', gap: 1, mt: 0.5, alignItems: 'center', flexWrap: 'wrap' }}>
        <Chip size="small" label={project.industryName} />
        <StatusBadge status={project.status} />
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1.5, alignItems: 'center', gap: 1 }}>
        <RiskLight level={risk} size={12} />
        <Typography variant="caption" color="text.secondary" noWrap title={getStageName(project.currentStage)}>
          {getStageName(project.currentStage) || `阶段 ${project.currentStage}/7`}
        </Typography>
      </Box>
      <Box sx={{ mt: 1, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="caption" color="text.secondary">
          {project.period.start} ~ {project.period.end}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          里程碑 {milestone}%
        </Typography>
        <AiModeChip mode={project.aiMode} />
      </Box>
    </Card>
  );
}
