import React from 'react';
import { Card, Box, Typography, Chip, IconButton } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn';
import OutboxIcon from '@mui/icons-material/Outbox';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import type { PlanCard } from '../../types';
import { formatTimeWindow } from '../../data/planGenerator';

function CountChip({ icon, label, color, title }: { icon: React.ReactElement; label: string; color?: string; title?: string }) {
  return (
    <Chip
      size="small"
      icon={icon}
      label={label}
      title={title}
      variant="outlined"
      sx={{ borderColor: '#E2E8F0', color: color ?? '#64748B', '& .MuiChip-icon': { color: color ?? '#64748B' } }}
    />
  );
}

/** 阶段卡缩略（点击展开/跳转）。 */
export function StageCard({
  stage,
  currentStage,
  expanded,
  onToggle,
  onOpen,
}: {
  stage: PlanCard;
  currentStage: number;
  expanded: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const isDone = stage.stage < currentStage;
  const isActive = stage.stage === currentStage;

  // 输入物完成统计
  const inputTotal = stage.inputs.length;
  const inputDone = stage.inputs.filter((i) => i.filled).length;

  // 输出物完成统计
  const outputTotal = stage.outputs.length;
  const outputDone = stage.outputs.filter((o) => o.filled).length;

  // 整体阶段状态：基于时间窗剩余天数和输出物完成度
  const outputRatio = outputTotal > 0 ? outputDone / outputTotal : 0;
  const isOverdue = stage.timeWindow.remainingDays < 0;
  const isWarning = stage.timeWindow.remainingDays <= 2 && outputRatio < 0.8;
  let statusColor = '#16A34A'; // 绿色正常
  let statusLabel = '正常';
  if (isOverdue || (outputRatio < 0.5 && stage.timeWindow.remainingDays <= 3)) {
    statusColor = '#DC2626'; // 红色超期
    statusLabel = '超期';
  } else if (isWarning) {
    statusColor = '#F59E0B'; // 黄色预警
    statusLabel = '预警';
  }

  return (
    <Card sx={{ border: expanded ? '1px solid #2563EB' : '1px solid #E2E8F0' }}>
      <Box
        sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 2, cursor: 'pointer' }}
        onClick={onToggle}
      >
        <Box
          sx={{
            width: 28,
            height: 28,
            borderRadius: '50%',
            background: isDone ? '#16A34A' : isActive ? '#2563EB' : '#E2E8F0',
            color: isDone || isActive ? '#fff' : '#64748B',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 13,
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {isDone ? '✓' : stage.stage}
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography fontWeight={700}>{stage.name}</Typography>
          <Typography variant="caption" color="text.secondary">
            目标：{stage.goal} · 时间窗：{formatTimeWindow(stage.timeWindow)}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          <CountChip icon={<TaskAltIcon />} label={`关键任务 ${stage.tasks.length}`} title={stage.tasks.map((t) => t.text).join('、')} />
          <CountChip icon={<AssignmentTurnedInIcon />} label={`输入 ${inputDone}/${inputTotal}`} />
          <CountChip icon={<OutboxIcon />} label={`输出 ${outputDone}/${outputTotal}`} />
          <CountChip icon={<CheckCircleIcon />} label={statusLabel} color={statusColor} />
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <IconButton size="small" onClick={(e) => { e.stopPropagation(); onOpen(); }}>
            <Box component="span" sx={{ fontSize: 11, color: '#2563EB' }}>详情</Box>
          </IconButton>
          <IconButton size="small" onClick={(e) => { e.stopPropagation(); onToggle(); }}>
            {expanded ? <ExpandLessIcon /> : <ExpandMoreIcon />}
          </IconButton>
        </Box>
      </Box>
    </Card>
  );
}
