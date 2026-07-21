// ============================================================================
// SopListItem —— SOP 列表行（v1.2.0，SOP 模块）
// 服务于 SopListPage 的 MUI Table：一行一个完整 SOP 文档。
// 列：标题 | 摘要 | 关联行业 Chip | 操作（收藏 / 查看 / 编辑）。
// 不渲染任何「来源(seed/import/user)」标签——用户不关心数据来源。
// 关联行业 Chip 点击跳行业页并携带 ?industry=<id> 过滤。
// ============================================================================

import React from 'react';
import { TableRow, TableCell, Typography, Chip, Stack, IconButton, Tooltip, Box } from '@mui/material';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import VisibilityIcon from '@mui/icons-material/Visibility';
import EditIcon from '@mui/icons-material/Edit';
import { useNavigate } from 'react-router-dom';
import type { SopDoc, SopStatus } from '../../types/sop';
import { INDUSTRY_LABELS } from '../../data/industryPacks';
import { getIndustriesBySop } from '../../services/industryAssocService';
import { routes } from '../../routes';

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

/** 取列表摘要：优先 summary；否则取正文首行非空内容并剥离 markdown 标记（截断一行）。 */
function deriveSummary(sop: SopDoc): string {
  if (sop.summary && sop.summary.trim()) return sop.summary.trim();
  const line = sop.content
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.length > 0);
  if (!line) return '（空正文）';
  return line.replace(/^#+\s*/, '').replace(/[*_`>#]/g, '').slice(0, 80);
}

/** SOP 列表行。 */
export function SopListItem({
  sop,
  onOpen,
  onEdit,
  onToggleFavorite,
}: {
  sop: SopDoc;
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onToggleFavorite: (id: string) => void;
}) {
  const navigate = useNavigate();
  const industries = getIndustriesBySop(sop.id);

  const jumpIndustry = (industryId: string) => (e: React.MouseEvent) => {
    e.stopPropagation();
    navigate(`${routes.industryPacks}?industry=${industryId}`);
  };

  return (
    <TableRow hover sx={{ cursor: 'pointer' }} onClick={() => onOpen(sop.id)}>
      <TableCell>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography fontWeight={700}>{sop.title}</Typography>
          <Chip size="small" label={STATUS_LABEL[sop.status]} color={STATUS_COLOR[sop.status]} variant="outlined" />
        </Box>
      </TableCell>
      <TableCell sx={{ maxWidth: 420 }}>
        <Typography variant="body2" color="text.secondary" noWrap title={deriveSummary(sop)}>
          {deriveSummary(sop)}
        </Typography>
      </TableCell>
      <TableCell>
        {industries.length === 0 ? (
          <Typography variant="caption" color="text.secondary">—</Typography>
        ) : (
          <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
            {industries.map((industryId) => (
              <Chip
                key={industryId}
                size="small"
                label={INDUSTRY_LABELS[industryId] ?? industryId}
                color="info"
                variant="outlined"
                onClick={jumpIndustry(industryId)}
                sx={{ cursor: 'pointer' }}
              />
            ))}
          </Stack>
        )}
      </TableCell>
      <TableCell onClick={(e) => e.stopPropagation()}>
        <Stack direction="row" spacing={0.5}>
          <Tooltip title={sop.favorite ? '取消收藏' : '收藏置顶'}>
            <IconButton size="small" onClick={() => onToggleFavorite(sop.id)}>
              {sop.favorite ? <StarIcon color="warning" /> : <StarBorderIcon />}
            </IconButton>
          </Tooltip>
          <Tooltip title="查看">
            <IconButton size="small" onClick={() => onOpen(sop.id)}>
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="编辑">
            <IconButton size="small" onClick={() => onEdit(sop.id)}>
              <EditIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </TableCell>
    </TableRow>
  );
}
