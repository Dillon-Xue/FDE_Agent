import React from 'react';
import { Box, Typography, List, ListItem, ListItemText, Checkbox, Chip } from '@mui/material';
import NoteIcon from '@mui/icons-material/Note';
import { Link } from 'react-router-dom';
import type { PlanCard as PlanCardType, StageIO, TaskItem, IOItem } from '../../types';
import { formatTimeWindow } from '../../data/planGenerator';
import { routes } from '../../routes';
import { StageIOEditor } from './StageIOEditor';

function Section({ title, icon, color, children }: { title: string; icon: React.ReactNode; color?: string; children: React.ReactNode }) {
  return (
    <Box sx={{ mb: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
        {icon}
        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: color ?? '#0F172A' }}>
          {title}
        </Typography>
      </Box>
      {children}
    </Box>
  );
}

/**
 * 计划卡详情（目标/时间窗/关键任务 + 输入物/输出物 + 跳转项目通用内容）。
 * REQ 3：移除各阶段重复的「注意事项/AI切入/AI受限/风险/架构/汇报」与底部「引用项目级通用内容」，
 * 改为统一跳转至项目通用内容模块（单一维护源）。
 */
export function PlanCard({
  stage,
  projectId,
  onToggleTask,
  onChangeIO,
  onOpenNew,
  onUploadFile,
  onConfirmOutput,
}: {
  stage: PlanCardType;
  projectId: string;
  onToggleTask: (taskId: string) => void;
  onChangeIO: (io: StageIO) => void;
  onOpenNew?: (templateId: string, ioItemId: string) => void;
  onUploadFile?: (ioItemId: string, file: File) => void;
  /** 确认某输出物并触发下游文档核对（仅输出物侧提供）。 */
  onConfirmOutput?: (item: IOItem) => void;
}) {
  return (
    <Box>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 1 }}>
        <Chip size="small" label={`目标：${stage.goal}`} color="primary" variant="outlined" />
        <Chip
          size="small"
          label={`时间窗：${formatTimeWindow(stage.timeWindow)}`}
          variant="outlined"
        />
      </Box>

      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        <Box sx={{ flex: 1, minWidth: 280 }}>
          <Section title="关键任务清单" icon={<NoteIcon />}>
            <List dense disablePadding>
              {stage.tasks.map((t: TaskItem) => (
                <ListItem
                  key={t.id}
                  disableGutters
                  secondaryAction={<Checkbox edge="end" checked={t.done} onChange={() => onToggleTask(t.id)} />}
                >
                  <ListItemText
                    primary={t.text}
                    primaryTypographyProps={{ style: { textDecoration: t.done ? 'line-through' : 'none', color: t.done ? '#94A3B8' : 'inherit' } }}
                  />
                </ListItem>
              ))}
            </List>
          </Section>
        </Box>

        <Box sx={{ flex: 1, minWidth: 280 }}>
          <StageIOEditor
            title="归档区 · 输入物"
            items={stage.inputs}
            onChange={(inputs) => onChangeIO({ inputs, outputs: stage.outputs })}
            projectId={projectId}
            onOpenNew={onOpenNew}
            onUploadFile={onUploadFile}
          />
          <StageIOEditor
            title="归档区 · 输出物"
            items={stage.outputs}
            onChange={(outputs) => onChangeIO({ inputs: stage.inputs, outputs })}
            projectId={projectId}
            onOpenNew={onOpenNew}
            onUploadFile={onUploadFile}
            onConfirm={onConfirmOutput}
          />
          <Link to={routes.common(projectId)} style={{ textDecoration: 'none', display: 'inline-block', marginTop: 8 }}>
            <Chip size="small" label="📌 项目通用内容 →" color="primary" variant="outlined" />
          </Link>
        </Box>
      </Box>
    </Box>
  );
}
