// ============================================================================
// IndustryAssocChips —— 行业关联三件套展示（v1.2.0，模块 E）
// 在行业卡片/详情中展示 模型 / SOP / 模板集 三个关联。
//   - 已关联：点击 Chip 跳转目标页并携带 ?industry=<id>（目标页仅展示该行业关联的唯一实体，1:1）。
//   - 未关联：展示「未关联 X」淡色 Chip（不可跳转）。
// 名称从各状态仓库实时解析，保证关联变更后即时刷新。
// ============================================================================

import React from 'react';
import { Box, Chip, Tooltip } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import type { IndustryId } from '../../types';
import { getAssoc } from '../../services/industryAssocService';
import { useAiModelStore } from '../../store/useAiModelStore';
import { useSopStore } from '../../store/useSopStore';
import { useTemplateSetStore } from '../../store/useTemplateSetStore';

/** 三类关联对应的目标页路由（跳转时携带 ?industry=<id>）。 */
const TARGET_PATH: Record<'model' | 'sop' | 'templateSet', string> = {
  model: '/settings/ai-models',
  sop: '/sop',
  templateSet: '/settings/templates',
};

const CHIP_META: {
  field: 'model' | 'sop' | 'templateSet';
  prefix: string;
  unset: string;
  color: 'primary' | 'success' | 'warning';
}[] = [
  { field: 'model', prefix: '模型', unset: '未关联模型', color: 'primary' },
  { field: 'sop', prefix: 'SOP', unset: '未关联SOP', color: 'success' },
  { field: 'templateSet', prefix: '模板集', unset: '未关联模板集', color: 'warning' },
];

/** 行业关联三 Chip（名称 / 未设置）；点击已关联 Chip 跳转目标页。 */
export function IndustryAssocChips({
  industryId,
  size = 'small',
}: {
  industryId: IndustryId;
  size?: 'small' | 'medium';
}) {
  const navigate = useNavigate();
  const assoc = getAssoc(industryId);

  const aiModels = useAiModelStore((s) => s.aiModels);
  const sops = useSopStore((s) => s.sops);
  const templateSets = useTemplateSetStore((s) => s.templateSets);

  const names: Record<'model' | 'sop' | 'templateSet', string | null> = {
    model: assoc.modelId ? (aiModels.find((m) => m.id === assoc.modelId)?.name ?? assoc.modelId) : null,
    sop: assoc.sopId ? (sops.find((s) => s.id === assoc.sopId)?.title ?? assoc.sopId) : null,
    templateSet: assoc.templateSetId
      ? (templateSets.find((t) => t.id === assoc.templateSetId)?.name ?? assoc.templateSetId)
      : null,
  };

  const jump = (field: 'model' | 'sop' | 'templateSet') => {
    navigate(`${TARGET_PATH[field]}?industry=${industryId}`);
  };

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
      {CHIP_META.map(({ field, prefix, unset, color }) => {
        const name = names[field];
        if (!name) {
          return (
            <Chip
              key={field}
              size={size}
              label={unset}
              variant="outlined"
              sx={{ opacity: 0.6, fontStyle: 'italic' }}
            />
          );
        }
        return (
          <Tooltip key={field} title={`点击查看「${name}」`}>
            <Chip
              size={size}
              label={`${prefix}：${name}`}
              color={color}
              clickable
              onClick={() => jump(field)}
              sx={{ cursor: 'pointer' }}
            />
          </Tooltip>
        );
      })}
    </Box>
  );
}
