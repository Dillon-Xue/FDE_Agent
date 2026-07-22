// ============================================================================
// ChangeBanner —— 行业关联变更横幅（v1.2.0，模块 E 隐藏需求②）
// 在项目详情页顶部展示：当项目创建时快照的 bound* 与当前行业关联不一致时，
// 显示警告横幅，提供「查看变更」（跳转行业关联配置）与「重新生成」按钮。
// 重新生成经 projectRegenService：先归档 → 重生成 → 合并用户已填字段 → 更新 bound*。
// ============================================================================

import React from 'react';
import { Alert, Button, Box, Typography } from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import type { Project } from '../../types';
import { diffWithBound, type AssocField } from '../../services/industryAssocService';
import { INDUSTRY_LABELS } from '../../data/industryPacks';

const FIELD_LABEL: Record<AssocField, string> = {
  model: 'AI 模型',
  sop: 'SOP',
  templateSet: '模板集',
};

/** 行业关联变更横幅。无变更返回 null。 */
export function ChangeBanner({
  project,
  onRegenerate,
  busy = false,
}: {
  project: Project;
  onRegenerate: () => void;
  busy?: boolean;
}) {
  const diff = diffWithBound(project);
  if (!diff.changed) return null;

  const labels = diff.fields.map((f) => FIELD_LABEL[f]).join('、');
  const industryName = INDUSTRY_LABELS[project.industryId] ?? project.industryName;

  const openAssoc = () => {
    window.open(`/industry-packs?industry=${project.industryId}`, '_blank');
  };

  return (
    <Alert
      severity="warning"
      icon={<WarningAmberIcon />}
      sx={{ mb: 2 }}
      action={
        <Box sx={{ display: 'flex', gap: 1, pr: 1 }}>
          <Button size="small" color="inherit" startIcon={<OpenInNewIcon />} onClick={openAssoc}>
            查看变更
          </Button>
          <Button
            size="small"
            variant="contained"
            color="warning"
            startIcon={<AutorenewIcon />}
            onClick={onRegenerate}
            disabled={busy}
          >
            {busy ? '重新生成中…' : '重新生成'}
          </Button>
        </Box>
      }
    >
      <Typography variant="body2">
        「{industryName}」关联的 <b>{labels}</b> 已变更，与本项目创建时的绑定不一致。重新生成将先自动归档当前文档，再按最新关联重建（保留你已填写的内容）。
      </Typography>
    </Alert>
  );
}
