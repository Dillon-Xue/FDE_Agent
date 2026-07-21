// ============================================================================
// SopDetailPage —— SOP 详情（v1.1.0，SOP 模块）
// 渲染 Markdown 正文；展示标签 / 状态 / 收藏；显示「被哪些行业使用」；
// 提供编辑入口与「关联行业」入口（双向关联）。
// ============================================================================

import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Button,
  Stack,
  Chip,
  Divider,
  CircularProgress,
  Alert,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import LinkIcon from '@mui/icons-material/Link';
import StarIcon from '@mui/icons-material/Star';
import StarBorderIcon from '@mui/icons-material/StarBorder';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { routes } from '../../routes';
import { useSopStore } from '../../store/useSopStore';
import { listIndustryPacks } from '../../data/industryPacks';
import { SopIndustryLink } from '../../components/sop/SopIndustryLink';
import { useIndustryFilter } from '../../hooks/useIndustryFilter';
import type { SopStatus } from '../../types/sop';

const STATUS_LABEL: Record<SopStatus, string> = {
  draft: '草稿',
  review: '评审中',
  published: '已发布',
  archived: '已归档',
};

/** SOP 详情页。 */
export function SopDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const sops = useSopStore((s) => s.sops);
  const hydrate = useSopStore((s) => s.hydrate);
  const toggleFavorite = useSopStore((s) => s.toggleFavorite);
  const industryFilter = useIndustryFilter();

  const [linkOpen, setLinkOpen] = useState(false);

  useEffect(() => {
    if (!useSopStore.getState().loaded) hydrate();
  }, [hydrate]);

  const sop = sops.find((s) => s.id === id);

  if (!sop) {
    return (
      <Box sx={{ textAlign: 'center', py: 6 }}>
        <CircularProgress size={28} />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          加载中…
        </Typography>
      </Box>
    );
  }

  // 被哪些行业使用（基于 sop.industryIds，含内置/自定义）
  const usedBy = listIndustryPacks().filter((p) => sop.industryIds.includes(p.industryId));

  return (
    <Box>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2, flexWrap: 'wrap' }}>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate(routes.sop)}>返回</Button>
        <Typography variant="h6" sx={{ flex: 1, minWidth: 0 }}>{sop.title}</Typography>
        <Chip size="small" label={STATUS_LABEL[sop.status]} variant="outlined" />
        <Button
          size="small"
          color="warning"
          startIcon={sop.favorite ? <StarIcon /> : <StarBorderIcon />}
          onClick={() => toggleFavorite(sop.id)}
        >
          {sop.favorite ? '已收藏' : '收藏'}
        </Button>
        <Button variant="outlined" startIcon={<EditIcon />} onClick={() => navigate(routes.sopEdit(sop.id))}>
          编辑
        </Button>
        <Button variant="contained" startIcon={<LinkIcon />} onClick={() => setLinkOpen(true)}>
          关联行业
        </Button>
      </Stack>

      <Stack direction="row" spacing={0.5} sx={{ mb: 2, flexWrap: 'wrap', gap: 0.5 }}>
        {/* 不渲染来源标签（seed/import），用户不关心数据来源 */}
        {sop.tags.filter((t) => t !== 'seed' && t !== 'import').map((t) => (<Chip key={t} size="small" label={t} variant="outlined" />))}
      </Stack>

      <Paper
        variant="outlined"
        sx={{
          p: 3,
          background: '#fff',
          '& table': { borderCollapse: 'collapse', width: '100%', fontSize: 14 },
          '& th, & td': { border: '1px solid #E2E8F0', p: '6px 10px', textAlign: 'left' },
          '& th': { background: '#F8FAFC' },
          '& h1, & h2, & h3': { color: '#0F172A' },
          '& code': { background: '#F1F5F9', px: 0.5, borderRadius: 0.5 },
        }}
      >
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{sop.content}</ReactMarkdown>
      </Paper>

      <Divider sx={{ my: 2 }} />

      <Typography variant="subtitle2" gutterBottom>被以下行业使用（{usedBy.length}）</Typography>
      {usedBy.length === 0 ? (
        <Alert severity="info">尚未关联任何行业。点击「关联行业」建立双向关联。</Alert>
      ) : (
        <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', gap: 0.5 }}>
          {usedBy.map((p) => (
            <Chip
              key={p.industryId}
              size="small"
              label={p.name}
              color={p.industryId === industryFilter ? 'primary' : p.custom ? 'secondary' : 'default'}
              variant={p.industryId === industryFilter ? 'filled' : 'outlined'}
              onClick={() => navigate(routes.industryPacks)}
            />
          ))}
        </Stack>
      )}

      <SopIndustryLink sopId={sop.id} open={linkOpen} onClose={() => setLinkOpen(false)} />
    </Box>
  );
}
