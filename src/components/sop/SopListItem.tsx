// ============================================================================
// SopListItem —— SOP 列表项（v1.1.0，SOP 模块）
// 展示标题 / 状态 / 标签 / 收藏星；点击进入详情，星标切换收藏。
// ============================================================================

import React from 'react';
import { Box, Typography, Paper, Chip, Stack, IconButton, Tooltip } from '@mui/material';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import DescriptionIcon from '@mui/icons-material/Description';
import type { SopDoc, SopStatus } from '../../types/sop';

/** 状态 → 颜色。 */
const STATUS_COLOR: Record<SopStatus, 'default' | 'warning' | 'success' | 'error'> = {
  draft: 'default',
  review: 'warning',
  published: 'success',
  archived: 'error',
};

const STATUS_LABEL: Record<SopStatus, string> = {
  draft: '草稿',
  review: '评审中',
  published: '已发布',
  archived: '已归档',
};

/** SOP 列表项。 */
export function SopListItem({
  sop,
  onOpen,
  onToggleFavorite,
}: {
  sop: SopDoc;
  onOpen: (id: string) => void;
  onToggleFavorite: (id: string) => void;
}) {
  return (
    <Paper
      variant="outlined"
      onClick={() => onOpen(sop.id)}
      sx={{
        p: 2,
        cursor: 'pointer',
        '&:hover': { borderColor: '#2563EB', boxShadow: 1 },
        display: 'flex',
        alignItems: 'flex-start',
        gap: 1,
      }}
    >
      <DescriptionIcon color="action" sx={{ mt: 0.3 }} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography fontWeight={700} noWrap>{sop.title}</Typography>
          <Chip size="small" label={STATUS_LABEL[sop.status]} color={STATUS_COLOR[sop.status]} variant="outlined" />
          {sop.source === 'seed' && <Chip size="small" label="种子" variant="outlined" />}
          {sop.source === 'import' && <Chip size="small" label="导入" variant="outlined" />}
        </Box>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: 'block', mt: 0.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
        >
          {sop.content.replace(/[#*`>-\s]/g, '').slice(0, 80) || '（空正文）'}
        </Typography>
        <Stack direction="row" spacing={0.5} sx={{ mt: 0.5, flexWrap: 'wrap', gap: 0.5 }}>
          {sop.tags.slice(0, 4).map((t) => (<Chip key={t} size="small" label={t} variant="outlined" />))}
          {sop.industryIds.length > 0 && (
            <Chip size="small" icon={<DescriptionIcon />} label={`关联 ${sop.industryIds.length} 行业`} color="info" variant="outlined" />
          )}
        </Stack>
      </Box>
      <Tooltip title={sop.favorite ? '取消收藏' : '收藏置顶'}>
        <IconButton
          size="small"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(sop.id);
          }}
        >
          {sop.favorite ? <StarIcon color="warning" /> : <StarBorderIcon />}
        </IconButton>
      </Tooltip>
    </Paper>
  );
}
